import { useState, useEffect, useCallback } from 'react';
import {
    db,
    todayISO,
    localDateString,
    nowISO,
    type HabitDefinition,
    type HabitLog,
} from '@/db/database';
import { habitDefinitionSchema, habitLogSchema } from '@/lib/schemas';
import {
    isHabitDueOn,
    evaluateHabitDay,
    habitConsistency,
} from '@/lib/calculations';
import { errMsg } from '@/lib/errors';

const METHOD_LABEL: Record<string, string> = {
    yes_no: 'Yes / No',
    count: 'Count',
    duration: 'Duration (min)',
    max_limit: 'Maximum limit',
    occurrence: 'Occurrence (reduction)',
};
const DIRECTION_LABEL: Record<string, string> = {
    build: 'Build',
    reduce: 'Reduce / break',
};
const SCHEDULE_LABEL: Record<string, string> = {
    daily: 'Daily',
    weekdays: 'Selected weekdays',
    times_per_week: 'X times per week',
};
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const inputCls =
    'w-full px-3 py-2 border border-border rounded-lg bg-surface focus:ring-2 focus:ring-primary outline-none';

const recentDays = (): string[] => {
    const days: string[] = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        days.push(localDateString(d));
    }
    return days;
};

function HabitCard({
    habit,
    allLogs,
    onStateChange,
    onDelete,
    onChanged,
}: {
    habit: HabitDefinition;
    allLogs: HabitLog[];
    onStateChange: (id: string, state: HabitDefinition['state']) => void;
    onDelete: (id: string) => void;
    onChanged: () => void;
}) {
    const todayStr = todayISO();
    const [openLog, setOpenLog] = useState(false);
    const [ciDate, setCiDate] = useState(todayStr);
    const [ciValue, setCiValue] = useState('');
    const [ciResult, setCiResult] = useState<HabitLog['result']>('successful');
    const [ciNotes, setCiNotes] = useState('');
    const [logError, setLogError] = useState<string | null>(null);

    const logFor = (date: string) =>
        allLogs.find(
            (l) => l.habit_definition_id === habit.id && l.date === date
        );

    const dueToday = isHabitDueOn(habit, todayStr);
    const todayLog = logFor(todayStr);
    const days = recentDays();
    const needsValue = habit.tracking_method !== 'yes_no';
    const showForm = openLog || (dueToday && !todayLog);

    const summary = (() => {
        const dueDates = days.filter((d) => isHabitDueOn(habit, d));
        const evals = dueDates.map((d) => {
            const log = logFor(d);
            return evaluateHabitDay(
                habit,
                d,
                log ? { value: log.value, result: log.result } : null
            );
        });
        const consistency = habitConsistency(
            habit,
            allLogs
                .filter((l) => l.habit_definition_id === habit.id)
                .map((l) => ({ date: String(l.date), result: l.result })),
            days
        );
        return {
            due: dueDates.length,
            recorded: evals.filter((e) => e.recorded).length,
            successful: evals.filter((e) => e.successful === true).length,
            consistency,
        };
    })();

    const closeForm = () => {
        setOpenLog(false);
        setCiDate(todayStr);
        setCiValue('');
        setCiNotes('');
        setCiResult('successful');
        setLogError(null);
    };

    const openDay = (d: string) => {
        const ex = logFor(d);
        setOpenLog(true);
        setCiDate(d);
        setCiValue(ex ? String(ex.value) : '');
        setCiResult(ex ? ex.result : 'successful');
        setCiNotes(ex?.notes ?? '');
        setLogError(null);
    };

    const submitLog = async (e: React.FormEvent) => {
        e.preventDefault();
        setLogError(null);
        try {
            const now = nowISO();
            const existing = logFor(ciDate);
            const value = needsValue
                ? Math.round(Number(ciValue || 0))
                : ciResult === 'successful'
                  ? 1
                  : 0;
            const parsed = habitLogSchema.parse({
                habit_definition_id: habit.id!,
                date: ciDate,
                value,
                result: ciResult,
                notes: ciNotes.trim() || undefined,
                created_at: existing?.created_at ?? now,
                updated_at: now,
            });
            if (existing)
                await db.habit_logs.update(existing.id!, parsed as any);
            else await db.habit_logs.add(parsed as any);
            closeForm();
            onChanged();
        } catch (err) {
            setLogError(errMsg(err, 'Could not save the check-in.'));
        }
    };

    const dayStatus = (d: string) => {
        const log = logFor(d);
        const res = evaluateHabitDay(
            habit,
            d,
            log ? { value: log.value, result: log.result } : null
        );
        if (!res.due) return 'off';
        if (res.successful === true) return 'success';
        if (res.successful === false) return 'fail';
        if (res.recorded) return 'logged';
        return 'due';
    };

    const STATUS_TEXT: Record<string, string> = {
        off: 'Not scheduled',
        due: 'Due, not recorded',
        success: 'Successful',
        fail: 'Unsuccessful',
        logged: 'Logged',
    };

    return (
        <div className="p-4 rounded-2xl border border-border bg-surface">
            <div className="flex items-start justify-between gap-3 mb-2">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                        <h2 className="font-serif text-text truncate">
                            {habit.name}
                        </h2>
                        <span
                            className={`px-2 py-0.5 rounded-md text-xs border ${
                                habit.state === 'active'
                                    ? 'border-success text-success bg-success/10'
                                    : 'border-text-muted text-text-muted'
                            }`}
                        >
                            {habit.state === 'active'
                                ? 'Active'
                                : habit.state === 'paused'
                                  ? 'Paused'
                                  : 'Archived'}
                        </span>
                    </div>
                    <p className="text-[11px] text-text-muted">
                        {DIRECTION_LABEL[habit.direction]} ·{' '}
                        {SCHEDULE_LABEL[habit.schedule_type]} ·{' '}
                        {METHOD_LABEL[habit.tracking_method]} · target{' '}
                        {habit.target}
                    </p>
                </div>
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={() =>
                            onStateChange(
                                habit.id!,
                                habit.state === 'active' ? 'paused' : 'active'
                            )
                        }
                        className="px-2 py-1 rounded-md hover:bg-secondary text-text-muted"
                        aria-label={
                            habit.state === 'active'
                                ? 'Pause habit'
                                : 'Activate habit'
                        }
                    >
                        {habit.state === 'active' ? '⏸' : '▶'}
                    </button>
                    <button
                        type="button"
                        onClick={() => onDelete(habit.id!)}
                        className="px-2 py-1 rounded-md hover:bg-error/10 text-error"
                        aria-label="Delete habit"
                    >
                        ×
                    </button>
                </div>
            </div>

            {showForm ? (
                <form
                    onSubmit={submitLog}
                    className="mb-3 p-3 rounded-xl border border-primary bg-primary/5 space-y-2"
                >
                    <p className="text-xs text-primary font-medium">
                        {openLog
                            ? `Check-in for ${ciDate}`
                            : `Due today (${todayStr})`}
                    </p>
                    <div className="flex flex-wrap items-end gap-2">
                        {needsValue && (
                            <label className="text-[11px] text-text-muted">
                                {habit.tracking_method === 'duration'
                                    ? 'Minutes'
                                    : 'Amount'}
                                <input
                                    className="mt-1 w-20 px-2 py-1 border border-border rounded-lg bg-surface text-sm"
                                    type="number"
                                    min="0"
                                    value={ciValue}
                                    onChange={(e) => setCiValue(e.target.value)}
                                />
                            </label>
                        )}
                        <label className="text-[11px] text-text-muted">
                            Result
                            <select
                                className="mt-1 px-2 py-1 border border-border rounded-lg bg-surface text-sm"
                                value={ciResult}
                                onChange={(e) =>
                                    setCiResult(
                                        e.target.value as HabitLog['result']
                                    )
                                }
                            >
                                <option value="successful">Successful</option>
                                <option value="unsuccessful">
                                    Unsuccessful
                                </option>
                                <option value="skipped">Skipped</option>
                            </select>
                        </label>
                        <button
                            type="submit"
                            className="px-3 py-1.5 bg-primary text-surface rounded-lg text-sm font-medium hover:bg-primary-hover transition-colors"
                        >
                            Save
                        </button>
                        {openLog && (
                            <button
                                type="button"
                                onClick={closeForm}
                                className="px-3 py-1.5 border border-border rounded-lg text-sm text-text hover:bg-secondary"
                            >
                                Cancel
                            </button>
                        )}
                    </div>
                    {logError && (
                        <p role="alert" className="text-xs text-error">
                            {logError}
                        </p>
                    )}
                </form>
            ) : dueToday && todayLog ? (
                <p className="mb-3 p-2 rounded-lg bg-success/10 text-success text-xs text-center">
                    Logged today: {todayLog.result.replace(/_/g, ' ')}
                </p>
            ) : null}

            <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                <span>
                    Due: {summary.due} · Recorded: {summary.recorded} ·
                    Successful: {summary.successful}
                </span>
                <span>
                    Consistency: {summary.consistency.consistency}% (
                    {summary.consistency.completed} of {summary.consistency.due}
                    )
                </span>
            </div>

            <div className="grid grid-cols-7 gap-1">
                {days.map((d) => {
                    const status = dayStatus(d);
                    const isToday = d === todayStr;
                    let tone = 'bg-transparent border-border';
                    if (status === 'success')
                        tone = 'bg-success/10 border-success/40';
                    else if (status === 'fail')
                        tone = 'bg-error/10 border-error/40';
                    else if (status === 'logged')
                        tone = 'bg-text-muted/10 border-text-muted/30';
                    else if (status === 'due')
                        tone = 'bg-primary/10 border-primary/50';
                    return (
                        <button
                            key={d}
                            type="button"
                            onClick={() => openDay(d)}
                            disabled={status === 'off'}
                            title={`${d}: ${STATUS_TEXT[status]}`}
                            aria-label={`${d}: ${STATUS_TEXT[status]}`}
                            className={`w-full aspect-square rounded-md text-[10px] border ${tone} ${
                                isToday ? 'ring-2 ring-primary' : ''
                            } disabled:opacity-40`}
                        >
                            {d.slice(5)}
                            <span className="sr-only">
                                {' '}
                                {STATUS_TEXT[status]}
                            </span>
                        </button>
                    );
                })}
            </div>
            <p className="mt-2 text-[10px] text-text-muted">
                Tap a day to log or correct it. Unrecorded days are not counted
                as missed until they pass.
            </p>
        </div>
    );
}

