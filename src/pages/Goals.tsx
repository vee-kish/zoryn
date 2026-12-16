import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { db, nowISO } from '@/db/database';
import { taskSchema, milestoneSchema } from '@/lib/schemas';
import { errMsg } from '@/lib/errors';
import { GoalForm } from '@/components/GoalForm';
import {
    type Goal,
    type LifeArea,
    type Milestone,
    type TaskLite,
    type Horizon,
    HORIZON_LABEL,
    CHILD_OPTIONS,
    childrenMap,
    descendantIds,
    goalPath,
    periodLabel,
    computeProgress,
    recentActivity,
} from '@/lib/goalTree';

const STATUS_LABEL: Record<string, string> = {
    not_started: 'Not started',
    active: 'Active',
    paused: 'Paused',
    completed: 'Completed',
    archived: 'Archived',
};

type Mode =
    | null
    | { kind: 'create'; parentId: string | null; horizon: Horizon }
    | { kind: 'edit' };

const inputCls =
    'w-full px-3 py-2 border border-border rounded-lg bg-surface focus:ring-2 focus:ring-primary outline-none';

function Ring({
    percent,
    size = 64,
}: {
    percent: number | null;
    size?: number;
}) {
    const r = (size - 10) / 2;
    const c = 2 * Math.PI * r;
    const p = percent ?? 0;
    return (
        <svg
            width={size}
            height={size}
            role="img"
            aria-label={
                percent === null ? 'No progress yet' : `${percent}% complete`
            }
        >
            <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke="currentColor"
                strokeWidth={6}
                className="text-secondary"
            />
            <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke="currentColor"
                strokeWidth={6}
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={c * (1 - p / 100)}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                className="text-primary"
            />
            <text
                x="50%"
                y="50%"
                dominantBaseline="central"
                textAnchor="middle"
                fontSize={size * 0.24}
                className="fill-text"
            >
                {percent === null ? '–' : `${percent}%`}
            </text>
        </svg>
    );
}

