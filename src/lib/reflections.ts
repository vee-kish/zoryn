import { db, nowISO, localDateString } from '@/db/database';

export const DAILY_TITLE = 'Daily reflection';
export const WEEKLY_TITLE = 'Weekly reflection';

export function weekStart(d: Date = new Date()): string {
    const x = new Date(d);
    x.setDate(x.getDate() - x.getDay());
    return localDateString(x);
}

export async function getReflection(title: string, date: string) {
    const rows = await db.notes.where('date').equals(date).toArray();
    return rows.find((n) => n.title === title) ?? null;
}

export async function saveReflection(
    title: string,
    date: string,
    content: string
) {
    const existing = await getReflection(title, date);
    const text = content.trim();
    const now = nowISO();
    if (existing) {
        if (!text) await db.notes.delete(existing.id!);
        else
            await db.notes.update(existing.id!, {
                content: text,
                updated_at: now,
            });
    } else if (text) {
        await db.notes.add({
            title,
            content: text,
            date,
            created_at: now,
            updated_at: now,
        });
    }
}
