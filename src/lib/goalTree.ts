import { localDateString, type Id } from '@/db/database';

export type Horizon = 'year' | 'quarter' | 'month' | 'week' | 'open';
export type GoalStatus =
    | 'not_started'
    | 'active'
    | 'paused'
    | 'completed'
    | 'archived';

export interface Goal {
    id: Id;
    title: string;
    description?: string | null;
    life_area_id?: Id | null;
    status: GoalStatus;
    priority: 'low' | 'medium' | 'high';
    start_date?: string | null;
    deadline?: string | null;
    progress_method: 'task_based' | 'manual';
    manual_progress?: number | null;
    horizon?: Horizon | null;
    parent_goal_id?: Id | null;
    created_at: string;
    updated_at: string;
}

export interface LifeArea {
    id: Id;
    name: string;
    color?: string | null;
    archived: boolean;
}

export interface Milestone {
    id: Id;
    goal_id: Id;
    title: string;
    status: 'not_started' | 'active' | 'completed' | 'archived';
    due_date?: string | null;
}

export interface TaskLite {
    id: Id;
    title: string;
    goal_id?: Id | null;
    status: string;
    scheduled_date?: string | null;
    completed_at?: string | null;
}

export const HORIZON_LABEL: Record<Horizon, string> = {
    year: 'Year',
    quarter: 'Quarter',
    month: 'Month',
    week: 'Week',
    open: 'Open-ended',
};

export const CHILD_OPTIONS: Record<Horizon, Horizon[]> = {
    year: ['quarter', 'month', 'week'],
    quarter: ['month', 'week'],
    month: ['week'],
    week: [],
    open: ['year', 'quarter', 'month', 'week', 'open'],
};

const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];
const ymd = (d: Date) => localDateString(d);

export function periodRange(
    h: 'year' | 'quarter' | 'month',
    year: number,
    index = 1
): [string, string] {
    if (h === 'year')
        return [ymd(new Date(year, 0, 1)), ymd(new Date(year, 11, 31))];
    if (h === 'quarter')
        return [
            ymd(new Date(year, (index - 1) * 3, 1)),
            ymd(new Date(year, index * 3, 0)),
        ];
    return [ymd(new Date(year, index - 1, 1)), ymd(new Date(year, index, 0))];
}

export function weekRange(day: string): [string, string] {
    const d = new Date(`${day}T00:00:00`);
    d.setDate(d.getDate() - d.getDay());
    const start = ymd(d);
    d.setDate(d.getDate() + 6);
    return [start, ymd(d)];
}

export function periodLabel(
    g: Pick<Goal, 'horizon' | 'start_date'>
): string | null {
    if (!g.horizon || g.horizon === 'open' || !g.start_date) return null;
    const [y, m, d] = String(g.start_date).split('-').map(Number);
    if (g.horizon === 'year') return String(y);
    if (g.horizon === 'quarter') return `Q${Math.floor((m - 1) / 3) + 1} ${y}`;
    if (g.horizon === 'month') return `${MONTHS[m - 1]} ${y}`;
    return `Week of ${d} ${MONTHS[m - 1]}`;
}

export function childrenMap(goals: Goal[]): Map<Id | null, Goal[]> {
    const ids = new Set(goals.map((g) => g.id));
    const map = new Map<Id | null, Goal[]>();
    for (const g of goals) {
        const key =
            g.parent_goal_id != null && ids.has(g.parent_goal_id)
                ? g.parent_goal_id
                : null;
        const list = map.get(key) ?? [];
        list.push(g);
        map.set(key, list);
    }
    for (const list of map.values()) {
        list.sort(
            (a, b) =>
                String(a.start_date ?? '9999').localeCompare(
                    String(b.start_date ?? '9999')
                ) || a.title.localeCompare(b.title)
        );
    }
    return map;
}

export function descendantIds(id: Id, goals: Goal[]): Set<Id> {
    const map = childrenMap(goals);
    const out = new Set<Id>();
    const walk = (x: Id) => {
        for (const c of map.get(x) ?? []) {
            if (!out.has(c.id)) {
                out.add(c.id);
                walk(c.id);
            }
        }
    };
    walk(id);
    return out;
}

