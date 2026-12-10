import { useState, useEffect, useCallback } from "react";
import { db, todayISO, localDateString, nowISO } from "@/db/database";
import { taskSchema, accomplishmentSchema } from "@/lib/schemas";
import { z } from "zod";

type Task = {
  id: number;
  title: string;
  notes?: string;
  category?: string;
  priority: "low" | "medium" | "high";
  status: "inbox" | "scheduled" | "completed" | "rescheduled" | "cancelled";
  goal_id?: number | null;
  milestone_id?: number | null;
  scheduled_date?: string | null;
  start_time?: string | null;
  duration_minutes?: number | null;
  deadline?: string | null;
  created_at: string;
  updated_at: string;
  completed_at?: string | null;
};

type Accomplishment = {
  id: number;
  description: string;
  date: string;
  duration_minutes?: number | null;
  category?: string | null;
  notes?: string | null;
  goal_id?: number | null;
  task_id?: number | null;
  created_at: string;
};

export function TodayPage() {
  const [today, setToday] = useState(todayISO);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [accomplishments, setAccomplishments] = useState<Accomplishment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /* ---------- creation state ---------- */
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskCategory, setNewTaskCategory] = useState("");
  const [newTaskPriority, setNewTaskPriority] = useState<"low" | "medium" | "high">("medium");
  const [openNewTask, setOpenNewTask] = useState(false);

  const [logDesc, setLogDesc] = useState("");
  const [openLog, setOpenLog] = useState(false);

  const now = new Date();
  const todayStr = localDateString(now);

  useEffect(() => {
    setToday(todayStr);
    loadToday();
  }, []);

  /* ---------- loaders ---------- */
  const loadToday = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const day = today;
      const allTasks = await db.tasks
        .where("scheduled_date")
        .equals(day)
        .toArray();
      const allAcc = await db.accomplishments
        .where("date")
        .equals(day)
        .toArray();
      setTasks(allTasks as Task[]);
      setAccomplishments(allAcc as Accomplishment[]);
    } catch (e) {
      setError("Failed to load today. Data may still be in IndexedDB.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [today]);

  /* ---------- actions ---------- */
  const createTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    try {
      const parsed = taskSchema.parse({
        title: newTaskTitle.trim(),
        category: newTaskCategory.trim() || undefined,
        priority: newTaskPriority,
        status: "scheduled" as const,
        scheduled_date: today,
        created_at: nowISO(),
        updated_at: nowISO(),
      });
      await db.tasks.add(parsed as any);
      setNewTaskTitle("");
      setNewTaskCategory("");
      setOpenNewTask(false);
      await loadToday();
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid task");
      } else {
        setError("Failed to create task.");
      }
    }
  };

  const completeTask = async (id: number) => {
    try {
      await db.tasks.update(id, {
        status: "completed",
        completed_at: nowISO(),
        updated_at: nowISO(),
      });
      await loadToday();
    } catch (e) {
      setError("Failed to complete task.");
    }
  };

  const rescheduleTask = async (id: number, newDate: string) => {
    try {
      await db.tasks.update(id, {
        scheduled_date: newDate,
        status: "scheduled",
        updated_at: nowISO(),
      });
      await loadToday();
    } catch (e) {
      setError("Failed to reschedule task.");
    }
  };

  const cancelTask = async (id: number) => {
    if (!window.confirm("Mark this task as no longer needed?")) return;
    try {
      await db.tasks.update(id, {
        status: "cancelled",
        updated_at: nowISO(),
      });
      await loadToday();
    } catch (e) {
      setError("Failed to cancel task.");
    }
  };

  const logAccomplishment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logDesc.trim()) return;
    try {
      const parsed = accomplishmentSchema.parse({
        description: logDesc.trim(),
        date: today,
        created_at: nowISO(),
        updated_at: nowISO(),
      });
      await db.accomplishments.add(parsed as any);
      setLogDesc("");
      setOpenLog(false);
      await loadToday();
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid accomplishment");
      } else {
        setError("Failed to log accomplishment.");
      }
    }
  };

  const planned = tasks.filter((t) => t.status !== "completed" && t.status !== "cancelled");
  const completed = tasks.filter((t) => t.status === "completed");

  if (loading) {
    return (
      <div className="p-6">
        <p className="text-text-muted">Loading today&rsquo;s journal&hellip;</p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 pb-24">
      <header className="mb-6">
        <h1 className="font-serif text-text">Today</h1>
        <p className="text-text-muted text-sm">
          {todayStr} &middot;
          {planned.length} planned &middot;
          {completed.length} completed &middot;
          {accomplishments.length} additional
        </p>
      </header>

      {error && (
        <div className="mb-4 p-3 rounded-lg border border-error/20 bg-error/10 text-error text-sm">
          {error}
        </div>
      )}

      {/* Quick capture / add task */}
      <div className="mb-6 flex items-center gap-2">
        <button
          onClick={() => setOpenNewTask(true)}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
        >
          + Add task
        </button>
        <button
          onClick={() => setOpenLog(true)}
          className="ml-2 inline-flex items-center gap-2 px-3 py-2 text-xs border border-text-muted text-text-muted rounded-lg hover:bg-secondary transition-colors"
        >
          Log something I did
        </button>
      </div>

      {/* New task form */}
      {openNewTask && (
        <div className="mb-6 p-4 rounded-lg border border-border bg-surface shadow-sm">
          <form onSubmit={createTask} className="space-y-3">
            <label className="block text-xs font-medium text-text-muted">Task title</label>
            <input
              className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="What do you want to do today?"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                value={newTaskCategory}
                onChange={(e) => setNewTaskCategory(e.target.value)}
              >
                <option value="">Category</option>
                <option>Work</option>
                <option>Personal</option>
                <option>Health</option>
                <option>Home</option>
              </select>
              <select
                className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value as any)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors"
            >
              Save task
            </button>
          </form>
        </div>
      )}

      {/* Planned tasks */}
      <section className="mb-6">
        <h2 className="font-serif text-lg text-text mb-3">Planned today</h2>
        {planned.length === 0 ? (
          <p className="text-text-muted">Nothing planned yet. Add a task above.</p>
        ) : (
          <ul className="space-y-2">
            {planned.map((t) => (
              <li key={t.id} className="p-3 rounded-lg border border-border bg-surface flex items-center justify-between gap-3 hover:border-primary/50 transition-colors">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <button
                    onClick={() => completeTask(t.id)}
                    className="w-5 h-5 rounded-full border border-primary flex-shrink-0 shrink-0"
                    aria-label={`Mark "${t.title}" complete`}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-text truncate font-medium">{t.title}</p>
                    {t.category && (
                      <span className="text-[10px] text-text-muted uppercase tracking-wider mt-0.5">
                        {t.category}
                      </span>
                    )}
                    {t.start_time && (
                      <span className="text-xs text-text-muted mt-1">
                        {t.start_time}{t.duration_minutes ? ` &middot; ${t.duration_minutes} min` : ""}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => completeTask(t.id)}
                    className="p-1.5 text-success hover:bg-success/10 rounded-md"
                    aria-label="Complete"
                  >
                    ✓
                  </button>
                  <button
                    onClick={() => cancelTask(t.id)}
                    className="p-1.5 text-error hover:bg-error/10 rounded-md"
                    aria-label="Cancel / no longer needed"
                  >
                    &times;
                  </button>
                  <button
                    onClick={() => {
                      const nd = window.prompt("Reschedule to (YYYY-MM-DD):", todayStr);
                      if (nd) rescheduleTask(t.id, nd);
                    }}
                    className="p-1.5 text-primary hover:bg-primary/10 rounded-md"
                    aria-label="Reschedule"
                  >
                    ↻
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Completed planned tasks */}
      {completed.length > 0 && (
        <section className="mb-6">
          <h2 className="font-serif text-lg text-text mb-3">Completed planned</h2>
          <ul className="space-y-1">
            {completed.map((t) => (
              <li key={t.id} className="p-3 rounded-lg border border-success/30 bg-success/5 flex items-center gap-3">
                <span className="text-success">&check;</span>
                <p className="text-text line-through text-text-muted truncate">{t.title}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Additional accomplishments */}
      <section className="mb-6">
        <h2 className="font-serif text-lg text-text mb-3">Also accomplished</h2>
        {accomplishments.length === 0 ? (
          <p className="text-text-muted">No unplanned accomplishments yet.</p>
        ) : (
          <ul className="space-y-2">
            {accomplishments.map((a) => (
              <li key={a.id} className="p-3 rounded-lg border border-accent/40 bg-accent/10 flex items-center justify-between">
                <p className="text-text truncate">{a.description}</p>
                {a.duration_minutes && (
                  <span className="text-xs text-text-muted">{a.duration_minutes} min</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Summary */}
      <div className="p-4 rounded-lg border border-border bg-surface mb-6">
        <p className="text-sm text-text">
          {completed.length} of {planned.length + completed.length} planned tasks completed &middot;
          {accomplishments.length} additional accomplishments.
        </p>
      </div>

      {/* Reflection */}
      <section>
        <h2 className="font-serif text-lg text-text mb-3">Reflection</h2>
        <p className="text-xs text-text-muted mb-2">What changed today?</p>
        <textarea
          className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
          rows={3}
          placeholder="A few words about your day&hellip;"
        />
      </section>

      {/* Log accomplishment form */}
      {openLog && (
        <div className="mt-6 p-4 rounded-lg border border-border bg-surface shadow-sm">
          <form onSubmit={logAccomplishment} className="space-y-3">
            <label className="block text-xs font-medium text-text-muted">What did you do?</label>
            <input
              className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
              value={logDesc}
              onChange={(e) => setLogDesc(e.target.value)}
              placeholder="I went for a walk / called a friend / finished the report"
            />
            <button
              type="submit"
              className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors"
            >
              Save
            </button>
          </form>
        </div>
      )}
    </div>
  );
}



