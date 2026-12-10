import { useState, useEffect, useCallback } from "react";
import { db, todayISO, localDateString } from "@/db/database";
import { taskSchema } from "@/lib/schemas";
import { z } from "zod";

type Task = {
  id: number;
  title: string;
  notes?: string | null;
  category?: string | null;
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

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function PlannerPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedDay, setSelectedDay] = useState(todayISO());
  const [view, setView] = useState<"week" | "day" | "inbox">("week");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [openEdit, setOpenEdit] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editPriority, setEditPriority] = useState<"low" | "medium" | "high">("medium");
  const [editScheduledDate, setEditScheduledDate] = useState("");
  const [editStartTime, setEditStartTime] = useState("");
  const [editDuration, setEditDuration] = useState("");
  const [editDeadline, setEditDeadline] = useState("");
  const [editGoalId, setEditGoalId] = useState<string>("");
  const [editMilestoneId, setEditMilestoneId] = useState<string>("");

  useEffect(() => {
    loadTasks();
  }, []);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const all = await db.tasks.toArray();
      setTasks(all as Task[]);
    } catch (e) {
      setError("Failed to load planner.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const weekDates = (): string[] => {
    const days: string[] = [];
    const base = new Date();
    base.setDate(base.getDate() - base.getDay());
    for (let i = 0; i < 7; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      days.push(localDateString(d));
    }
    return days;
  };

  const tasksForDay = (day: string) =>
    tasks.filter((t) => t.scheduled_date === day && t.status !== "cancelled" && t.status !== "completed");

  const inboxTasks = () =>
    tasks.filter(
      (t) => (!t.scheduled_date || t.status === "inbox") && t.status !== "cancelled" && t.status !== "completed",
    );

  const scheduleTask = async (id: number, date: string) => {
    try {
      await db.tasks.update(id, { scheduled_date: date, status: "scheduled", updated_at: new Date().toISOString() });
      setOpenEdit(false);
      await loadTasks();
    } catch (e) {
      setError("Failed to schedule task.");
    }
  };

  const returnToInbox = async (id: number) => {
    try {
      await db.tasks.update(id, { scheduled_date: null, status: "inbox", updated_at: new Date().toISOString() });
      await loadTasks();
    } catch (e) {
      setError("Failed to return task to inbox.");
    }
  };

  const cancelTask = async (id: number) => {
    if (!window.confirm("Mark this task as cancelled?")) return;
    try {
      await db.tasks.update(id, { status: "cancelled", updated_at: new Date().toISOString() });
      await loadTasks();
    } catch (e) {
      setError("Failed to cancel task.");
    }
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editId) return;
    try {
      const parsed = taskSchema.parse({
        id: editId,
        title: editTitle.trim(),
        category: editCategory.trim() || undefined,
        priority: editPriority,
        status: editScheduledDate ? "scheduled" : "inbox",
        scheduled_date: editScheduledDate || undefined,
        start_time: editStartTime || undefined,
        duration_minutes: editDuration ? Number(editDuration) : undefined,
        deadline: editDeadline || undefined,
        goal_id: editGoalId ? Number(editGoalId) : undefined,
        milestone_id: editMilestoneId ? Number(editMilestoneId) : undefined,
        updated_at: new Date().toISOString(),
      });
      await db.tasks.update(editId, parsed as any);
      setOpenEdit(false);
      await loadTasks();
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid task");
      } else {
        setError("Failed to save task.");
      }
    }
  };

  const openTaskEditor = (t: Task) => {
    setEditId(t.id);
    setEditTitle(t.title);
    setEditCategory(t.category ?? "");
    setEditPriority(t.priority);
    setEditScheduledDate(t.scheduled_date ?? "");
    setEditStartTime(t.start_time ?? "");
    setEditDuration(t.duration_minutes?.toString() ?? "");
    setEditDeadline(t.deadline ?? "");
    setEditGoalId(String(t.goal_id ?? ""));
    setEditMilestoneId(String(t.milestone_id ?? ""));
    setOpenEdit(true);
  };

  const week = weekDates();
  if (loading) {
    return (
      <div className="p-6">
        <p className="text-text-muted">Loading planner&hellip;</p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 pb-24">
      <header className="mb-6 flex items-center justify-between gap-2">
        <h1 className="font-serif text-text">Planner</h1>
        <div className="flex gap-1">
          <button
            onClick={() => setView("week")}
            className={`px-3 py-1 text-xs rounded-md border transition-colors ${
              view === "week" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:bg-secondary"
            }`}
          >
            Week
          </button>
          <button
            onClick={() => setView("day")}
            className={`px-3 py-1 text-xs rounded-md border transition-colors ${
              view === "day" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:bg-secondary"
            }`}
          >
            Day
          </button>
          <button
            onClick={() => setView("inbox")}
            className={`px-3 py-1 text-xs rounded-md border transition-colors ${
              view === "inbox" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:bg-secondary"
            }`}
          >
            Inbox
          </button>
        </div>
      </header>

      {error && (
        <div className="mb-4 p-3 rounded-lg border border-error/20 bg-error/10 text-error text-sm">{error}</div>
      )}

      {view === "inbox" && (
        <section>
          <h2 className="font-serif text-lg text-text mb-3">Unscheduled / Inbox</h2>
          {inboxTasks().length === 0 ? (
            <p className="text-text-muted">No unscheduled tasks.</p>
          ) : (
            <ul className="space-y-2">
              {inboxTasks().map((t) => (
                <li key={t.id} className="p-3 rounded-lg border border-border bg-surface flex items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-text truncate font-medium">{t.title}</p>
                    {t.category && <span className="text-[10px] text-text-muted uppercase tracking-wider">{t.category}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => scheduleTask(t.id, selectedDay)}
                      className="p-1.5 text-primary hover:bg-primary/10 rounded-md"
                      aria-label={`Schedule "${t.title}" for ${selectedDay}`}
                    >
                      ↻
                    </button>
                    <button onClick={() => openTaskEditor(t)} className="p-1.5 text-text hover:bg-secondary rounded-md">
                      ✎
                    </button>
                    <button onClick={() => cancelTask(t.id)} className="p-1.5 text-error hover:bg-error/10 rounded-md">
                      &times;
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {view === "day" && (
        <section>
          <h2 className="font-serif text-lg text-text mb-3">{selectedDay}</h2>
          {tasksForDay(selectedDay).length === 0 ? (
            <p className="text-text-muted">Nothing scheduled for this day.</p>
          ) : (
            <ul className="space-y-2">
              {tasksForDay(selectedDay).map((t) => (
                <li key={t.id} className="p-3 rounded-lg border border-border bg-surface flex items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-text truncate font-medium">{t.title}</p>
                    {t.start_time && (
                      <p className="text-[10px] text-text-muted">
                        {t.start_time}{t.duration_minutes ? ` &middot; ${t.duration_minutes} min` : ""}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => returnToInbox(t.id)} className="p-1.5 text-text-muted hover:bg-secondary rounded-md">
                      ↩
                    </button>
                    <button onClick={() => openTaskEditor(t)} className="p-1.5 text-text hover:bg-secondary rounded-md">
                      ✎
                    </button>
                    <button onClick={() => cancelTask(t.id)} className="p-1.5 text-error hover:bg-error/10 rounded-md">
                      &times;
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {view === "week" && (
        <section>
          <h2 className="font-serif text-lg text-text mb-3">This week</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-3">
            {week.map((day) => (
              <div key={day} className="border border-border rounded-lg p-3 bg-surface min-h-[200px] flex flex-col">
                <div className="flex items-center justify-between gap-1 mb-2">
                  <button
                    onClick={() => {
                      setSelectedDay(day);
                      setView("day");
                    }}
                    className="flex-1 text-left text-[10px] font-medium text-text-muted"
                  >
                    {DAYS[new Date(day + "T00:00:00").getDay()]}
                  </button>
                  <span className="text-[9px] text-text-muted">{day.slice(5)}</span>
                </div>
                <ul className="space-y-1 flex-1 min-h-0 overflow-y-auto no-scrollbar pr-1">
                  {tasksForDay(day).map((t) => (
                    <li key={t.id} className="p-1.5 rounded-md border border-primary/30 bg-primary/5 text-[10px] leading-snug">
                      <p className="text-text font-medium truncate">{t.title}</p>
                      {t.start_time && <span className="text-[9px] text-text-muted block">{t.start_time}</span>}
                      <button
                        onClick={() => openTaskEditor(t)}
                        className="mt-1 p-1 text-primary hover:bg-primary/10 rounded text-[9px]"
                        aria-label="Edit"
                      >
                        ✎
                      </button>
                    </li>
                  ))}
                  {tasksForDay(day).length === 0 && (
                    <p className="text-[9px] text-text-muted italic">—</p>
                  )}
                </ul>
                <button
                  disabled
                  className="mt-2 w-full px-2 py-1 text-[9px] text-text-muted border border-dashed border-border rounded hover:bg-secondary"
                >
                  Add task
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {openEdit && (
        <div className="mt-6 p-4 rounded-lg border border-border bg-surface shadow-sm">
          <form onSubmit={saveEdit} className="space-y-3">
            <label className="block text-xs font-medium text-text-muted">Title</label>
            <input
              className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-text-muted">Category</label>
              <input
                className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
              />
              <label className="block text-xs font-medium text-text-muted">Priority</label>
              <select
                className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                value={editPriority}
                onChange={(e) => setEditPriority(e.target.value as "low" | "medium" | "high")}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block text-xs font-medium text-text-muted">Scheduled date</label>
              <input
                className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                type="date"
                value={editScheduledDate}
                onChange={(e) => setEditScheduledDate(e.target.value)}
              />
              <label className="block text-xs font-medium text-text-muted">Start time</label>
              <input
                className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                type="time"
                value={editStartTime}
                onChange={(e) => setEditStartTime(e.target.value)}
              />
              <label className="block text-xs font-medium text-text-muted">Duration (min)</label>
              <input
                className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                type="number"
                value={editDuration}
                onChange={(e) => setEditDuration(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-text-muted">Deadline</label>
              <input
                className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                type="date"
                value={editDeadline}
                onChange={(e) => setEditDeadline(e.target.value)}
              />
              <label className="block text-xs font-medium text-text-muted">Goal ID</label>
              <input
                className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                type="number"
                value={editGoalId}
                onChange={(e) => setEditGoalId(e.target.value)}
              />
            </div>
            <div className="flex items-end gap-2">
              <button type="button" onClick={() => setOpenEdit(false)} className="px-3 py-2 text-xs border border-border rounded-md text-text hover:bg-secondary">
                Cancel
              </button>
              <button type="submit" className="px-3 py-2 text-xs bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
