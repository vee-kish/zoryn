import { useState, useEffect, useCallback } from "react";
import { db, localDateString } from "@/db/database";
import { habitConsistency, shoppingTotals } from "@/lib/calculations";
import type { HabitDefinition as DbHabitDefinition, ShoppingItem as DbShoppingItem } from "@/db/database";

type Goal = { id: number; title: string; status: string; priority: string; progress_method: string; manual_progress?: number | null; goal_id?: number };
type Task = { id: number; title: string; status: string; scheduled_date?: string | null; goal_id?: number | null; created_at: string };
type Accomplishment = { id: number; description: string; date: string; goal_id?: number | null; task_id?: number | null };
type HabitDefinition = DbHabitDefinition;
type HabitLog = { id: number; habit_definition_id: number; date: string; result: string; value: number };
type ShoppingItem = DbShoppingItem;

export function ReviewPage() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [accomplishments, setAccomplishments] = useState<Accomplishment[]>([]);
  const [habits, setHabits] = useState<HabitDefinition[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<"7d" | "30d">("7d");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [gs, ts, as, hs, ls, its] = await Promise.all([
        db.goals.toArray(),
        db.tasks.toArray(),
        db.accomplishments.toArray(),
        db.habit_definitions.toArray(),
        db.habit_logs.toArray(),
        db.shopping_items.toArray(),
      ]);
      setGoals(gs as Goal[]);
      setTasks(ts as Task[]);
      setAccomplishments(as as Accomplishment[]);
      setHabits(hs as HabitDefinition[]);
      setLogs(ls as HabitLog[]);
      setItems(its as ShoppingItem[]);
    } catch (e) {
      setError("Failed to load review data.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const daysBack = range === "7d" ? 7 : 30;
  const rangeDates: string[] = [];
  for (let i = daysBack - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    rangeDates.push(localDateString(d));
  }

  /* goal progress */
  const goalProgress = (g: Goal) => {
    const linked = tasks.filter((t) => t.goal_id === g.id);
    const actionable = linked.filter((t) => t.status !== "cancelled");
    const completed = actionable.filter((t) => t.status === "completed").length;
    if (g.progress_method === "manual") {
      return { value: g.manual_progress ?? null, basis: "Manual progress set by you" };
    }
    return {
      value: actionable.length === 0 ? null : Math.round((completed / actionable.length) * 100),
      basis: `${completed} of ${actionable.length} linked tasks completed`,
    };
  };

  /* task completion for range */
  const plannedInRange = tasks.filter((t) => t.scheduled_date && rangeDates.includes(t.scheduled_date) && t.status !== "cancelled");
  const completedInRange = plannedInRange.filter((t) => t.status === "completed").length;

  /* accomplishments in range */
  const accInRange = accomplishments.filter((a) => rangeDates.includes(a.date));

  /* habit consistency for range */
  const habitSummaries = habits.map((h) => {
    if (h.state !== "active") return { name: h.name, due: 0, completed: 0, consistency: 0, status: h.state };
    const c = habitConsistency(h, logs.map((l) => ({ date: l.date, result: l.result })), rangeDates);
    return { name: h.name, due: c.due, completed: c.completed, consistency: c.consistency, status: h.state };
  });

  /* shopping totals */
  const totals = shoppingTotals(items);

  if (loading) {
    return <div className="p-6"><p className="text-text-muted">Loading review&hellip;</p></div>;
  }

  return (
    <div className="p-4 sm:p-6 pb-24">
      <h1 className="font-serif text-text mb-6">Review</h1>
      {error && <div className="mb-4 p-3 rounded-lg border border-error/20 bg-error/10 text-error text-sm">{error}</div>}

      <div className="flex items-center gap-2 mb-6">
        <label className="text-xs font-medium text-text-muted">Range</label>
        <button
          onClick={() => setRange("7d")}
          className={`px-2 py-1 text-xs rounded-md border ${range === "7d" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:bg-secondary"}`}
        >
          7 days
        </button>
        <button
          onClick={() => setRange("30d")}
          className={`px-2 py-1 text-xs rounded-md border ${range === "30d" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:bg-secondary"}`}
        >
          30 days
        </button>
      </div>

      {/* Goals */}
      <section className="mb-6">
        <h2 className="font-serif text-lg text-text mb-3">Goal progress</h2>
        {goals.length === 0 ? (
          <p className="text-text-muted">No goals yet.</p>
        ) : (
          <ul className="space-y-1">
            {goals.map((g) => {
              const p = goalProgress(g);
              return (
                <li key={g.id} className="p-3 rounded-lg border border-border bg-surface">
                  <p className="text-text truncate">{g.title}</p>
                  <p className="text-[11px] text-text-muted">{g.status} &middot; {g.priority} priority</p>
                  <p className="text-xs text-text-muted">
                    {p.value === null ? "No measurement" : p.value + "%"} &mdash; {p.basis}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-[10px] text-text-muted mt-2">Habit check-ins never auto-equate to goal completion. Progress is task-based unless set manually.</p>
      </section>

      {/* Planned tasks vs accomplishments */}
      <section className="mb-6">
        <h2 className="font-serif text-lg text-text mb-3">Planned work vs additional accomplishments</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div className="p-3 rounded-lg border border-border bg-surface">
            <p className="text-xs text-text-muted">Planned tasks ({range})</p>
            <p className="text-lg font-medium text-text">{plannedInRange.length}</p>
            <p className="text-xs text-text-muted">{completedInRange} completed</p>
          </div>
          <div className="p-3 rounded-lg border border-accent/40 bg-accent/10">
            <p className="text-xs text-text-muted">Additional accomplishments ({range})</p>
            <p className="text-lg font-medium text-text">{accInRange.length}</p>
          </div>
        </div>
        <p className="text-[11px] text-text-muted">
          Accomplishments are shown separately from planned work &mdash; they are not counted toward planned completion.
        </p>
        {accInRange.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {accInRange.map((a) => (
              <li key={a.id} className="p-2 rounded-lg border border-accent/40 bg-accent/10">{a.description}</li>
            ))}
          </ul>
        )}
      </section>

      {/* Habits */}
      <section className="mb-6">
        <h2 className="font-serif text-lg text-text mb-3">Habit consistency</h2>
        {habits.length === 0 ? (
          <p className="text-text-muted">No habits yet.</p>
        ) : (
          <ul className="space-y-1">
            {habitSummaries.map((h) => (
              <li key={h.name} className="p-3 rounded-lg border border-border bg-surface">
                <p className="text-text truncate">{h.name}</p>
                <p className="text-xs text-text-muted">{h.due} due &middot; {h.completed} successful &middot; {h.consistency}% consistency</p>
              </li>
            ))}
          </ul>
        )}
        <p className="text-[10px] text-text-muted mt-2">Future days are not counted as missed. Unrecorded days are distinct from success or failure.</p>
      </section>

      {/* Shopping */}
      <section className="mb-6">
        <h2 className="font-serif text-lg text-text mb-3">Shopping estimates</h2>
        {Object.keys(totals.byCurrency).length === 0 ? (
          <p className="text-text-muted">No shopping items yet.</p>
        ) : (
          <div className="space-y-1">
            {Object.entries(totals.byCurrency).map(([currency, t]) => (
              <div key={currency} className="p-3 rounded-lg border border-border bg-surface">
                <p className="text-text font-medium">{currency}</p>
                <p className="text-xs text-text-muted">Estimated: {t.estimated} &middot; Unknown-price items: {t.unknownCount}</p>
              </div>
            ))}
            <p className="text-[10px] text-text-muted mt-2">Unknown prices are not counted as zero. Different currencies are not summed without manual conversion.</p>
          </div>
        )}
      </section>

      {/* Weekly reflection */}
      <section className="mb-6 p-4 rounded-lg border border-border bg-surface">
        <h2 className="font-serif text-lg text-text mb-3">Weekly reflection</h2>
        <p className="text-xs text-text-muted mb-2">What changed this week?</p>
        <textarea
          className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
          rows={3} placeholder="A few words about your week&hellip;"
        />
      </section>
    </div>
  );
}