export function GoalsPage() {
    const [goals, setGoals] = useState<Goal[]>([]);
    const [areas, setAreas] = useState<LifeArea[]>([]);
    const [milestones, setMilestones] = useState<Milestone[]>([]);
    const [tasks, setTasks] = useState<TaskLite[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [mode, setMode] = useState<Mode>(null);
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    const [areaFilter, setAreaFilter] = useState('');
    const [showArchived, setShowArchived] = useState(false);

    const [openMs, setOpenMs] = useState(false);
    const [msTitle, setMsTitle] = useState('');
    const [msDue, setMsDue] = useState('');
    const [qTitle, setQTitle] = useState('');
    const [qDate, setQDate] = useState('');

    const load = useCallback(async () => {
        try {
            const [gs, as, ms, ts] = await Promise.all([
                db.goals.toArray(),
                db.life_areas.filter((a) => !a.archived).toArray(),
                db.milestones.toArray(),
                db.tasks.toArray(),
            ]);
            setGoals(gs as unknown as Goal[]);
            setAreas(as as unknown as LifeArea[]);
            setMilestones(ms as unknown as Milestone[]);
            setTasks(ts as unknown as TaskLite[]);
        } catch (e) {
            setError(errMsg(e, 'Failed to load goals.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const kids = useMemo(() => childrenMap(goals), [goals]);
    const progress = useMemo(
        () => computeProgress(goals, tasks, milestones),
        [goals, tasks, milestones]
    );
    const selected = goals.find((g) => g.id === selectedId) ?? null;

    const areaFor = (g: Goal): LifeArea | undefined => {
        const path = goalPath(g.id, goals);
        for (let i = path.length - 1; i >= 0; i--) {
            const id = path[i].life_area_id;
            if (id != null) return areas.find((a) => a.id === id);
        }
        return undefined;
    };

    const run = async (fn: () => Promise<unknown>, fail: string) => {
        setError(null);
        try {
            await fn();
            await load();
            return true;
        } catch (e) {
            setError(errMsg(e, fail));
            return false;
        }
    };

    const deleteGoal = async (g: Goal) => {
        const up = g.parent_goal_id ?? null;
        if (
            !window.confirm(
                `Delete "${g.title}"? Its milestones are deleted. Sub-goals and linked tasks move up to ${
                    up
                        ? 'its parent goal'
                        : 'the top level (tasks become unlinked)'
                }.`
            )
        )
            return;
        const ok = await run(
            () =>
                db.transaction(
                    'rw',
                    [
                        db.goals,
                        db.milestones,
                        db.tasks,
                        db.habit_definitions,
                        db.capture_items,
                        db.notes,
                    ],
                    async () => {
                        await db.goals
                            .filter((x: any) => x.parent_goal_id === g.id)
                            .modify({ parent_goal_id: up } as any);
                        await db.tasks
                            .filter((x: any) => x.goal_id === g.id)
                            .modify({ goal_id: up } as any);
                        await db.habit_definitions
                            .filter((x: any) => x.goal_id === g.id)
                            .modify({ goal_id: up } as any);
                        await db.capture_items
                            .filter((x: any) => x.goal_id === g.id)
                            .modify({ goal_id: up } as any);
                        await db.notes
                            .filter((x: any) => x.goal_id === g.id)
                            .modify({ goal_id: up } as any);
                        await db.milestones
                            .where('goal_id')
                            .equals(g.id)
                            .delete();
                        await db.goals.delete(g.id);
                    }
                ),
            'Failed to delete the goal.'
        );
        if (ok) {
            setSelectedId(up);
            setMode(null);
        }
    };

    const addMilestone = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selected) return;
        const ok = await run(async () => {
            const t = nowISO();
            const p = milestoneSchema.parse({
                goal_id: selected.id,
                title: msTitle.trim(),
                status: 'not_started' as const,
                due_date: msDue || undefined,
                created_at: t,
                updated_at: t,
            });
            await db.milestones.add(p as any);
        }, 'Failed to add the milestone.');
        if (ok) {
            setMsTitle('');
            setMsDue('');
            setOpenMs(false);
        }
    };

    const toggleMilestone = (m: Milestone) =>
        run(
            () =>
                db.milestones.update(m.id, {
                    status:
                        m.status === 'completed' ? 'not_started' : 'completed',
                    updated_at: nowISO(),
                } as any),
            'Failed to update the milestone.'
        );

    const deleteMilestone = (id: string) => {
        if (!window.confirm('Delete this milestone?')) return;
        return run(
            () => db.milestones.delete(id),
            'Failed to delete the milestone.'
        );
    };

    const quickTask = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selected) return;
        const ok = await run(async () => {
            const t = nowISO();
            const p = taskSchema.parse({
                title: qTitle.trim(),
                priority: 'medium',
                status: qDate ? 'scheduled' : 'inbox',
                scheduled_date: qDate || undefined,
                goal_id: selected.id,
                created_at: t,
                updated_at: t,
            });
            await db.tasks.add(p as any);
        }, 'Failed to add the task.');
        if (ok) {
            setQTitle('');
            setQDate('');
        }
    };

    const completeTask = (id: string) =>
        run(
            () =>
                db.tasks.update(id, {
                    status: 'completed',
                    completed_at: nowISO(),
                    updated_at: nowISO(),
                } as any),
            'Failed to complete the task.'
        );

    const toggleCollapse = (id: string) =>
        setCollapsed((cur) => {
            const n = new Set(cur);
            if (n.has(id)) n.delete(id);
            else n.add(id);
            return n;
        });

    const renderNode = (g: Goal, depth: number): React.ReactNode => {
        if (g.status === 'archived' && !showArchived) return null;
        const list = kids.get(g.id) ?? [];
        const isCollapsed = collapsed.has(g.id);
        const p = progress.get(g.id);
        const area = areaFor(g);
        const label = periodLabel(g);
        const active = selectedId === g.id;
        return (
            <Fragment key={g.id}>
                <li style={{ marginLeft: depth * 14 }}>
                    <div
                        className={`flex items-center gap-2 rounded-xl border p-2 ${
                            active
                                ? 'border-primary bg-primary/5'
                                : 'border-border bg-surface'
                        }`}
                    >
                        {list.length > 0 ? (
                            <button
                                type="button"
                                onClick={() => toggleCollapse(g.id)}
                                aria-label={isCollapsed ? 'Expand' : 'Collapse'}
                                aria-expanded={!isCollapsed}
                                className="w-5 text-text-muted"
                            >
                                {isCollapsed ? '▸' : '▾'}
                            </button>
                        ) : (
                            <span className="w-5" />
                        )}
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedId(g.id);
                                setMode(null);
                            }}
                            className="min-w-0 flex-1 text-left"
                        >
                            <span className="flex items-center gap-2">
                                <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-border"
                                    style={{
                                        backgroundColor:
                                            area?.color || 'transparent',
                                    }}
                                    aria-hidden="true"
                                />
                                <span className="truncate text-sm font-medium text-text">
                                    {g.title}
                                </span>
                            </span>
                            <span className="mt-0.5 flex flex-wrap gap-x-2 text-[10px] text-text-muted">
                                {label && <span>{label}</span>}
                                {!label &&
                                    g.horizon &&
                                    g.horizon !== 'open' && (
                                        <span>{HORIZON_LABEL[g.horizon]}</span>
                                    )}
                                {g.status !== 'active' && (
                                    <span>{STATUS_LABEL[g.status]}</span>
                                )}
                                {area && <span>{area.name}</span>}
                            </span>
                            <span className="mt-1 block h-1.5 rounded-full bg-secondary">
                                <span
                                    className="block h-1.5 rounded-full bg-primary transition-all"
                                    style={{ width: `${p?.percent ?? 0}%` }}
                                />
                            </span>
                        </button>
                        <span className="w-10 shrink-0 text-right text-xs text-text-muted">
                            {p?.percent == null ? '–' : `${p.percent}%`}
                        </span>
                    </div>
                </li>
                {!isCollapsed && list.map((c) => renderNode(c, depth + 1))}
            </Fragment>
        );
    };

    if (loading) {
        return (
            <div className="p-6">
                <p className="text-text-muted">Loading goals…</p>
            </div>
        );
    }

    const roots = (kids.get(null) ?? []).filter(
        (r) => !areaFilter || String(areaFor(r)?.id) === areaFilter
    );

    let detail: React.ReactNode = null;
    if (selected) {
        const path = goalPath(selected.id, goals);
        const ids = new Set<string>([
            selected.id,
            ...descendantIds(selected.id, goals),
        ]);
        const branchTasks = tasks.filter(
            (t) =>
                t.goal_id != null &&
                ids.has(t.goal_id) &&
                t.status !== 'cancelled'
        );
        const branchDone = branchTasks.filter(
            (t) => t.status === 'completed'
        ).length;
        const activity = recentActivity(ids, tasks);
        const maxBar = Math.max(1, ...activity.map((a) => a.count));
        const weekTotal = activity.reduce((s, a) => s + a.count, 0);
        const p = progress.get(selected.id);
        const myMs = milestones.filter((m) => m.goal_id === selected.id);
        const openTasks = tasks
            .filter(
                (t) =>
                    t.goal_id === selected.id &&
                    t.status !== 'completed' &&
                    t.status !== 'cancelled'
            )
            .slice(0, 6);
        const childOptions = CHILD_OPTIONS[selected.horizon ?? 'open'];
        const label = periodLabel(selected);

        detail = (
            <section className="space-y-4 rounded-2xl border border-border bg-surface p-4 shadow-sm">
                <nav
                    aria-label="Goal path"
                    className="flex flex-wrap items-center gap-1 text-[11px] text-text-muted"
                >
                    {path.map((g, i) => (
                        <Fragment key={g.id}>
                            {i > 0 && <span aria-hidden="true">›</span>}
                            <button
                                type="button"
                                onClick={() => setSelectedId(g.id)}
                                className={
                                    g.id === selected.id
                                        ? 'text-text'
                                        : 'hover:text-text'
                                }
                            >
                                {g.title}
                            </button>
                        </Fragment>
                    ))}
                </nav>

                <div className="flex items-center gap-4">
                    <Ring percent={p?.percent ?? null} />
                    <div className="min-w-0 flex-1">
                        <h2 className="font-serif text-lg text-text">
                            {selected.title}
                        </h2>
                        {selected.description && (
                            <p className="text-sm text-text-muted">
                                {selected.description}
                            </p>
                        )}
                        <p className="mt-1 text-xs text-text-muted">
                            {p?.basis}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap gap-2 text-xs text-text-muted">
                    {label && (
                        <span className="rounded-full border border-border px-2 py-1">
                            {label}
                        </span>
                    )}
                    <span className="rounded-full border border-border px-2 py-1">
                        {STATUS_LABEL[selected.status]}
                    </span>
                    <span className="rounded-full border border-border px-2 py-1">
                        {selected.priority} priority
                    </span>
                    {selected.deadline && (
                        <span className="rounded-full border border-border px-2 py-1">
                            Ends {String(selected.deadline)}
                        </span>
                    )}
                </div>

                <div className="flex flex-wrap gap-2">
                    {childOptions.map((h) => (
                        <button
                            key={h}
                            type="button"
                            onClick={() =>
                                setMode({
                                    kind: 'create',
                                    parentId: selected.id,
                                    horizon: h,
                                })
                            }
                            className="rounded-lg border border-primary px-3 py-1.5 text-xs text-primary hover:bg-primary hover:text-surface"
                        >
                            + {HORIZON_LABEL[h]}
                        </button>
                    ))}
                    <button
                        type="button"
                        onClick={() => setMode({ kind: 'edit' })}
                        className="rounded-lg border border-border px-3 py-1.5 text-xs text-text hover:bg-secondary"
                    >
                        Edit
                    </button>
                    <button
                        type="button"
                        onClick={() => deleteGoal(selected)}
                        className="rounded-lg border border-error/30 px-3 py-1.5 text-xs text-error hover:bg-error/10"
                    >
                        Delete
                    </button>
                </div>

                {mode?.kind === 'edit' && (
                    <GoalForm
                        key={`edit-${selected.id}`}
                        goals={goals}
                        lifeAreas={areas}
                        initial={selected}
                        onSaved={() => {
                            setMode(null);
                            void load();
                        }}
                        onCancel={() => setMode(null)}
                    />
                )}

                <div className="rounded-xl border border-border p-3">
                    <h3 className="mb-2 font-serif text-sm text-text">
                        Daily progress, last 7 days
                    </h3>
                    <div
                        className="flex h-14 items-end gap-1"
                        role="img"
                        aria-label={`${weekTotal} tasks completed in the last 7 days`}
                    >
                        {activity.map((a) => (
                            <div
                                key={a.date}
                                className="flex flex-1 flex-col items-center justify-end gap-1"
                                title={`${a.date}: ${a.count}`}
                            >
                                <div
                                    className="w-full rounded-t bg-primary/70"
                                    style={{
                                        height: `${(a.count / maxBar) * 100}%`,
                                        minHeight: a.count ? 4 : 0,
                                    }}
                                />
                                <span className="text-[9px] text-text-muted">
                                    {a.date.slice(8)}
                                </span>
                            </div>
                        ))}
                    </div>
                    <p className="mt-2 text-xs text-text-muted">
                        {weekTotal} task{weekTotal === 1 ? '' : 's'} completed
                        this week across this goal and its parts · {branchDone}{' '}
                        of {branchTasks.length} tasks done overall
                    </p>
                </div>

                <div className="rounded-xl border border-border p-3">
                    <h3 className="mb-2 font-serif text-sm text-text">
                        Tasks for this goal
                    </h3>
                    <form
                        onSubmit={quickTask}
                        className="mb-2 flex flex-wrap gap-2"
                    >
                        <input
                            className={`${inputCls} flex-1`}
                            value={qTitle}
                            onChange={(e) => setQTitle(e.target.value)}
                            placeholder="Add a task"
                            required
                            aria-label="Task title"
                        />
                        <input
                            className="rounded-lg border border-border bg-surface px-2 py-2 text-sm"
                            type="date"
                            value={qDate}
                            onChange={(e) => setQDate(e.target.value)}
                            aria-label="Date (optional)"
                        />
                        <button
                            type="submit"
                            className="rounded-lg bg-primary px-3 py-2 text-sm text-surface"
                        >
                            Add
                        </button>
                    </form>
                    {openTasks.length === 0 ? (
                        <p className="text-xs text-text-muted">
                            No open tasks linked directly to this goal.
                        </p>
                    ) : (
                        <ul className="space-y-1">
                            {openTasks.map((t) => (
                                <li
                                    key={t.id}
                                    className="flex items-center gap-2 rounded-lg bg-secondary/30 px-2 py-1.5"
                                >
                                    <button
                                        type="button"
                                        onClick={() => completeTask(t.id)}
                                        aria-label={`Complete ${t.title}`}
                                        className="h-5 w-5 shrink-0 rounded-full border-2 border-primary hover:bg-primary/10"
                                    />
                                    <span className="flex-1 truncate text-sm text-text">
                                        {t.title}
                                    </span>
                                    <span className="text-[10px] text-text-muted">
                                        {t.scheduled_date
                                            ? String(t.scheduled_date)
                                            : 'inbox'}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                <div className="rounded-xl border border-border p-3">
                    <div className="mb-2 flex items-center justify-between">
                        <h3 className="font-serif text-sm text-text">
                            Milestones
                        </h3>
                        <button
                            type="button"
                            onClick={() => setOpenMs((o) => !o)}
                            className="rounded-md border border-border px-2 py-1 text-xs hover:bg-secondary"
                        >
                            {openMs ? 'Close' : 'Add milestone'}
                        </button>
                    </div>
                    {openMs && (
                        <form
                            onSubmit={addMilestone}
                            className="mb-3 space-y-2"
                        >
                            <input
                                className={inputCls}
                                value={msTitle}
                                onChange={(e) => setMsTitle(e.target.value)}
                                placeholder="Milestone title"
                                required
                            />
                            <input
                                className={inputCls}
                                type="date"
                                value={msDue}
                                onChange={(e) => setMsDue(e.target.value)}
                            />
                            <button
                                type="submit"
                                className="w-full rounded-lg bg-primary px-3 py-2 font-medium text-surface"
                            >
                                Save milestone
                            </button>
                        </form>
                    )}
                    {myMs.length === 0 ? (
                        <p className="text-xs text-text-muted">
                            No milestones yet.
                        </p>
                    ) : (
                        <ul className="space-y-1">
                            {myMs.map((m) => (
                                <li
                                    key={m.id}
                                    className="flex items-center gap-2 rounded-lg border border-border px-2 py-1.5"
                                >
                                    <button
                                        type="button"
                                        onClick={() => toggleMilestone(m)}
                                        aria-pressed={m.status === 'completed'}
                                        aria-label={
                                            m.status === 'completed'
                                                ? 'Mark not done'
                                                : 'Mark done'
                                        }
                                        className={`h-5 w-5 shrink-0 rounded-md border text-xs ${
                                            m.status === 'completed'
                                                ? 'border-success bg-success/10 text-success'
                                                : 'border-border'
                                        }`}
                                    >
                                        {m.status === 'completed' ? '✓' : ''}
                                    </button>
                                    <div className="min-w-0 flex-1">
                                        <p
                                            className={`truncate text-sm ${m.status === 'completed' ? 'text-text-muted line-through' : 'text-text'}`}
                                        >
                                            {m.title}
                                        </p>
                                        {m.due_date && (
                                            <p className="text-[10px] text-text-muted">
                                                Due {String(m.due_date)}
                                            </p>
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => deleteMilestone(m.id)}
                                        className="px-1 text-error"
                                        aria-label="Delete milestone"
                                    >
                                        ×
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </section>
        );
    }

    return (
        <div className="space-y-5 p-4 pb-24 sm:p-6">
            <header className="flex items-center justify-between gap-3">
                <div>
                    <h1 className="font-serif text-text">Goals</h1>
                    <p className="text-sm text-text-muted">
                        {goals.length} goal{goals.length === 1 ? '' : 's'} ·{' '}
                        {goals.filter((g) => g.status === 'completed').length}{' '}
                        completed
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() =>
                        setMode(
                            mode?.kind === 'create' && mode.parentId === null
                                ? null
                                : {
                                      kind: 'create',
                                      parentId: null,
                                      horizon: 'year',
                                  }
                        )
                    }
                    className="rounded-lg bg-primary px-3 py-2 text-sm text-surface"
                >
                    {mode?.kind === 'create' && mode.parentId === null
                        ? 'Close'
                        : 'Add goal'}
                </button>
            </header>

            {error && (
                <p
                    role="alert"
                    className="rounded-xl border border-error/20 bg-error/10 p-3 text-sm text-error"
                >
                    {error}
                </p>
            )}

            {mode?.kind === 'create' && (
                <GoalForm
                    key={`create-${mode.parentId}-${mode.horizon}`}
                    goals={goals}
                    lifeAreas={areas}
                    parentId={mode.parentId}
                    defaultHorizon={mode.horizon}
                    horizonOptions={
                        mode.parentId != null
                            ? CHILD_OPTIONS[
                                  goals.find((g) => g.id === mode.parentId)
                                      ?.horizon ?? 'open'
                              ]
                            : undefined
                    }
                    onSaved={() => {
                        setMode(null);
                        void load();
                    }}
                    onCancel={() => setMode(null)}
                />
            )}

            {areas.length > 0 && goals.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setAreaFilter('')}
                        className={`rounded-full border px-3 py-1 text-xs ${areaFilter === '' ? 'border-primary bg-primary/10 text-primary' : 'border-border text-text-muted'}`}
                    >
                        All areas
                    </button>
                    {areas.map((a) => (
                        <button
                            key={a.id}
                            type="button"
                            onClick={() => setAreaFilter(String(a.id))}
                            aria-pressed={areaFilter === String(a.id)}
                            className={`flex items-center gap-1 rounded-full border px-3 py-1 text-xs ${
                                areaFilter === String(a.id)
                                    ? 'border-primary bg-primary/10 text-primary'
                                    : 'border-border text-text-muted'
                            }`}
                        >
                            <span
                                className="h-2 w-2 rounded-full"
                                style={{
                                    backgroundColor: a.color || 'transparent',
                                }}
                            />
                            {a.name}
                        </button>
                    ))}
                    <label className="ml-auto flex items-center gap-1 text-[11px] text-text-muted">
                        <input
                            type="checkbox"
                            checked={showArchived}
                            onChange={(e) => setShowArchived(e.target.checked)}
                        />
                        Show archived
                    </label>
                </div>
            )}

            {goals.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-surface p-6 text-center">
                    <p className="mb-3 text-text-muted">
                        Start with a year goal, then break it into quarters,
                        months and weeks.
                    </p>
                    <button
                        type="button"
                        onClick={() =>
                            setMode({
                                kind: 'create',
                                parentId: null,
                                horizon: 'year',
                            })
                        }
                        className="rounded-lg bg-primary px-3 py-2 text-sm text-surface"
                    >
                        Start a year goal
                    </button>
                </div>
            ) : (
                <ul className="space-y-1.5">
                    {roots.map((r) => renderNode(r, 0))}
                </ul>
            )}

            {detail}
        </div>
    );
}
