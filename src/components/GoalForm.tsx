import { useState } from 'react';
import { db, nowISO, localDateString } from '@/db/database';
import { goalSchema } from '@/lib/schemas';
import { errMsg } from '@/lib/errors';
import {
    type Goal,
    type LifeArea,
    type Horizon,
    HORIZON_LABEL,
    periodRange,
    weekRange,
    descendantIds,
    flattenTree,
} from '@/lib/goalTree';

const MONTH_NAMES = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];
const inputCls =
    'w-full px-3 py-2 border border-border rounded-lg bg-surface focus:ring-2 focus:ring-primary outline-none';

interface Props {
    goals: Goal[];
    lifeAreas: LifeArea[];
    initial?: Goal;
    parentId?: string | null;
    horizonOptions?: Horizon[];
    defaultHorizon?: Horizon;
    onSaved: () => void;
    onCancel: () => void;
}

export function GoalForm({
    goals,
    lifeAreas,
    initial,
    parentId = null,
    horizonOptions = ['year', 'quarter', 'month', 'week', 'open'],
    defaultHorizon = 'open',
    onSaved,
    onCancel,
}: Props) {
    const now = new Date();
    const parentGoal =
        goals.find((g) => g.id === (initial?.parent_goal_id ?? parentId)) ??
        null;
    const baseParts =
        (initial?.start_date ?? parentGoal?.start_date)
            ? String(initial?.start_date ?? parentGoal?.start_date)
                  .split('-')
                  .map(Number)
            : null;

    const [title, setTitle] = useState(initial?.title ?? '');
    const [description, setDescription] = useState(initial?.description ?? '');
    const [lifeArea, setLifeArea] = useState(
        initial?.life_area_id
            ? String(initial.life_area_id)
            : parentGoal?.life_area_id
              ? String(parentGoal.life_area_id)
              : ''
    );
    const [newArea, setNewArea] = useState('');
    const [priority, setPriority] = useState<Goal['priority']>(
        initial?.priority ?? 'medium'
    );
    const [status, setStatus] = useState<Goal['status']>(
        initial?.status ?? 'active'
    );
    const [method, setMethod] = useState<Goal['progress_method']>(
        initial?.progress_method ?? 'task_based'
    );
    const [manual, setManual] = useState(
        initial?.manual_progress != null ? String(initial.manual_progress) : ''
    );
    const [horizon, setHorizon] = useState<Horizon>(
        initial?.horizon ?? defaultHorizon
    );
    const [year, setYear] = useState(
        String(baseParts?.[0] ?? now.getFullYear())
    );
    const [quarter, setQuarter] = useState(
        String(
            baseParts
                ? Math.floor((baseParts[1] - 1) / 3) + 1
                : Math.floor(now.getMonth() / 3) + 1
        )
    );
    const [month, setMonth] = useState(
        String(baseParts?.[1] ?? now.getMonth() + 1)
    );
    const [weekDate, setWeekDate] = useState(
        initial?.start_date ? String(initial.start_date) : localDateString(now)
    );
    const [start, setStart] = useState(
        initial?.start_date ? String(initial.start_date) : ''
    );
    const [deadline, setDeadline] = useState(
        initial?.deadline ? String(initial.deadline) : ''
    );
    const [parent, setParent] = useState(
        initial
            ? initial.parent_goal_id != null
                ? String(initial.parent_goal_id)
                : ''
            : parentId != null
              ? String(parentId)
              : ''
    );
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const blocked = initial
        ? new Set([initial.id, ...descendantIds(initial.id, goals)])
        : new Set<string>();
    const parentRows = flattenTree(goals).filter(
        ({ goal }) => !blocked.has(goal.id)
    );

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setBusy(true);
        try {
            let areaId: string | undefined =
                lifeArea && lifeArea !== '__new' ? lifeArea : undefined;
            if (lifeArea === '__new') {
                const name = newArea.trim();
                if (!name)
                    throw new Error('Enter a name for the new life area.');
                const dup = lifeAreas.find(
                    (a) => a.name.toLowerCase() === name.toLowerCase()
                );
                if (dup) areaId = dup.id;
                else {
                    const t = nowISO();
                    areaId = await db.life_areas.add({
                        name,
                        archived: false,
                        created_at: t,
                        updated_at: t,
                    } as any);
                }
            }

            let s: string | undefined;
            let d: string | undefined;
            if (horizon === 'year') [s, d] = periodRange('year', Number(year));
            else if (horizon === 'quarter')
                [s, d] = periodRange('quarter', Number(year), Number(quarter));
            else if (horizon === 'month')
                [s, d] = periodRange('month', Number(year), Number(month));
            else if (horizon === 'week') [s, d] = weekRange(weekDate);
            else {
                s = start || undefined;
                d = deadline || undefined;
            }

            const t = nowISO();
            const parsed = goalSchema.parse({
                title: title.trim(),
                description: description.trim() || undefined,
                life_area_id: areaId,
                status,
                priority,
                start_date: s,
                deadline: d,
                progress_method: method,
                manual_progress:
                    method === 'manual'
                        ? Math.min(100, Math.max(0, Number(manual) || 0))
                        : undefined,
                created_at: initial?.created_at ?? t,
                updated_at: t,
            });
            const record = {
                ...parsed,
                horizon,
                parent_goal_id: parent || null,
            };
            if (initial) await db.goals.update(initial.id, record as any);
            else await db.goals.add(record as any);
            onSaved();
        } catch (err) {
            setError(errMsg(err, 'Could not save the goal.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <form
            onSubmit={submit}
            className="space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-sm"
        >
            <h3 className="font-serif text-text">
                {initial
                    ? 'Edit goal'
                    : parentGoal
                      ? `New sub-goal under "${parentGoal.title}"`
                      : 'New goal'}
            </h3>

            <input
                className={inputCls}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                    horizon === 'week'
                        ? 'e.g. Three 5k runs'
                        : 'e.g. Run a half marathon'
                }
                required
                aria-label="Goal title"
            />
            <input
                className={inputCls}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Why this matters (optional)"
                aria-label="Description"
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-[11px] text-text-muted">
                    Time frame
                    <select
                        className={inputCls}
                        value={horizon}
                        onChange={(e) => setHorizon(e.target.value as Horizon)}
                    >
                        {horizonOptions.map((h) => (
                            <option key={h} value={h}>
                                {HORIZON_LABEL[h]}
                            </option>
                        ))}
                        {initial?.horizon &&
                            !horizonOptions.includes(initial.horizon) && (
                                <option value={initial.horizon}>
                                    {HORIZON_LABEL[initial.horizon]}
                                </option>
                            )}
                    </select>
                </label>

                {horizon === 'year' && (
                    <label className="text-[11px] text-text-muted">
                        Year
                        <input
                            className={inputCls}
                            type="number"
                            min="2000"
                            max="2100"
                            value={year}
                            onChange={(e) => setYear(e.target.value)}
                        />
                    </label>
                )}
                {horizon === 'quarter' && (
                    <div className="grid grid-cols-2 gap-2">
                        <label className="text-[11px] text-text-muted">
                            Quarter
                            <select
                                className={inputCls}
                                value={quarter}
                                onChange={(e) => setQuarter(e.target.value)}
                            >
                                {[1, 2, 3, 4].map((q) => (
                                    <option key={q} value={q}>
                                        Q{q}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="text-[11px] text-text-muted">
                            Year
                            <input
                                className={inputCls}
                                type="number"
                                value={year}
                                onChange={(e) => setYear(e.target.value)}
                            />
                        </label>
                    </div>
                )}
                {horizon === 'month' && (
                    <div className="grid grid-cols-2 gap-2">
                        <label className="text-[11px] text-text-muted">
                            Month
                            <select
                                className={inputCls}
                                value={month}
                                onChange={(e) => setMonth(e.target.value)}
                            >
                                {MONTH_NAMES.map((m, i) => (
                                    <option key={m} value={i + 1}>
                                        {m}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="text-[11px] text-text-muted">
                            Year
                            <input
                                className={inputCls}
                                type="number"
                                value={year}
                                onChange={(e) => setYear(e.target.value)}
                            />
                        </label>
                    </div>
                )}
                {horizon === 'week' && (
                    <label className="text-[11px] text-text-muted">
                        Any day in that week
                        <input
                            className={inputCls}
                            type="date"
                            value={weekDate}
                            onChange={(e) => setWeekDate(e.target.value)}
                        />
                        <span className="mt-1 block">
                            {weekRange(weekDate).join(' to ')}
                        </span>
                    </label>
                )}
            </div>

            {horizon === 'open' && (
                <div className="grid grid-cols-2 gap-3">
                    <label className="text-[11px] text-text-muted">
                        Start (optional)
                        <input
                            className={inputCls}
                            type="date"
                            value={start}
                            onChange={(e) => setStart(e.target.value)}
                        />
                    </label>
                    <label className="text-[11px] text-text-muted">
                        Deadline (optional)
                        <input
                            className={inputCls}
                            type="date"
                            value={deadline}
                            onChange={(e) => setDeadline(e.target.value)}
                        />
                    </label>
                </div>
            )}

            <label className="block text-[11px] text-text-muted">
                Part of
                <select
                    className={inputCls}
                    value={parent}
                    onChange={(e) => setParent(e.target.value)}
                >
                    <option value="">Top level</option>
                    {parentRows.map(({ goal, depth }) => (
                        <option key={goal.id} value={goal.id}>
                            {'\u00A0\u00A0'.repeat(depth)}
                            {depth > 0 ? '↳ ' : ''}
                            {goal.title}
                        </option>
                    ))}
                </select>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-[11px] text-text-muted">
                    Life area
                    <select
                        className={inputCls}
                        value={lifeArea}
                        onChange={(e) => setLifeArea(e.target.value)}
                    >
                        <option value="">None</option>
                        {lifeAreas.map((a) => (
                            <option key={a.id} value={a.id}>
                                {a.name}
                            </option>
                        ))}
                        <option value="__new">+ New life area…</option>
                    </select>
                </label>
                <label className="text-[11px] text-text-muted">
                    Priority
                    <select
                        className={inputCls}
                        value={priority}
                        onChange={(e) =>
                            setPriority(e.target.value as Goal['priority'])
                        }
                    >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                    </select>
                </label>
            </div>

            {lifeArea === '__new' && (
                <input
                    className={inputCls}
                    value={newArea}
                    onChange={(e) => setNewArea(e.target.value)}
                    placeholder="Name of the new life area"
                    aria-label="New life area name"
                />
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-[11px] text-text-muted">
                    Status
                    <select
                        className={inputCls}
                        value={status}
                        onChange={(e) =>
                            setStatus(e.target.value as Goal['status'])
                        }
                    >
                        <option value="not_started">Not started</option>
                        <option value="active">Active</option>
                        <option value="paused">Paused</option>
                        <option value="completed">Completed</option>
                        <option value="archived">Archived</option>
                    </select>
                </label>
                <label className="text-[11px] text-text-muted">
                    Progress comes from
                    <select
                        className={inputCls}
                        value={method}
                        onChange={(e) =>
                            setMethod(e.target.value as Goal['progress_method'])
                        }
                    >
                        <option value="task_based">
                            Tasks, milestones and sub-goals
                        </option>
                        <option value="manual">A number I set</option>
                    </select>
                </label>
            </div>

            {method === 'manual' && (
                <label className="block text-[11px] text-text-muted">
                    Progress (0 to 100)
                    <input
                        className={inputCls}
                        type="number"
                        min="0"
                        max="100"
                        value={manual}
                        onChange={(e) => setManual(e.target.value)}
                    />
                </label>
            )}

            {error && (
                <p role="alert" className="text-sm text-error">
                    {error}
                </p>
            )}

            <div className="flex gap-2">
                <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 rounded-lg bg-primary px-3 py-2 font-medium text-surface hover:bg-primary-hover disabled:opacity-50"
                >
                    {initial ? 'Save changes' : 'Create goal'}
                </button>
                <button
                    type="button"
                    onClick={onCancel}
                    className="rounded-lg border border-border px-3 py-2 text-text hover:bg-secondary"
                >
                    Cancel
                </button>
            </div>
        </form>
    );
}
