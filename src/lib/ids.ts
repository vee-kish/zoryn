export const ID_TABLES = [
    'life_areas',
    'goals',
    'milestones',
    'tasks',
    'habit_definitions',
    'habit_logs',
    'accomplishments',
    'notes',
    'capture_items',
    'boards',
    'shopping_items',
    'budgets',
    'attachments',
] as const;

export const JOIN_TABLES = ['board_items', 'budget_shopping_items'] as const;

export function newId(): string {
    const c = (globalThis as any).crypto as Crypto | undefined;
    if (c?.randomUUID) return c.randomUUID();
    const bytes = new Uint8Array(16);
    if (c?.getRandomValues) c.getRandomValues(bytes);
    else
        for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

type Ref = { field: string; table: string; required?: boolean };

const REFS: Record<string, Ref[]> = {
    goals: [
        { field: 'life_area_id', table: 'life_areas' },
        { field: 'parent_goal_id', table: 'goals' },
    ],
    milestones: [{ field: 'goal_id', table: 'goals', required: true }],
    tasks: [
        { field: 'goal_id', table: 'goals' },
        { field: 'milestone_id', table: 'milestones' },
    ],
    habit_definitions: [
        { field: 'life_area_id', table: 'life_areas' },
        { field: 'goal_id', table: 'goals' },
    ],
    habit_logs: [
        {
            field: 'habit_definition_id',
            table: 'habit_definitions',
            required: true,
        },
    ],
    accomplishments: [
        { field: 'goal_id', table: 'goals' },
        { field: 'task_id', table: 'tasks' },
    ],
    notes: [
        { field: 'goal_id', table: 'goals' },
        { field: 'task_id', table: 'tasks' },
        { field: 'capture_item_id', table: 'capture_items' },
    ],
    capture_items: [
        { field: 'image_attachment_id', table: 'attachments' },
        { field: 'goal_id', table: 'goals' },
    ],
    boards: [
        { field: 'cover_attachment_id', table: 'attachments' },
        { field: 'parent_board_id', table: 'boards' },
    ],
    shopping_items: [{ field: 'capture_item_id', table: 'capture_items' }],
    attachments: [{ field: 'capture_item_id', table: 'capture_items' }],
    board_items: [
        { field: 'board_id', table: 'boards', required: true },
        { field: 'capture_item_id', table: 'capture_items', required: true },
    ],
    budget_shopping_items: [
        { field: 'budget_id', table: 'budgets', required: true },
        { field: 'shopping_item_id', table: 'shopping_items', required: true },
    ],
};

export function isLegacyShape(tables: Record<string, any[]>): boolean {
    return ID_TABLES.some((t) =>
        (tables[t] ?? []).some((r) => typeof r?.id === 'number')
    );
}

export function remapLegacy(
    input: Record<string, any[]>
): Record<string, any[]> {
    const maps: Record<string, Map<unknown, string>> = {};
    for (const t of ID_TABLES) {
        maps[t] = new Map();
        for (const r of input[t] ?? []) maps[t].set(r.id, newId());
    }

    const out: Record<string, any[]> = { ...input };
    for (const t of [...ID_TABLES, ...JOIN_TABLES]) {
        const rows: any[] = [];
        for (const r of input[t] ?? []) {
            const row: any = { ...r };
            if ((ID_TABLES as readonly string[]).includes(t))
                row.id = maps[t].get(r.id);
            let drop = false;
            for (const ref of REFS[t] ?? []) {
                const old = row[ref.field];
                if (old == null) {
                    if (ref.required) drop = true;
                    continue;
                }
                const mapped = maps[ref.table]?.get(old);
                if (mapped === undefined) {
                    if (ref.required) drop = true;
                    row[ref.field] = null;
                } else {
                    row[ref.field] = mapped;
                }
            }
            if (!drop) rows.push(row);
        }
        out[t] = rows;
    }
    return out;
}