export function goalPath(id: Id, goals: Goal[]): Goal[] {
    const byId = new Map(goals.map((g) => [g.id, g]));
    const seen = new Set<Id>();
    const path: Goal[] = [];
    let cur = byId.get(id);
    while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        path.unshift(cur);
        cur =
            cur.parent_goal_id != null
                ? byId.get(cur.parent_goal_id)
                : undefined;
    }
    return path;
}

export function flattenTree(goals: Goal[]): { goal: Goal; depth: number }[] {
    const map = childrenMap(goals);
    const out: { goal: Goal; depth: number }[] = [];
    const seen = new Set<Id>();
    const walk = (g: Goal, depth: number) => {
        if (seen.has(g.id)) return;
        seen.add(g.id);
        out.push({ goal: g, depth });
        for (const c of map.get(g.id) ?? []) walk(c, depth + 1);
    };
    for (const r of map.get(null) ?? []) walk(r, 0);
    return out;
}

export interface Progress {
    percent: number | null;
    directDone: number;
    directTotal: number;
    childrenMeasured: number;
    basis: string;
}

export function computeProgress(
    goals: Goal[],
    tasks: TaskLite[],
    milestones: Milestone[]
): Map<Id, Progress> {
    const kids = childrenMap(goals);
    const tasksBy = new Map<Id, TaskLite[]>();
    for (const t of tasks) {
        if (t.goal_id == null || t.status === 'cancelled') continue;
        const l = tasksBy.get(t.goal_id) ?? [];
        l.push(t);
        tasksBy.set(t.goal_id, l);
    }
    const msBy = new Map<Id, Milestone[]>();
    for (const m of milestones) {
        if (m.status === 'archived') continue;
        const l = msBy.get(m.goal_id) ?? [];
        l.push(m);
        msBy.set(m.goal_id, l);
    }

    const result = new Map<Id, Progress>();
    const visiting = new Set<Id>();

    const calc = (g: Goal): Progress => {
        const hit = result.get(g.id);
        if (hit) return hit;
        if (visiting.has(g.id)) {
            return {
                percent: null,
                directDone: 0,
                directTotal: 0,
                childrenMeasured: 0,
                basis: '',
            };
        }
        visiting.add(g.id);

        const own = tasksBy.get(g.id) ?? [];
        const ms = msBy.get(g.id) ?? [];
        const directTotal = own.length + ms.length;
        const directDone =
            own.filter((t) => t.status === 'completed').length +
            ms.filter((m) => m.status === 'completed').length;
        const childProg = (kids.get(g.id) ?? [])
            .filter((c) => c.status !== 'archived')
            .map(calc);
        const measured = childProg.filter((c) => c.percent !== null);

        let percent: number | null;
        let basis: string;
        if (g.progress_method === 'manual') {
            percent = g.manual_progress ?? null;
            basis = 'Progress you set yourself';
        } else if (g.status === 'completed') {
            percent = 100;
            basis = 'Marked completed';
        } else {
            const parts: number[] = [];
            if (directTotal > 0) parts.push((directDone / directTotal) * 100);
            for (const c of measured) parts.push(c.percent as number);
            percent = parts.length
                ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length)
                : null;
            const bits: string[] = [];
            if (directTotal > 0)
                bits.push(
                    `${directDone} of ${directTotal} direct tasks and milestones done`
                );
            if (measured.length > 0)
                bits.push(
                    `${measured.length} sub-goal${measured.length === 1 ? '' : 's'} measured`
                );
            basis = bits.length
                ? bits.join(' · ')
                : 'No tasks or sub-goals yet';
        }

        visiting.delete(g.id);
        const p = {
            percent,
            directDone,
            directTotal,
            childrenMeasured: measured.length,
            basis,
        };
        result.set(g.id, p);
        return p;
    };

    goals.forEach(calc);
    return result;
}

export function recentActivity(ids: Set<Id>, tasks: TaskLite[], days = 7) {
    const out: { date: string; count: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const date = ymd(d);
        const count = tasks.filter(
            (t) =>
                t.goal_id != null &&
                ids.has(t.goal_id) &&
                t.status === 'completed' &&
                !!t.completed_at &&
                ymd(new Date(t.completed_at)) === date
        ).length;
        out.push({ date, count });
    }
    return out;
}
