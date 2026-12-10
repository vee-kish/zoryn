import { useState, useEffect, useCallback } from "react";
import { db, nowISO } from "@/db/database";
import { goalSchema, milestoneSchema } from "@/lib/schemas";
import { z } from "zod";

type Goal = {
  id: number;
  title: string;
  description?: string | null;
  life_area_id?: number | null;
  status: "not_started" | "active" | "paused" | "completed" | "archived";
  priority: "low" | "medium" | "high";
  start_date?: string | null;
  deadline?: string | null;
  progress_method: "task_based" | "manual";
  manual_progress?: number | null;
  created_at: string;
  updated_at: string;
};

type LifeArea = {
  id: number;
  name: string;
  color?: string;
  archived: boolean;
  created_at: string;
  updated_at: string;
};

type Milestone = {
  id: number;
  goal_id: number;
  title: string;
  description?: string | null;
  status: "not_started" | "active" | "completed" | "archived";
  due_date?: string | null;
  created_at: string;
  updated_at: string;
};

const STATUS_LABEL: Record<string, string> = {
  not_started: "Not started",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
  archived: "Archived",
};

const goalStatusClass = (goal: Goal) => {
  switch (goal.status) {
    case "completed":
      return "text-success";
    case "paused":
      return "text-warning";
    case "archived":
      return "text-text-muted";
    default:
      return "text-text";
  }
};

const milestoneStatusClass = (status: Milestone["status"]) => {
  switch (status) {
    case "completed":
      return "border-success bg-success/10 text-success";
    case "active":
      return "border-primary bg-primary/10 text-primary";
    case "archived":
      return "border-border bg-surface text-text-muted";
    default:
      return "border-border bg-surface text-text-muted";
  }
};

