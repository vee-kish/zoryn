import { useState, useEffect, useCallback } from 'react';
import {
    db,
    todayISO,
    localDateString,
    nowISO,
    type Task,
} from '@/db/database';
import { taskSchema } from '@/lib/schemas';
import { errMsg } from '@/lib/errors';
import { GoalPicker } from '@/components/GoalPicker';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const inputCls =
    'w-full px-3 py-2 border border-border rounded-lg bg-surface focus:ring-2 focus:ring-primary outline-none';

const byTime = (a: Task, b: Task) =>
    (a.start_time ?? '99:99').localeCompare(b.start_time ?? '99:99');

export function PlannerPage() {
    const [tasks, setTasks] = useState<Task[]>([]);
    const [selectedDay, setSelectedDay] = useState(todayISO());
    const [weekOffset, setWeekOffset] = useState(0);
    const [view, setView] = useState<'week' | 'day' | 'inbox'>('week');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [newTitle, setNewTitle] = useState('');

    const [editId, setEditId] = useState<string | null>(null);
    const [eTitle, setETitle] = useState('');
    const [eNotes, setENotes] = useState('');
    const [eCategory, setECategory] = useState('');
    const [ePriority, setEPriority] = useState<'low' | 'medium' | 'high'>(
        'medium'
    );
    const [eDate, setEDate] = useState('');
    const [eTime, setETime] = useState('');
    const [eDuration, setEDuration] = useState('');
    const [eDeadline, setEDeadline] = useState('');
    const [editGoalId, setEditGoalId] = useState('');

    const load = useCallback(async () => {
        try {
            const ts = await db.tasks.toArray();
            setTasks(ts);
        } catch (e) {
            setError(errMsg(e, 'Failed to load the planner.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const weekDates = (): string[] => {
        const base = new Date();
        base.setDate(base.getDate() - base.getDay() + weekOffset * 7);
        return Array.from({ length: 7 }, (_, i) => {
            const d = new Date(base);
            d.setDate(base.getDate() + i);
            return localDateString(d);
        });
    };

    const shiftDay = (n: number) => {
        const d = new Date(selectedDay + 'T00:00:00');
        d.setDate(d.getDate() + n);
        setSelectedDay(localDateString(d));
    };

    const open = (t: Task) =>
        t.status !== 'cancelled' && t.status !== 'completed';
    const tasksForDay = (day: string) =>
        tasks.filter((t) => t.scheduled_date === day && open(t)).sort(byTime);
    const doneForDay = (day: string) =>
        tasks.filter(
            (t) => t.scheduled_date === day && t.status === 'completed'
        );
    const inboxTasks = () =>
        tasks.filter(
            (t) => open(t) && (!t.scheduled_date || t.status === 'inbox')
        );

    const run = async (fn: () => Promise<unknown>, fail: string) => {
        setError(null);
        try {
            await fn();
            await load();
        } catch (e) {
            setError(errMsg(e, fail));
        }
    };

    const addTask = async (date?: string) => {
        if (!newTitle.trim()) {
            setError('Type a task title first.');
            return;
        }
        await run(async () => {
            const now = nowISO();
            const p = taskSchema.parse({
                title: newTitle.trim(),
                priority: 'medium',
                status: date ? 'scheduled' : 'inbox',
                scheduled_date: date,
                created_at: now,
                updated_at: now,
            });
            await db.tasks.add(p as any);
            setNewTitle('');
        }, 'Failed to add the task.');
    };

    const complete = (t: Task) =>
        run(
            () =>
                db.tasks.update(t.id!, {
                    status: 'completed',
                    completed_at: nowISO(),
                    updated_at: nowISO(),
                }),
            'Failed to complete the task.'
        );
    const schedule = (t: Task, date: string) =>
        run(
            () =>
                db.tasks.update(t.id!, {
                    scheduled_date: date,
                    status: 'scheduled',
                    updated_at: nowISO(),
                }),
            'Failed to schedule the task.'
        );
    const toInbox = (t: Task) =>
        run(
            () =>
                db.tasks.update(t.id!, {
                    scheduled_date: null,
                    status: 'inbox',
                    updated_at: nowISO(),
                }),
            'Failed to move the task.'
        );
    const cancel = (t: Task) => {
        if (!window.confirm('Mark this task as no longer needed?')) return;
        return run(
            () =>
                db.tasks.update(t.id!, {
                    status: 'cancelled',
                    updated_at: nowISO(),
                }),
            'Failed to cancel the task.'
        );
    };

    const openEditor = (t: Task) => {
        setEditId(t.id!);
        setETitle(t.title);
        setENotes(t.notes ?? '');
        setECategory(t.category ?? '');
        setEPriority(t.priority);
        setEDate(typeof t.scheduled_date === 'string' ? t.scheduled_date : '');
        setETime(t.start_time ?? '');
        setEDuration(
            t.duration_minutes != null ? String(t.duration_minutes) : ''
        );
        setEDeadline(typeof t.deadline === 'string' ? t.deadline : '');
        setEditGoalId(t.goal_id != null ? String(t.goal_id) : '');
    };

    const saveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (editId == null) return;
        await run(async () => {
            const p = taskSchema.parse({
                title: eTitle.trim(),
                notes: eNotes.trim() || undefined,
                category: eCategory.trim() || undefined,
                priority: ePriority,
                status: eDate ? 'scheduled' : 'inbox',
                scheduled_date: eDate || undefined,
                start_time: eTime || undefined,
                duration_minutes: eDuration ? Number(eDuration) : undefined,
                deadline: eDeadline || undefined,
                goal_id: editGoalId || null,
            });
            await db.tasks.update(editId, {
                title: p.title,
                notes: p.notes ?? null,
                category: p.category ?? null,
                priority: p.priority,
                status: p.status,
                scheduled_date: p.scheduled_date ?? null,
                start_time: p.start_time ?? null,
                duration_minutes: p.duration_minutes ?? null,
                deadline: p.deadline ?? null,
                goal_id: p.goal_id ?? null,
                updated_at: nowISO(),
            } as any);
            setEditId(null);
        }, 'Failed to save the task.');
    };

    const TaskRow = ({
        t,
        compact = false,
    }: {
        t: Task;
        compact?: boolean;
    }) => (
        <li className="p-2.5 rounded-xl border border-border bg-surface flex items-center gap-2">
            <button
                type="button"
                onClick={() => complete(t)}
                aria-label={`Complete ${t.title}`}
                className="h-5 w-5 rounded-full border border-primary shrink-0 hover:bg-primary/10"
            />
            <div className="flex-1 min-w-0">
                <p className="text-text text-sm font-medium truncate">
                    {t.title}
                </p>
                {(t.start_time || t.category) && (
                    <p className="text-[10px] text-text-muted truncate">
                        {t.start_time}
                        {t.duration_minutes
                            ? ` · ${t.duration_minutes} min`
                            : ''}
                        {t.category
                            ? `${t.start_time ? ' · ' : ''}${t.category}`
                            : ''}
                    </p>
                )}
            </div>
            {!compact && (
                <div className="flex items-center">
                    {t.status === 'inbox' || !t.scheduled_date ? (
                        <button
                            type="button"
                            onClick={() => schedule(t, selectedDay)}
                            className="px-1.5 py-1 text-xs text-primary hover:bg-primary/10 rounded-md"
                            aria-label={`Schedule for ${selectedDay}`}
                            title={`Schedule for ${selectedDay}`}
                        >
                            📅
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => toInbox(t)}
                            className="px-1.5 py-1 text-xs text-text-muted hover:bg-secondary rounded-md"
                            aria-label="Back to inbox"
                            title="Back to inbox"
                        >
                            ↩
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => openEditor(t)}
                        className="px-1.5 py-1 text-xs hover:bg-secondary rounded-md"
                        aria-label="Edit"
                    >
                        ✎
                    </button>
                    <button
                        type="button"
                        onClick={() => cancel(t)}
                        className="px-1.5 py-1 text-error hover:bg-error/10 rounded-md"
                        aria-label="Cancel task"
                    >
                        ×
                    </button>
                </div>
            )}
            {compact && (
                <button
                    type="button"
                    onClick={() => openEditor(t)}
                    className="text-xs px-1 hover:bg-secondary rounded"
                    aria-label="Edit"
                >
                    ✎
                </button>
            )}
        </li>
    );

    if (loading) {
        return (
            <div className="p-6">
                <p className="text-text-muted">Loading planner…</p>
            </div>
        );
    }

    const week = weekDates();
    const tabCls = (v: string) =>
        `px-3 py-1 text-xs rounded-md border transition-colors ${
            view === v
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border text-text-muted hover:bg-secondary'
        }`;

    return (
        <div className="p-4 sm:p-6 pb-24">
            <header className="mb-4 flex items-center justify-between gap-2">
                <h1 className="font-serif text-text">Planner</h1>
                <div className="flex gap-1">
                    <button
                        type="button"
                        onClick={() => setView('week')}
                        className={tabCls('week')}
                    >
                        Week
                    </button>
                    <button
                        type="button"
                        onClick={() => setView('day')}
                        className={tabCls('day')}
                    >
                        Day
                    </button>
                    <button
                        type="button"
                        onClick={() => setView('inbox')}
                        className={tabCls('inbox')}
                    >
                        Inbox ({inboxTasks().length})
                    </button>
                </div>
            </header>

            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    void addTask(selectedDay);
                }}
                className="mb-4 flex flex-col gap-2 sm:flex-row"
            >
                <input
                    className={inputCls}
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Add a task…"
                />
                <button
                    type="submit"
                    className="px-3 py-2 bg-primary text-surface rounded-lg text-sm whitespace-nowrap"
                >
                    Add to {selectedDay === todayISO() ? 'today' : selectedDay}
                </button>
                <button
                    type="button"
                    onClick={() => addTask()}
                    className="px-3 py-2 border border-border rounded-lg text-sm text-text hover:bg-secondary whitespace-nowrap"
                >
                    Add to inbox
                </button>
            </form>

            {error && (
                <p
                    role="alert"
                    className="mb-4 p-3 rounded-xl border border-error/20 bg-error/10 text-error text-sm"
                >
                    {error}
                </p>
            )}

            {editId != null && (
                <form
                    onSubmit={saveEdit}
                    className="mb-6 p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3"
                >
                    <input
                        className={inputCls}
                        value={eTitle}
                        onChange={(e) => setETitle(e.target.value)}
                        required
                        aria-label="Title"
                    />
                    <textarea
                        className={inputCls}
                        rows={2}
                        value={eNotes}
                        onChange={(e) => setENotes(e.target.value)}
                        placeholder="Notes"
                    />
                    <div className="grid grid-cols-2 gap-3">
                        <input
                            className={inputCls}
                            value={eCategory}
                            onChange={(e) => setECategory(e.target.value)}
                            placeholder="Category"
                        />
                        <select
                            className={inputCls}
                            value={ePriority}
                            onChange={(e) =>
                                setEPriority(
                                    e.target.value as 'low' | 'medium' | 'high'
                                )
                            }
                        >
                            <option value="low">Low priority</option>
                            <option value="medium">Medium priority</option>
                            <option value="high">High priority</option>
                        </select>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                        <label className="text-[11px] text-text-muted">
                            Date
                            <input
                                className={inputCls}
                                type="date"
                                value={eDate}
                                onChange={(e) => setEDate(e.target.value)}
                            />
                        </label>
                        <label className="text-[11px] text-text-muted">
                            Start
                            <input
                                className={inputCls}
                                type="time"
                                value={eTime}
                                onChange={(e) => setETime(e.target.value)}
                            />
                        </label>
                        <label className="text-[11px] text-text-muted">
                            Minutes
                            <input
                                className={inputCls}
                                type="number"
                                min="1"
                                value={eDuration}
                                onChange={(e) => setEDuration(e.target.value)}
                            />
                        </label>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <label className="text-[11px] text-text-muted">
                            Deadline
                            <input
                                className={inputCls}
                                type="date"
                                value={eDeadline}
                                onChange={(e) => setEDeadline(e.target.value)}
                            />
                        </label>
                        <GoalPicker
                            value={editGoalId}
                            onChange={setEditGoalId}
                        />
                    </div>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => setEditId(null)}
                            className="px-3 py-2 text-xs border border-border rounded-lg text-text hover:bg-secondary"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-3 py-2 text-xs bg-primary text-surface rounded-lg"
                        >
                            Save
                        </button>
                    </div>
                </form>
            )}

            {view === 'inbox' && (
                <section>
                    <h2 className="font-serif text-lg text-text mb-3">
                        Unscheduled
                    </h2>
                    {inboxTasks().length === 0 ? (
                        <p className="text-text-muted">No unscheduled tasks.</p>
                    ) : (
                        <ul className="space-y-2">
                            {inboxTasks().map((t) => (
                                <TaskRow key={t.id} t={t} />
                            ))}
                        </ul>
                    )}
                </section>
            )}

            {view === 'day' && (
                <section>
                    <div className="mb-3 flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => shiftDay(-1)}
                            className="px-2 py-1 border border-border rounded-md"
                        >
                            ←
                        </button>
                        <h2 className="font-serif text-lg text-text flex-1 text-center">
                            {DAYS[new Date(selectedDay + 'T00:00:00').getDay()]}{' '}
                            · {selectedDay}
                        </h2>
                        <button
                            type="button"
                            onClick={() => shiftDay(1)}
                            className="px-2 py-1 border border-border rounded-md"
                        >
                            →
                        </button>
                    </div>
                    {tasksForDay(selectedDay).length === 0 ? (
                        <p className="text-text-muted">
                            Nothing scheduled for this day.
                        </p>
                    ) : (
                        <ul className="space-y-2">
                            {tasksForDay(selectedDay).map((t) => (
                                <TaskRow key={t.id} t={t} />
                            ))}
                        </ul>
                    )}
                    {doneForDay(selectedDay).length > 0 && (
                        <>
                            <h3 className="text-sm text-text-muted mt-6 mb-2">
                                Completed
                            </h3>
                            <ul className="space-y-1">
                                {doneForDay(selectedDay).map((t) => (
                                    <li
                                        key={t.id}
                                        className="p-2 rounded-xl bg-secondary/40 text-sm text-text-muted line-through"
                                    >
                                        {t.title}
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </section>
            )}

            {view === 'week' && (
                <section>
                    <div className="mb-3 flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setWeekOffset((w) => w - 1)}
                            className="px-2 py-1 border border-border rounded-md"
                        >
                            ←
                        </button>
                        <h2 className="font-serif text-lg text-text flex-1 text-center">
                            {weekOffset === 0
                                ? 'This week'
                                : `${week[0]} to ${week[6]}`}
                        </h2>
                        <button
                            type="button"
                            onClick={() => setWeekOffset((w) => w + 1)}
                            className="px-2 py-1 border border-border rounded-md"
                        >
                            →
                        </button>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {week.map((day) => (
                            <div
                                key={day}
                                className={`rounded-2xl border p-3 bg-surface min-h-30 ${
                                    day === todayISO()
                                        ? 'border-primary'
                                        : 'border-border'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedDay(day);
                                        setView('day');
                                    }}
                                    className="mb-2 flex w-full items-center justify-between text-left"
                                >
                                    <span className="text-xs font-medium text-text">
                                        {
                                            DAYS[
                                                new Date(
                                                    day + 'T00:00:00'
                                                ).getDay()
                                            ]
                                        }
                                    </span>
                                    <span className="text-[10px] text-text-muted">
                                        {day.slice(5)}
                                    </span>
                                </button>
                                <ul className="space-y-1.5">
                                    {tasksForDay(day).map((t) => (
                                        <TaskRow key={t.id} t={t} compact />
                                    ))}
                                    {tasksForDay(day).length === 0 && (
                                        <li className="text-[11px] text-text-muted italic">
                                            Free
                                        </li>
                                    )}
                                </ul>
                            </div>
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}
