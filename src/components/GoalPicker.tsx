import { useEffect, useState } from 'react';
import { db } from '@/db/database';
import { flattenTree, periodLabel, type Goal } from '@/lib/goalTree';

export function GoalPicker({
    value,
    onChange,
    label = 'Linked goal',
}: {
    value: string;
    onChange: (v: string) => void;
    label?: string;
}) {
    const [goals, setGoals] = useState<Goal[]>([]);

    useEffect(() => {
        db.goals.toArray().then((g) => setGoals(g as unknown as Goal[]));
    }, []);

    const rows = flattenTree(goals).filter(
        ({ goal }) =>
            (goal.status !== 'archived' && goal.status !== 'completed') ||
            String(goal.id) === value
    );

    return (
        <label className="block text-[11px] text-text-muted">
            {label}
            <select
                className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
            >
                <option value="">None</option>
                {rows.map(({ goal, depth }) => {
                    const p = periodLabel(goal);
                    return (
                        <option key={goal.id} value={goal.id}>
                            {'\u00A0\u00A0'.repeat(depth)}
                            {depth > 0 ? '↳ ' : ''}
                            {goal.title}
                            {p ? ` · ${p}` : ''}
                        </option>
                    );
                })}
            </select>
        </label>
    );
}
