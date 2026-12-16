import Dexie from 'dexie';
import { db, nowISO } from '@/db/database';
import { ID_TABLES, JOIN_TABLES, remapLegacy } from '@/lib/ids';

export const LEGACY_DB_NAME = 'ZorynDB';
const FLAG = 'zoryn.legacy.handled';
const LEGACY_NAMES: Record<string, string> = {
    capture_item_boards: 'board_items',
    budget_items: 'budget_shopping_items',
};

export async function legacyDbExists(): Promise<boolean> {
    try {
        if (localStorage.getItem(FLAG)) return false;
        return await Dexie.exists(LEGACY_DB_NAME);
    } catch {
        return false;
    }
}

export function markLegacyHandled() {
    localStorage.setItem(FLAG, nowISO());
}

async function readLegacyTables(): Promise<Record<string, any[]>> {
    const old = new Dexie(LEGACY_DB_NAME);
    await old.open();
    try {
        const out: Record<string, any[]> = {};
        for (const t of old.tables)
            out[LEGACY_NAMES[t.name] ?? t.name] = await t.toArray();
        return out;
    } finally {
        old.close();
    }
}

export async function migrateLegacyData(): Promise<number> {
    const userTables = [...ID_TABLES, ...JOIN_TABLES];
    const counts = await Promise.all(
        userTables.map((n) => db.table(n).count())
    );
    if (counts.some((c) => c > 0)) {
        throw new Error(
            'The new database already has data. Use Skip to start from the cloud, or restore a backup instead.'
        );
    }

    const remapped = remapLegacy(await readLegacyTables());
    const order = [...userTables, 'settings'];
    let total = 0;

    await db.transaction(
        'rw',
        order.map((n) => db.table(n)),
        async () => {
            for (const name of order) {
                const rows = remapped[name] ?? [];
                if (!rows.length) continue;
                total += rows.length;
                if (name === 'settings') await db.table(name).bulkPut(rows);
                else await db.table(name).bulkAdd(rows);
            }
        }
    );

    markLegacyHandled();
    return total;
}