export function GoalsPage() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [lifeAreas, setLifeAreas] = useState<LifeArea[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openCreate, setOpenCreate] = useState(false);
  const [activeGoalId, setActiveGoalId] = useState<number | null>(null);
  const [openDetail, setOpenDetail] = useState(false);
  const [openMsCreate, setOpenMsCreate] = useState(false);

  const [createTitle, setCreateTitle] = useState("");
  const [createDescription, setCreateDescription] = useState("");
  const [createLifeArea, setCreateLifeArea] = useState("");
  const [createPriority, setCreatePriority] = useState<"low" | "medium" | "high">("medium");
  const [createStatus, setCreateStatus] = useState<Goal["status"]>("not_started");
  const [createMethod, setCreateMethod] = useState<Goal["progress_method"]>("task_based");
  const [createStart, setCreateStart] = useState("");
  const [createDeadline, setCreateDeadline] = useState("");

  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editLifeArea, setEditLifeArea] = useState("");
  const [editPriority, setEditPriority] = useState<"low" | "medium" | "high">("medium");
  const [editStatus, setEditStatus] = useState<Goal["status"]>("active");
  const [editStart, setEditStart] = useState("");
  const [editDeadline, setEditDeadline] = useState("");

  const [msTitle, setMsTitle] = useState("");
  const [msDue, setMsDue] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allGoals, allLifeAreas, allMilestones] = await Promise.all([
        db.goals.orderBy("updated_at").reverse().toArray(),
        db.life_areas.filter((area) => !area.archived).toArray(),
        db.milestones.orderBy("updated_at").reverse().toArray(),
      ]);

      setGoals(allGoals as Goal[]);
      setLifeAreas(allLifeAreas as LifeArea[]);
      setMilestones(allMilestones as Milestone[]);
    } catch (e) {
      setError("Failed to load goals. Data may still be in IndexedDB.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedGoal = goals.find((goal) => goal.id === activeGoalId) ?? null;
  const selectedMilestones = selectedGoal
    ? milestones.filter((m) => m.goal_id === selectedGoal.id)
    : [];

  const resetCreateForm = () => {
    setCreateTitle("");
    setCreateDescription("");
    setCreateLifeArea("");
    setCreatePriority("medium");
    setCreateStatus("not_started");
    setCreateMethod("task_based");
    setCreateStart("");
    setCreateDeadline("");
  };

  const createGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createTitle.trim()) {
      setError("A goal title is required.");
      return;
    }

    try {
      const parsed = goalSchema.parse({
        title: createTitle.trim(),
        description: createDescription.trim() || undefined,
        life_area_id: createLifeArea ? Number(createLifeArea) : undefined,
        status: createStatus,
        priority: createPriority,
        start_date: createStart || undefined,
        deadline: createDeadline || undefined,
        progress_method: createMethod,
        manual_progress: undefined,
        created_at: nowISO(),
        updated_at: nowISO(),
      });

      await db.goals.add(parsed as any);
      resetCreateForm();
      setOpenCreate(false);
      await loadData();
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid goal");
      } else {
        setError("Failed to create goal.");
      }
    }
  };

  const deleteGoal = async (id: number) => {
    if (!window.confirm("Delete this goal and all of its milestones?")) {
      return;
    }

    try {
      const entries = await db.milestones.where("goal_id").equals(id).toArray();
      for (const item of entries) {
        if (typeof item.id === "number") {
          await db.milestones.delete(item.id);
        }
      }
      await db.goals.delete(id);
      if (activeGoalId === id) {
        setActiveGoalId(null);
        setOpenDetail(false);
      }
      await loadData();
    } catch (e) {
      setError("Failed to delete goal.");
      console.error(e);
    }
  };

  const openGoalForEdit = (goal: Goal) => {
    setActiveGoalId(goal.id);
    setEditTitle(goal.title);
    setEditDescription(goal.description ?? "");
    setEditLifeArea(goal.life_area_id ? String(goal.life_area_id) : "");
    setEditPriority(goal.priority);
    setEditStatus(goal.status);
    setEditStart(goal.start_date ? String(goal.start_date) : "");
    setEditDeadline(goal.deadline ? String(goal.deadline) : "");
    setOpenDetail(true);
    setOpenMsCreate(false);
  };

  const updateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGoal) return;

    try {
      const parsed = goalSchema.parse({
        title: editTitle.trim(),
        description: editDescription.trim() || undefined,
        life_area_id: editLifeArea ? Number(editLifeArea) : undefined,
        status: editStatus,
        priority: editPriority,
        start_date: editStart || undefined,
        deadline: editDeadline || undefined,
        progress_method: selectedGoal.progress_method,
        manual_progress: selectedGoal.manual_progress ?? undefined,
        updated_at: nowISO(),
      });

      await db.goals.update(selectedGoal.id, parsed as any);
      setOpenDetail(false);
      await loadData();
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid goal");
      } else {
        setError("Failed to update goal.");
      }
    }
  };

  const createMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGoalId || !msTitle.trim()) {
      return;
    }

    try {
      const parsed = milestoneSchema.parse({
        goal_id: activeGoalId,
        title: msTitle.trim(),
        description: undefined,
        status: "not_started" as const,
        due_date: msDue || undefined,
        created_at: nowISO(),
        updated_at: nowISO(),
      });

      await db.milestones.add(parsed as any);
      setMsTitle("");
      setMsDue("");
      setOpenMsCreate(false);
      await loadData();
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid milestone");
      } else {
        setError("Failed to create milestone.");
      }
    }
  };

  const toggleMilestone = async (id: number, nextStatus: Milestone["status"]) => {
    try {
      await db.milestones.update(id, {
        status: nextStatus,
        updated_at: nowISO(),
      });
      await loadData();
    } catch (e) {
      setError("Failed to update milestone.");
      console.error(e);
    }
  };

  const deleteMilestone = async (id: number) => {
    if (!window.confirm("Delete this milestone?")) {
      return;
    }

    try {
      await db.milestones.delete(id);
      await loadData();
    } catch (e) {
      setError("Failed to delete milestone.");
      console.error(e);
    }
  };

  const completedMilestoneCount = selectedGoal
    ? selectedMilestones.filter((m) => m.status === "completed").length
    : 0;

  if (loading) {
    return (
      <div className="p-6">
        <p className="text-text-muted">Loading goals&hellip;</p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 pb-24 space-y-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-text">Goals</h1>
          <p className="text-sm text-text-muted">
            {goals.length} goal{goals.length === 1 ? "" : "s"}
            {goals.length > 0 ? ` · ${goals.filter((g) => g.status === "completed").length} completed` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenCreate((curr) => !curr)}
          className="px-3 py-2 text-sm rounded-md bg-primary text-surface"
        >
          {openCreate ? "Close" : "Add goal"}
        </button>
      </header>

      {error && (
        <div className="rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">
          {error}
        </div>
      )}

      {openCreate && (
        <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
          <form onSubmit={createGoal} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">Goal title</label>
              <input
                className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                value={createTitle}
                onChange={(e) => setCreateTitle(e.target.value)}
                placeholder="e.g. Run a 5k"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">Description</label>
              <input
                className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                placeholder="Why this matters"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-muted mb-1">Life area</label>
                <select
                  className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                  value={createLifeArea}
                  onChange={(e) => setCreateLifeArea(e.target.value)}
                >
                  <option value="">Optional</option>
                  {lifeAreas.map((area) => (
                    <option key={area.id} value={area.id}>
                      {area.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-text-muted mb-1">Priority</label>
                <select
                  className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                  value={createPriority}
                  onChange={(e) => setCreatePriority(e.target.value as "low" | "medium" | "high")}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-muted mb-1">Start date</label>
                <input
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  type="date"
                  value={createStart}
                  onChange={(e) => setCreateStart(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-text-muted mb-1">Deadline</label>
                <input
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  type="date"
                  value={createDeadline}
                  onChange={(e) => setCreateDeadline(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-muted mb-1">Status</label>
                <select
                  className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                  value={createStatus}
                  onChange={(e) => setCreateStatus(e.target.value as Goal["status"])}
                >
                  <option value="not_started">Not started</option>
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-text-muted mb-1">Progress method</label>
                <select
                  className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                  value={createMethod}
                  onChange={(e) => setCreateMethod(e.target.value as Goal["progress_method"])}
                >
                  <option value="task_based">From milestones</option>
                  <option value="manual">Manual</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full px-3 py-2 rounded-lg bg-primary text-surface font-medium hover:bg-primary-hover transition-colors"
            >
              Create goal
            </button>
          </form>
        </div>
      )}

      <section className="space-y-3">
        {goals.length === 0 ? (
          <p className="text-text-muted">No goals yet. Create your first one above.</p>
        ) : (
          goals.map((goal) => (
            <div
              key={goal.id}
              className={`rounded-lg border p-3 ${activeGoalId === goal.id ? "border-primary bg-primary/5" : "border-border bg-surface"}`}
            >
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setActiveGoalId(goal.id)}
                  className="text-left flex-1 min-w-0"
                >
                  <p className="font-medium text-text truncate">{goal.title}</p>
                  {goal.description && (
                    <p className="text-xs text-text-muted truncate">{goal.description}</p>
                  )}
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-xs ${goalStatusClass(goal)}`}>{STATUS_LABEL[goal.status]}</span>
                  <button
                    type="button"
                    onClick={() => openGoalForEdit(goal)}
                    className="p-1.5 text-xs rounded-md border border-border hover:bg-secondary"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteGoal(goal.id)}
                    className="p-1.5 text-xs rounded-md border border-error/30 text-error hover:bg-error/10"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </section>

      {selectedGoal && (
        <section className="rounded-lg border border-border bg-surface p-4 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg text-text">{selectedGoal.title}</h2>
              {selectedGoal.description && <p className="text-sm text-text-muted">{selectedGoal.description}</p>}
            </div>
            <button
              type="button"
              onClick={() => setOpenDetail((curr) => !curr)}
              className="px-3 py-2 text-sm rounded-md border border-border hover:bg-secondary"
            >
              {openDetail ? "Close" : "Edit goal"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2 text-xs text-text-muted">
            {selectedGoal.priority && <span className="rounded-full border border-border px-2 py-1">{selectedGoal.priority} priority</span>}
            {selectedGoal.start_date && <span className="rounded-full border border-border px-2 py-1">Start: {selectedGoal.start_date}</span>}
            {selectedGoal.deadline && <span className="rounded-full border border-border px-2 py-1">Deadline: {selectedGoal.deadline}</span>}
            <span className="rounded-full border border-border px-2 py-1">{selectedGoal.progress_method === "task_based" ? "Milestone based" : "Manual"}</span>
          </div>

          {openDetail && (
            <form onSubmit={updateGoal} className="space-y-3 rounded-lg border border-border p-3">
              <div>
                <label className="block text-xs font-medium text-text-muted mb-1">Goal title</label>
                <input
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-text-muted mb-1">Description</label>
                <input
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Life area</label>
                  <select
                    className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                    value={editLifeArea}
                    onChange={(e) => setEditLifeArea(e.target.value)}
                  >
                    <option value="">Optional</option>
                    {lifeAreas.map((area) => (
                      <option key={area.id} value={area.id}>{area.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Priority</label>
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Status</label>
                  <select
                    className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as Goal["status"])}
                  >
                    <option value="not_started">Not started</option>
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Progress</label>
                  <div className="px-3 py-2 border border-border rounded-lg bg-surface text-text text-sm">
                    {selectedGoal.progress_method === "task_based"
                      ? `${completedMilestoneCount} of ${selectedMilestones.length} milestones completed`
                      : `${selectedGoal.manual_progress ?? 0}% manual`}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Start date</label>
                  <input
                    className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    type="date"
                    value={editStart}
                    onChange={(e) => setEditStart(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Deadline</label>
                  <input
                    className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    type="date"
                    value={editDeadline}
                    onChange={(e) => setEditDeadline(e.target.value)}
                  />
                </div>
              </div>

              <button type="submit" className="w-full px-3 py-2 rounded-lg bg-primary text-surface font-medium">
                Save changes
              </button>
            </form>
          )}

          <div className="rounded-lg border border-border p-3">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h3 className="font-serif text-sm text-text">Milestones</h3>
              <button
                type="button"
                onClick={() => setOpenMsCreate((curr) => !curr)}
                className="px-2 py-1 text-xs rounded-md border border-border hover:bg-secondary"
              >
                {openMsCreate ? "Close" : "Add milestone"}
              </button>
            </div>

            {openMsCreate && (
              <form onSubmit={createMilestone} className="mb-3 space-y-2">
                <input
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  value={msTitle}
                  onChange={(e) => setMsTitle(e.target.value)}
                  placeholder="Milestone title"
                  required
                />
                <input
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  type="date"
                  value={msDue}
                  onChange={(e) => setMsDue(e.target.value)}
                />
                <button type="submit" className="w-full px-3 py-2 rounded-lg bg-primary text-surface font-medium">
                  Save milestone
                </button>
              </form>
            )}

            {selectedMilestones.length === 0 ? (
              <p className="text-sm text-text-muted">No milestones yet.</p>
            ) : (
              <ul className="space-y-2">
                {selectedMilestones.map((milestone) => (
                  <li key={milestone.id} className="rounded-md border border-border bg-surface p-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm text-text">{milestone.title}</p>
                        {milestone.due_date && <p className="text-[10px] text-text-muted">Due: {milestone.due_date}</p>}
                      </div>

                      <div className="flex items-center gap-1">
                        <span className={`px-2 py-1 text-[10px] rounded-md border ${milestoneStatusClass(milestone.status)}`}>
                          {STATUS_LABEL[milestone.status]}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleMilestone(milestone.id, "completed")}
                          className="p-1 text-success hover:bg-success/10 rounded-md"
                          aria-label="Complete milestone"
                        >
                          ✓
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMilestone(milestone.id)}
                          className="p-1 text-error hover:bg-error/10 rounded-md"
                          aria-label="Delete milestone"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