export function HabitsPage() {
    const [habits, setHabits] = useState<HabitDefinition[]>([]);
    const [logs, setLogs] = useState<HabitLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [openCreate, setOpenCreate] = useState(false);
    const [hName, setHName] = useState('');
    const [hDirection, setHDirection] = useState<'build' | 'reduce'>('build');
    const [hSchedule, setHSchedule] = useState<
        'daily' | 'weekdays' | 'times_per_week'
    >('daily');
    const [hWeekdays, setHWeekdays] = useState<number[]>([]);
    const [hTimesPerWeek, setHTimesPerWeek] = useState('');
    const [hMethod, setHMethod] =
        useState<HabitDefinition['tracking_method']>('yes_no');
    const [hTarget, setHTarget] = useState('1');
    const [hStart, setHStart] = useState('');

    const loadData = useCallback(async () => {
        try {
            const [hs, ls] = await Promise.all([
                db.habit_definitions.toArray(),
                db.habit_logs.toArray(),
            ]);
            hs.sort((a, b) =>
                String(b.updated_at ?? '').localeCompare(
                    String(a.updated_at ?? '')
                )
            );
            setHabits(hs);
            setLogs(ls);
        } catch (e) {
            setError(errMsg(e, 'Failed to load habits.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    const createHabit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        if (hSchedule === 'weekdays' && hWeekdays.length === 0) {
            setError('Pick at least one weekday.');
            return;
        }
        if (hSchedule === 'times_per_week' && !hTimesPerWeek) {
            setError('Enter how many times per week.');
            return;
        }
        try {
            const now = nowISO();
            const parsed = habitDefinitionSchema.parse({
                name: hName.trim(),
                direction: hDirection,
                schedule_type: hSchedule,
                weekdays: hSchedule === 'weekdays' ? hWeekdays : null,
                times_per_week:
                    hSchedule === 'times_per_week'
                        ? Number(hTimesPerWeek)
                        : null,
                target: Number(hTarget) || 1,
                tracking_method: hMethod,
                start_date: hStart || undefined,
                state: 'active',
                created_at: now,
                updated_at: now,
            });
            await db.habit_definitions.add(parsed as any);
            setOpenCreate(false);
            setHName('');
            setHWeekdays([]);
            setHTimesPerWeek('');
            setHTarget('1');
            setHStart('');
            await loadData();
        } catch (err) {
            setError(errMsg(err, 'Failed to create the habit.'));
        }
    };

    const updateHabitState = async (
        id: string,
        state: HabitDefinition['state']
    ) => {
        try {
            await db.habit_definitions.update(id, {
                state,
                updated_at: nowISO(),
            });
            await loadData();
        } catch (err) {
            setError(errMsg(err, 'Failed to update the habit.'));
        }
    };

    const deleteHabit = async (id: string) => {
        if (!window.confirm('Delete this habit and its check-in history?'))
            return;
        try {
            await db.transaction(
                'rw',
                db.habit_definitions,
                db.habit_logs,
                async () => {
                    await db.habit_logs
                        .where('habit_definition_id')
                        .equals(id)
                        .delete();
                    await db.habit_definitions.delete(id);
                }
            );
            await loadData();
        } catch (err) {
            setError(errMsg(err, 'Failed to delete the habit.'));
        }
    };

    if (loading) {
        return (
            <div className="p-6">
                <p className="text-text-muted">Loading habits…</p>
            </div>
        );
    }

    return (
        <div className="p-4 sm:p-6 pb-24">
            <div className="mb-6 flex items-center justify-between gap-3">
                <h1 className="font-serif text-text">Habits</h1>
                <button
                    type="button"
                    onClick={() => setOpenCreate((o) => !o)}
                    className="px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
                >
                    {openCreate ? 'Close' : '+ Add habit'}
                </button>
            </div>

            {openCreate && (
                <form
                    onSubmit={createHabit}
                    className="mb-6 p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3"
                >
                    <input
                        className={inputCls}
                        value={hName}
                        onChange={(e) => setHName(e.target.value)}
                        placeholder="e.g. Morning walk"
                        required
                        aria-label="Habit name"
                    />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <select
                            className={inputCls}
                            value={hDirection}
                            onChange={(e) =>
                                setHDirection(
                                    e.target.value as 'build' | 'reduce'
                                )
                            }
                            aria-label="Direction"
                        >
                            <option value="build">Build habit</option>
                            <option value="reduce">Reduce / break</option>
                        </select>
                        <select
                            className={inputCls}
                            value={hSchedule}
                            onChange={(e) =>
                                setHSchedule(e.target.value as typeof hSchedule)
                            }
                            aria-label="Schedule"
                        >
                            <option value="daily">Daily</option>
                            <option value="weekdays">Selected weekdays</option>
                            <option value="times_per_week">
                                X times per week
                            </option>
                        </select>
                        <select
                            className={inputCls}
                            value={hMethod}
                            onChange={(e) =>
                                setHMethod(
                                    e.target
                                        .value as HabitDefinition['tracking_method']
                                )
                            }
                            aria-label="Tracking method"
                        >
                            <option value="yes_no">Yes / No</option>
                            <option value="count">Count</option>
                            <option value="duration">Duration (min)</option>
                            <option value="max_limit">Maximum limit</option>
                            <option value="occurrence">
                                Occurrence (reduction)
                            </option>
                        </select>
                    </div>

                    {hSchedule === 'weekdays' && (
                        <div>
                            <p className="mb-1 text-xs font-medium text-text-muted">
                                Select weekdays
                            </p>
                            <div className="flex flex-wrap gap-1">
                                {WEEKDAYS.map((day, i) => (
                                    <button
                                        key={day}
                                        type="button"
                                        aria-pressed={hWeekdays.includes(i)}
                                        onClick={() =>
                                            setHWeekdays((cur) =>
                                                cur.includes(i)
                                                    ? cur.filter((x) => x !== i)
                                                    : [...cur, i].sort(
                                                          (a, b) => a - b
                                                      )
                                            )
                                        }
                                        className={`px-3 py-1.5 rounded-md text-xs border ${
                                            hWeekdays.includes(i)
                                                ? 'border-primary bg-primary/10 text-primary'
                                                : 'border-border text-text-muted hover:bg-secondary'
                                        }`}
                                    >
                                        {day}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                        {hSchedule === 'times_per_week' && (
                            <label className="text-[11px] text-text-muted">
                                Times per week
                                <input
                                    className={inputCls}
                                    type="number"
                                    min="1"
                                    max="7"
                                    value={hTimesPerWeek}
                                    onChange={(e) =>
                                        setHTimesPerWeek(e.target.value)
                                    }
                                />
                            </label>
                        )}
                        <label className="text-[11px] text-text-muted">
                            Target
                            <input
                                className={inputCls}
                                type="number"
                                min="1"
                                value={hTarget}
                                onChange={(e) => setHTarget(e.target.value)}
                            />
                        </label>
                        <label className="text-[11px] text-text-muted">
                            Start date (optional)
                            <input
                                className={inputCls}
                                type="date"
                                value={hStart}
                                onChange={(e) => setHStart(e.target.value)}
                            />
                        </label>
                    </div>

                    {error && (
                        <p role="alert" className="text-sm text-error">
                            {error}
                        </p>
                    )}
                    <button
                        type="submit"
                        className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors"
                    >
                        Create habit
                    </button>
                </form>
            )}

            {!openCreate && error && (
                <p role="alert" className="mb-4 text-sm text-error">
                    {error}
                </p>
            )}

            {habits.length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-border bg-surface text-center">
                    <p className="text-text-muted">
                        No habits yet. Add one to build or break.
                    </p>
                </div>
            ) : (
                <div className="space-y-3">
                    {habits.map((habit) => (
                        <HabitCard
                            key={habit.id}
                            habit={habit}
                            allLogs={logs}
                            onStateChange={updateHabitState}
                            onDelete={deleteHabit}
                            onChanged={loadData}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
