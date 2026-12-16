import { db as defaultDb, type ZorynDB } from '../db/database';
import { isLegacyShape, remapLegacy } from './ids';

export const BACKUP_VERSION = 1;

export const TABLE_NAMES = [
    'life_areas',
    'goals',
    'milestones',
    'tasks',
    'habit_definitions',
    'habit_logs',
    'accomplishments',
    'notes',
    'capture_items',
    'board_items',
    'boards',
    'shopping_items',
    'budgets',
    'budget_shopping_items',
    'attachments',
    'settings',
] as const;

type TableName = (typeof TABLE_NAMES)[number];

const LEGACY_KEYS: Partial<Record<TableName, string>> = {
    board_items: 'capture_item_boards',
    budget_shopping_items: 'budget_items',
};

export interface SnapshotPreview {
    valid: boolean;
    counts: Record<string, number>;
    errors: string[];
}

async function blobToBase64(blob: any): Promise<any> {
    if (blob && typeof blob.arrayBuffer === 'function') {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = '';
        const CHUNK = 0x8000;
        for (let i = 0; i < bytes.length; i += CHUNK) {
            binary += String.fromCharCode.apply(
                null,
                Array.from(bytes.subarray(i, i + CHUNK))
            );
        }
        return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`;
    }
    return blob;
}

function base64ToBlob(value: unknown): unknown {
    if (typeof value !== 'string' || !value.startsWith('data:')) return value;
    const comma = value.indexOf(',');
    if (comma < 0) return value;
    const header = value.slice(0, comma);
    const b64 = value.slice(comma + 1);
    const mime =
        header.match(/^data:(.*?);base64$/)?.[1] ?? 'application/octet-stream';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
}

function rowsFor(
    data: Record<string, unknown>,
    name: TableName
): unknown[] | undefined {
    if (Array.isArray(data[name])) return data[name] as unknown[];
    const legacy = LEGACY_KEYS[name];
    if (legacy && Array.isArray(data[legacy])) return data[legacy] as unknown[];
    return undefined;
}

export async function exportSnapshot(
    dbInstance: ZorynDB = defaultDb
): Promise<string> {
    const data: Record<string, unknown> = {
    };
    for (const name of TABLE_NAMES) {
        const rows = await dbInstance.table(name).toArray();
        data[name] =
            name === 'attachments'
                ? await Promise.all(
                      rows.map(async (r: any) => ({
                          ...r,
                          blob: await blobToBase64(r.blob),
                      }))
                  )
                : rows;
    }
    data.capture_item_boards = data.board_items;
    data.budget_items = data.budget_shopping_items;

    const snapshot: Record<string, unknown> = {
        app: 'zoryn',
        version: BACKUP_VERSION,
        exported_at: new Date().toISOString(),
        data,
    };
    return JSON.stringify(snapshot);
}

export function validateSnapshot(text: string): SnapshotPreview {
    const errors: string[] = [];
    const counts: Record<string, number> = {};

    let data: any;
    try {
        data = JSON.parse(text);
    } catch {
        return {
            valid: false,
            counts,
            errors: ['This file is not valid JSON.'],
        };
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return {
            valid: false,
            counts,
            errors: ['This file is not a Zoryn backup.'],
        };
    }
    if (data.version !== BACKUP_VERSION) {
        errors.push(`Unsupported backup version: ${String(data.version)}.`);
    }
    const payload =
        data.data && typeof data.data === 'object' && !Array.isArray(data.data)
            ? data.data
            : data;

    const tables: Partial<Record<TableName, any[]>> = {};
    for (const name of TABLE_NAMES) {
        const legacy = LEGACY_KEYS[name];
        const raw = payload[name] ?? (legacy ? payload[legacy] : undefined);
        if (raw === undefined && name !== 'settings') {
            errors.push(`Missing required table: "${name}".`);
        }
        if (raw !== undefined && !Array.isArray(raw)) {
            errors.push(`"${name}" must be a list.`);
            continue;
        }
        const rows = (raw as any[] | undefined) ?? [];
        counts[name] = rows.length;
        tables[name] = rows;

        if (rows.some((r) => !r || typeof r !== 'object' || Array.isArray(r))) {
            errors.push(`"${name}" contains an entry that is not a record.`);
        }
        if (
            name !== 'board_items' &&
            name !== 'budget_shopping_items' &&
            name !== 'settings'
        ) {
            const seen = new Set<unknown>();
            for (const r of rows) {
                if (r?.id == null) continue;
                if (seen.has(r.id)) {
                    errors.push(
                        `"${name}" has a duplicate id: ${String(r.id)}.`
                    );
                    break;
                }
                seen.add(r.id);
            }
        }
    }

    const ids = (name: TableName) =>
        new Set((tables[name] ?? []).map((r) => r?.id));
    const boardIds = ids('boards');
    const captureIds = ids('capture_items');
    const shoppingIds = ids('shopping_items');
    const budgetIds = ids('budgets');
    const goalIds = ids('goals');
    const habitIds = ids('habit_definitions');

    if (
        (tables.board_items ?? []).some(
            (r) =>
                !boardIds.has(r?.board_id) ||
                !captureIds.has(r?.capture_item_id)
        )
    ) {
        errors.push(
            'Some board links point to a board or item that is not in the backup.'
        );
    }
    if (
        (tables.budget_shopping_items ?? []).some(
            (r) =>
                !budgetIds.has(r?.budget_id) ||
                !shoppingIds.has(r?.shopping_item_id)
        )
    ) {
        errors.push(
            'Some budget links point to a budget or item that is not in the backup.'
        );
    }
    if ((tables.milestones ?? []).some((r) => !goalIds.has(r?.goal_id))) {
        errors.push(
            'Some milestones point to a goal that is not in the backup.'
        );
    }
    if (
        (tables.habit_logs ?? []).some(
            (r) => !habitIds.has(r?.habit_definition_id)
        )
    ) {
        errors.push(
            'Some habit check-ins point to a habit that is not in the backup.'
        );
    }
    if (
        (tables.attachments ?? []).some(
            (r) =>
                typeof r?.blob !== 'string' &&
                !(r?.blob instanceof Blob) &&
                !(
                    r?.blob &&
                    typeof r.blob === 'object' &&
                    typeof r.blob.type === 'string'
                )
        )
    ) {
        errors.push('Some images in the backup are missing their data.');
    }

    return { valid: errors.length === 0, counts, errors: errors.slice(0, 10) };
}

export async function importSnapshot(
    dbInstance: ZorynDB = defaultDb,
    text: string
): Promise<SnapshotPreview> {
    const preview = validateSnapshot(text);
    if (!preview.valid) {
        return preview;
    }
    const data = JSON.parse(text) as Record<string, unknown>;
    const payload =
        data.data && typeof data.data === 'object' && !Array.isArray(data.data)
            ? (data.data as Record<string, unknown>)
            : data;

    const raw: Record<string, any[]> = {};
    for (const name of TABLE_NAMES)
        raw[name] = (rowsFor(payload, name) ?? []) as any[];
    const rows = isLegacyShape(raw) ? remapLegacy(raw) : raw;

    const prepared = TABLE_NAMES.map((name) => {
        const list = rows[name] ?? [];
        const out =
            name === 'attachments'
                ? list.map((r) => ({ ...r, blob: base64ToBlob(r.blob) }))
                : list;
        return [name, out] as const;
    });

    await dbInstance.transaction(
        'rw',
        TABLE_NAMES.map((n) => dbInstance.table(n)),
        async () => {
            for (const [name, rows] of prepared) {
                const table = dbInstance.table(name);
                await table.clear();
                if (rows.length) await table.bulkPut(rows);
            }
        }
    );

    return preview;
}
