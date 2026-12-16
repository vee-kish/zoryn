import { useState, useEffect, useCallback } from 'react';
import {
    db,
    localDateString,
    type Goal,
    type Task,
    type Accomplishment,
    type HabitDefinition,
    type HabitLog,
    type ShoppingItem,
} from '@/db/database';
import { habitConsistency, shoppingTotals } from '@/lib/calculations';
import {
    WEEKLY_TITLE,
    getReflection,
    saveReflection,
    weekStart,
} from '@/lib/reflections';
import { errMsg } from '@/lib/errors';

export function ReviewPage() {
    const [goals, setGoals] = useState<Goal[]>([]);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [accs, setAccs] = useState<Accomplishment[]>([]);
    const [habits, setHabits] = useState<HabitDefinition[]>([]);
    const [logs, setLogs] = useState<HabitLog[]>([]);
    const [items, setItems] = useState<ShoppingItem[]>([]);
    const [range, setRange] = useState<'7d' | '30d'>('7d');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [reflection, setReflection] = useState('');
    const [saved, setSaved] = useState(false);

    const wk = weekStart();

    const load = useCallback(async () => {
        try {
            const [gs, ts, as, hs, ls, its, refl] = await Promise.all([
                db.goals.toArray(),
                db.tasks.toArray(),
                db.accomplishments.toArray(),
                db.habit_definitions.toArray(),
                db.habit_logs.toArray(),
                db.shopping_items.toArray(),
                getReflection(WEEKLY_TITLE, wk),
            ]);
            setGoals(gs);
            setTasks(ts);
            setAccs(as);
            setHabits(hs);
            setLogs(ls);
            setItems(its);
            setReflection(refl?.content ?? '');
        } catch (e) {
            setError(errMsg(e, 'Failed to load your review.'));
        } finally {
            setLoading(false);
        }
    }, [wk]);

    useEffect(() => {
        void load();
    }, [load]);

    const saveRefl = async () => {
        try {
            await saveReflection(WEEKLY_TITLE, wk, reflection);
            setSaved(true);
            setTimeout(() => setSaved(false), 2000);
        } catch (e) {
            setError(errMsg(e, 'Could not save your reflection.'));
        }
    };

    if (loading) {
        return (
            <div className="p-6">
                <p className="text-text-muted">Gathering your week…</p>
            </div>
        );
    }

    const daysBack = range === '7d' ? 7 : 30;
    const dates: string[] = [];
    for (let i = daysBack - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        dates.push(localDateString(d));
    }

    const goalProgress = (g: Goal) => {
        if (g.progress_method === 'manual') {
            return {
                value: g.manual_progress ?? null,
                basis: 'Progress you set yourself',
            };
        }
        const linked = tasks.filter(
            (t) => t.goal_id === g.id && t.status !== 'cancelled'
        );
        const completed = linked.filter((t) => t.status === 'completed').length;
        return {
            value:
                linked.length === 0
                    ? null
                    : Math.round((completed / linked.length) * 100),
            basis:
                linked.length === 0
                    ? 'No tasks linked yet'
                    : `${completed} of ${linked.length} linked tasks done`,
        };
    };

    const plannedInRange = tasks.filter(
        (t) =>
            typeof t.scheduled_date === 'string' &&
            dates.includes(t.scheduled_date) &&
            t.status !== 'cancelled'
    );
    const doneInRange = plannedInRange.filter(
        (t) => t.status === 'completed'
    ).length;
    const accInRange = accs.filter(
        (a) => typeof a.date === 'string' && dates.includes(a.date)
    );

    const habitRows = habits
        .filter((h) => h.state === 'active')
        .map((h) => {
            const own = logs
                .filter((l) => l.habit_definition_id === h.id)
                .map((l) => ({
                    date: String(l.date),
                    result: l.result as string,
                }));
            return { habit: h, ...habitConsistency(h, own, dates) };
        });

    const totals = shoppingTotals(items).byCurrency;
    const tab = (v: string) =>
        `rounded-md border px-3 py-1 text-xs ${
            range === v
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border text-text-muted hover:bg-secondary'
        }`;
    const card = 'rounded-2xl border border-border bg-surface p-3';

    return (
        <div className="space-y-6 p-4 pb-24 sm:p-6">
            <div className="flex items-center justify-between gap-3">
                <h1 className="font-serif text-text">Review</h1>
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => setRange('7d')}
                        className={tab('7d')}
                    >
                        7 days
                    </button>
                    <button
                        type="button"
                        onClick={() => setRange('30d')}
                        className={tab('30d')}
                    >
                        30 days
                    </button>
                </div>
            </div>

            {error && (
                <p
                    role="alert"
                    className="rounded-xl border border-error/20 bg-error/10 p-3 text-sm text-error"
                >
                    {error}
                </p>
            )}

            <section>
                <h2 className="mb-2 font-serif text-lg text-text">
                    Planned and extra
                </h2>
                <div className="grid grid-cols-2 gap-3">
                    <div className={card}>
                        <p className="text-xs text-text-muted">Planned tasks</p>
                        <p className="text-2xl font-medium text-text">
                            {plannedInRange.length}
                        </p>
                        <p className="text-xs text-text-muted">
                            {doneInRange} done
                        </p>
                    </div>
                    <div className="rounded-2xl border border-accent/60 bg-accent/20 p-3">
                        <p className="text-xs text-text-muted">
                            Extra things you did
                        </p>
                        <p className="text-2xl font-medium text-text">
                            {accInRange.length}
                        </p>
                        <p className="text-xs text-text-muted">
                            not counted against the plan
                        </p>
                    </div>
                </div>
                {accInRange.length > 0 && (
                    <ul className="mt-3 space-y-1">
                        {accInRange.slice(0, 8).map((a) => (
                            <li
                                key={a.id}
                                className="rounded-xl bg-accent/20 px-3 py-2 text-sm text-text"
                            >
                                {a.description}
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <section>
                <h2 className="mb-2 font-serif text-lg text-text">Goals</h2>
                {goals.length === 0 ? (
                    <p className="text-sm text-text-muted">No goals yet.</p>
                ) : (
                    <ul className="space-y-2">
                        {goals.map((g) => {
                            const p = goalProgress(g);
                            return (
                                <li key={g.id} className={card}>
                                    <p className="truncate text-sm font-medium text-text">
                                        {g.title}
                                    </p>
                                    <p className="text-[11px] text-text-muted">
                                        {g.status.replace(/_/g, ' ')} ·{' '}
                                        {g.priority} priority
                                    </p>
                                    {p.value !== null && (
                                        <div className="mt-2 h-1.5 rounded-full bg-secondary">
                                            <div
                                                className="h-1.5 rounded-full bg-primary"
                                                style={{ width: `${p.value}%` }}
                                            />
                                        </div>
                                    )}
                                    <p className="mt-1 text-xs text-text-muted">
                                        {p.value !== null
                                            ? `${p.value}% · `
                                            : ''}
                                        {p.basis}
                                    </p>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>

            <section>
                <h2 className="mb-2 font-serif text-lg text-text">Habits</h2>
                {habitRows.length === 0 ? (
                    <p className="text-sm text-text-muted">
                        No active habits yet.
                    </p>
                ) : (
                    <ul className="space-y-2">
                        {habitRows.map(
                            ({ habit, due, completed, consistency }) => (
                                <li key={habit.id} className={card}>
                                    <p className="truncate text-sm font-medium text-text">
                                        {habit.name}
                                    </p>
                                    <p className="text-xs text-text-muted">
                                        {completed} of {due} due days successful
                                        {due > 0 ? ` · ${consistency}%` : ''}
                                    </p>
                                </li>
                            )
                        )}
                    </ul>
                )}
                <p className="mt-2 text-[11px] text-text-muted">
                    Days that haven't happened yet are not counted as missed.
                    Unrecorded days are not counted as failures.
                </p>
            </section>

            <section>
                <h2 className="mb-2 font-serif text-lg text-text">Shopping</h2>
                {Object.keys(totals).length === 0 ? (
                    <p className="text-sm text-text-muted">
                        No shopping items yet.
                    </p>
                ) : (
                    <div className="space-y-2">
                        {Object.entries(totals).map(([cur, t]) => (
                            <div key={cur} className={card}>
                                <p className="text-sm font-medium text-text">
                                    {cur}
                                </p>
                                <p className="text-xs text-text-muted">
                                    Estimated {t.estimated} · Actual paid{' '}
                                    {t.actual}
                                    {t.unknownCount > 0
                                        ? ` · ${t.unknownCount} with unknown price`
                                        : ''}
                                </p>
                            </div>
                        ))}
                        <p className="text-[11px] text-text-muted">
                            Different currencies are kept separate.
                        </p>
                    </div>
                )}
            </section>

            <section className="rounded-2xl border border-border bg-surface p-4">
                <h2 className="mb-1 font-serif text-lg text-text">
                    Weekly reflection
                </h2>
                <p className="mb-2 text-xs text-text-muted">
                    What changed this week? (week of {wk})
                </p>
                <textarea
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 outline-none focus:ring-2 focus:ring-primary"
                    rows={4}
                    value={reflection}
                    onChange={(e) => setReflection(e.target.value)}
                    placeholder="A few words about your week…"
                />
                <div className="mt-2 flex items-center gap-3">
                    <button
                        type="button"
                        onClick={saveRefl}
                        className="rounded-lg border border-primary px-3 py-1.5 text-xs text-primary hover:bg-primary hover:text-surface"
                    >
                        Save reflection
                    </button>
                    {saved && (
                        <span role="status" className="text-xs text-success">
                            Saved
                        </span>
                    )}
                </div>
            </section>
        </div>
    );
}
