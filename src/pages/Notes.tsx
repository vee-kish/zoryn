import { useState, useEffect, useCallback, useMemo } from 'react';
import { db, todayISO, nowISO, type Note } from '@/db/database';
import { noteSchema } from '@/lib/schemas';
import { DAILY_TITLE, WEEKLY_TITLE } from '@/lib/reflections';
import { errMsg } from '@/lib/errors';

const inputCls =
    'w-full px-3 py-2 border border-border rounded-lg bg-surface focus:ring-2 focus:ring-primary outline-none';
const isReflection = (n: Note) =>
    n.title === DAILY_TITLE || n.title === WEEKLY_TITLE;

export function NotesPage() {
    const [notes, setNotes] = useState<Note[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<'all' | 'notes' | 'reflections'>(
        'all'
    );

    const [open, setOpen] = useState(false);
    const [editId, setEditId] = useState<string | null>(null);
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [date, setDate] = useState(todayISO());

    const load = useCallback(async () => {
        try {
            setNotes(
                await db.notes.orderBy('date').reverse().toArray()
            );
        } catch (e) {
            setError(errMsg(e, 'Failed to load notes.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const reset = () => {
        setOpen(false);
        setEditId(null);
        setTitle('');
        setContent('');
        setDate(todayISO());
    };

    const startEdit = (n: Note) => {
        setEditId(n.id ?? null);
        setTitle(n.title ?? '');
        setContent(n.content);
        setDate(String(n.date ?? todayISO()));
        setOpen(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        try {
            const now = nowISO();
            if (editId !== null) {
                const p = noteSchema.parse({
                    title: title.trim() || undefined,
                    content: content.trim(),
                    date,
                    created_at: now,
                    updated_at: now,
                });
                await db.notes.update(editId, {
                    title: p.title ?? null,
                    content: p.content,
                    date: p.date,
                    updated_at: now,
                } as any);
            } else {
                const p = noteSchema.parse({
                    title: title.trim() || undefined,
                    content: content.trim(),
                    date,
                    created_at: now,
                    updated_at: now,
                });
                await db.notes.add(p as any);
            }
            reset();
            await load();
        } catch (err) {
            setError(errMsg(err, 'Could not save the note.'));
        }
    };

    const remove = async (id: string) => {
        if (!window.confirm('Delete this note?')) return;
        try {
            await db.notes.delete(id);
            await load();
        } catch (err) {
            setError(errMsg(err, 'Could not delete the note.'));
        }
    };

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        return notes.filter((n) => {
            if (filter === 'notes' && isReflection(n)) return false;
            if (filter === 'reflections' && !isReflection(n)) return false;
            if (!q) return true;
            return `${n.title ?? ''} ${n.content}`.toLowerCase().includes(q);
        });
    }, [notes, query, filter]);

    const chip = (v: typeof filter) =>
        `rounded-md border px-3 py-1 text-xs ${
            filter === v
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border text-text-muted hover:bg-secondary'
        }`;

    if (loading) {
        return (
            <div className="p-6">
                <p className="text-text-muted">Loading notes…</p>
            </div>
        );
    }

    return (
        <div className="space-y-4 p-4 pb-24 sm:p-6">
            <div className="flex items-center justify-between gap-3">
                <h1 className="font-serif text-text">Notes</h1>
                <button
                    type="button"
                    onClick={() => (open ? reset() : setOpen(true))}
                    className="rounded-lg border border-primary px-3 py-2 text-xs text-primary hover:bg-primary hover:text-surface transition-colors"
                >
                    {open ? 'Close' : '+ Note'}
                </button>
            </div>

            {error && (
                <p
                    role="alert"
                    className="rounded-xl border border-error/20 bg-error/10 p-3 text-sm text-error"
                >
                    {error}
                </p>
            )}

            {open && (
                <form
                    onSubmit={save}
                    className="space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-sm"
                >
                    <input
                        className={inputCls}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Title (optional)"
                    />
                    <textarea
                        className={inputCls}
                        rows={5}
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder="A reflection, an idea, a note…"
                        required
                    />
                    <label className="block text-[11px] text-text-muted">
                        Date
                        <input
                            className={inputCls}
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                        />
                    </label>
                    <button
                        type="submit"
                        className="w-full rounded-lg bg-primary px-3 py-2 font-medium text-surface hover:bg-primary-hover"
                    >
                        {editId !== null ? 'Save changes' : 'Save note'}
                    </button>
                </form>
            )}

            <input
                className={inputCls}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search notes"
                aria-label="Search notes"
            />
            <div className="flex gap-2">
                <button
                    type="button"
                    className={chip('all')}
                    onClick={() => setFilter('all')}
                >
                    All
                </button>
                <button
                    type="button"
                    className={chip('notes')}
                    onClick={() => setFilter('notes')}
                >
                    Notes
                </button>
                <button
                    type="button"
                    className={chip('reflections')}
                    onClick={() => setFilter('reflections')}
                >
                    Reflections
                </button>
            </div>

            {shown.length === 0 ? (
                <p className="text-sm text-text-muted">
                    {notes.length === 0
                        ? 'No notes yet.'
                        : 'Nothing matches your search.'}
                </p>
            ) : (
                <ul className="space-y-2">
                    {shown.map((n) => (
                        <li
                            key={n.id}
                            className={`rounded-2xl border p-3 ${
                                isReflection(n)
                                    ? 'border-accent/60 bg-accent/20'
                                    : 'border-border bg-surface'
                            }`}
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-text">
                                        {n.title || 'Untitled'}
                                    </p>
                                    <p className="text-[11px] text-text-muted">
                                        {n.date ? String(n.date) : ''}
                                    </p>
                                </div>
                                <div className="flex shrink-0 gap-2 text-xs">
                                    <button
                                        type="button"
                                        onClick={() => startEdit(n)}
                                        className="text-text-muted hover:text-text"
                                    >
                                        Edit
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => remove(n.id!)}
                                        className="text-error"
                                    >
                                        Delete
                                    </button>
                                </div>
                            </div>
                            <p className="mt-2 whitespace-pre-wrap text-sm text-text">
                                {n.content}
                            </p>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
