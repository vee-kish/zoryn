import { z } from 'zod';

export function errMsg(err: unknown, fallback: string): string {
    console.error(err);
    if (err instanceof z.ZodError) return err.issues[0]?.message ?? fallback;
    return fallback;
}
