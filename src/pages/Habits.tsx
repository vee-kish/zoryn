import { useState, useEffect, useCallback } from "react";
import { db, todayISO, localDateString } from "@/db/database";
import {
  habitDefinitionSchema,
  habitLogSchema,
} from "@/lib/schemas";
import { isHabitDueOn, evaluateHabitDay, habitConsistency } from "@/lib/calculations";
import { z } from "zod";

type HabitDefinition = {
  id: number;
  name: string;
  direction: "build" | "reduce";
  life_area_id?: number | null;
  goal_id?: number | null;
  schedule_type: "daily" | "weekdays" | "times_per_week";
  weekdays?: number[] | null;
  times_per_week?: number | null;
  target: number;
  tracking_method: "yes_no" | "count" | "duration" | "max_limit" | "occurrence";
  start_date?: string | null;
  end_date?: string | null;
  state: "active" | "paused" | "archived";
  created_at: string;
  updated_at: string;
};

type HabitLog = {
  id: number;
  habit_definition_id: number;
  date: string;
  value: number;
  result: "successful" | "unsuccessful" | "unrecorded" | "skipped" | "not_scheduled" | "paused";
  notes?: string | null;
  created_at: string;
  updated_at: string;
};

const METHOD_LABEL: Record<string, string> = {
  yes_no: "Yes / No",
  count: "Count",
  duration: "Duration (min)",
  max_limit: "Maximum limit",
  occurrence: "Occurrence (reduction)",
};

const DIRECTION_LABEL: Record<string, string> = { build: "Build", reduce: "Reduce / break" };
const SCHEDULE_LABEL: Record<string, string> = {
  daily: "Daily",
  weekdays: "Selected weekdays",
  times_per_week: "X times per week",
};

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
}: {
  habit: HabitDefinition;
  allLogs: HabitLog[];
  onStateChange: (id: number, state: HabitDefinition["state"]) => void;
  onDelete: (id: number) => void;
}) {
  const [openLog, setOpenLog] = useState(false);
  const [ciValue, setCiValue] = useState("");
  const [ciResult, setCiResult] = useState<HabitLog["result"]>("successful");
  const todayStr = todayISO();
  const [ciDate, setCiDate] = useState(todayStr);
  const [ciNotes, setCiNotes] = useState("");

  const logFor = (date: string) =>
    allLogs.find((l) => l.habit_definition_id === habit.id && l.date === date);

  const dueToday = isHabitDueOn(habit, todayStr);
  const todayLog = logFor(todayStr);
  const days = recentDays();

  const summary = (() => {
    const dueDates = days.filter((d) => isHabitDueOn(habit, d));
    const evals = dueDates.map((d) => {
      const log = logFor(d);
      return evaluateHabitDay(habit, d, log ? { value: log.value, result: log.result } : null);
    });
    const consistency = habitConsistency(
      habit,
      allLogs.map((l) => ({ date: l.date, result: l.result })),
      days,
    );
    return {
      due: dueDates.length,
      recorded: evals.filter((e) => e.recorded).length,
      successful: evals.filter((e) => e.successful === true).length,
      consistency,
    };
  })();

  const submitLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ciValue.trim()) return;
    try {
      const parsed = habitLogSchema.parse({
        habit_definition_id: habit.id,
        date: ciDate,
        value: Number(ciValue),
        result: ciResult,
        notes: ciNotes.trim() || undefined,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      db.habit_logs.add(parsed as any).then(() => {
        setOpenLog(false);
        setCiValue(""); setCiNotes("");
      });
    } catch (e) {
      if (e instanceof z.ZodError) {
        // eslint-disable-next-line no-console
        console.error(e.issues[0]?.message);
      }
    }
  };

  const dayStatus = (d: string) => {
    const evalRes = evaluateHabitDay(habit, d, logFor(d) ? { value: logFor(d)!.value, result: logFor(d)!.result } : null);
    if (!evalRes.due) return "off";
    if (evalRes.successful === true) return "success";
    if (evalRes.successful === false) return "fail";
    if (evalRes.recorded) return "logged";
    return "due";
  };

  return (
    <div className="p-4 rounded-lg border border-border bg-surface">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h2 className="font-serif text-text">{habit.name}</h2>
            <span className={`px-2 py-0.5 rounded-md text-xs border ${
              habit.state === "active" ? "border-success text-success bg-success/10" :
              habit.state === "paused" ? "border-text-muted text-text-muted" :
              "border-text-muted text-text-muted"
            }`}>{habit.state === "active" ? "Active" : habit.state === "paused" ? "Paused" : "Archived"}</span>
          </div>
          <p className="text-[11px] text-text-muted">
            {DIRECTION_LABEL[habit.direction]} &middot; {SCHEDULE_LABEL[habit.schedule_type]} &middot; {METHOD_LABEL[habit.tracking_method]} &middot; target {habit.target}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onStateChange(habit.id, habit.state === "active" ? "paused" : "active")}
            className="p-1.5 rounded-md hover:bg-secondary text-text-muted"
            aria-label={habit.state === "active" ? "Pause habit" : "Activate habit"}
          >
            {habit.state === "active" ? "⏸" : "▶"}
          </button>
          <button
            onClick={() => onDelete(habit.id)}
            className="p-1.5 rounded-md hover:bg-error/10 text-error"
            aria-label="Delete habit"
          >
            &times;
          </button>
        </div>
      </div>

      {dueToday && !todayLog ? (
        <form onSubmit={submitLog} className="mb-3 p-3 rounded-lg border border-primary bg-primary/5 flex items-end gap-2">
          <p className="text-xs text-primary font-medium mb-0 flex-1">Due today ({todayStr})</p>
          <label className="text-xs font-medium text-text-muted">Value</label>
          <input
            className="w-16 px-2 py-1 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none text-xs"
            type="number" value={ciValue} onChange={(e) => setCiValue(e.target.value)}
          />
          <select
            className="px-2 py-1 border border-border rounded-lg bg-surface text-xs"
            value={ciResult}
            onChange={(e) => setCiResult(e.target.value as HabitLog["result"])}
          >
            {["successful", "unsuccessful", "skipped", "not_scheduled"].map((r) => (
              <option key={r} value={r}>{r.replace(/_/g, " ")}</option>
            ))}
          </select>
          <button type="submit" className="px-2 py-1 bg-primary text-surface rounded-lg text-xs font-medium hover:bg-primary-hover transition-colors">
            Log
          </button>
        </form>
      ) : dueToday && todayLog ? (
        <p className="mb-3 p-2 rounded-lg bg-success/10 text-success text-xs text-center">Logged today: {todayLog.result}</p>
      ) : null}

      {dueToday && (
        <div className="mb-2 flex items-center gap-4 text-xs text-text-muted">
          <span>Due: {summary.due} &middot; Recorded: {summary.recorded} &middot; Successful: {summary.successful}</span>
          <span>Consistency: {summary.consistency.consistency}% ({summary.consistency.completed} of {summary.consistency.due})</span>
        </div>
      )}

      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const status = dayStatus(d);
          const isToday = d === todayStr;
          let bg = "bg-transparent";
          let border = "border-transparent";
          if (status === "success") { bg = "bg-success/10"; border = "border-success/30"; }
          else if (status === "fail") { bg = "bg-error/10"; border = "border-error/30"; }
          else if (status === "logged") { bg = "bg-text-muted/10"; border = "border-text-muted/30"; }
          else if (status === "due") { bg = "bg-primary/10"; border = "border-primary/50"; }
          const ex = logFor(d);
          return (
            <button
              key={d}
              onClick={() => {
                setOpenLog(true);
                setCiDate(d);
                setCiValue(ex ? String(ex.value) : "");
                setCiResult(ex ? ex.result : "successful");
                setCiNotes(ex?.notes ?? "");
              }}
              className={`w-full aspect-square rounded-md text-[10px] border ${bg} ${border} ${isToday ? "ring-2 ring-primary" : ""} disabled:opacity-40`}
              disabled={status === "off"}
              title={`${d}: ${status === "off" ? "Not scheduled" : status === "due" ? "Due, not recorded" : status === "success" ? "Successful" : status === "fail" ? "Unsuccessful" : "Logged"}`}
            >
              {d.slice(5)}
            </button>
          );
        })}
      </div>

      {openLog && todayLog && dueToday ? null : null}
    </div>
  );
}

export function HabitsPage() {
  const [habits, setHabits] = useState<HabitDefinition[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /* creation state */
  const [openCreate, setOpenCreate] = useState(false);
  const [hName, setHName] = useState("");
  const [hDirection, setHDirection] = useState<"build" | "reduce">("build");
  const [hSchedule, setHSchedule] = useState<"daily" | "weekdays" | "times_per_week">("daily");
  const [hWeekdays, setHWeekdays] = useState<number[]>([]);
  const [hTimesPerWeek, setHTimesPerWeek] = useState("");
  const [hMethod, setHMethod] = useState<"yes_no" | "count" | "duration" | "max_limit" | "occurrence">("yes_no");
  const [hTarget, setHTarget] = useState("1");
  const [hStart, setHStart] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [hs, ls] = await Promise.all([
        db.habit_definitions.orderBy("updated_at").reverse().toArray(),
        db.habit_logs.orderBy("date").reverse().toArray(),
      ]);
      setHabits(hs as HabitDefinition[]);
      setLogs(ls as HabitLog[]);
    } catch (e) {
      setError("Failed to load habits.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const createHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hName.trim()) return;
    try {
      const parsed = habitDefinitionSchema.parse({
        name: hName.trim(),
        direction: hDirection,
        schedule_type: hSchedule,
        weekdays: hSchedule === "weekdays" && hWeekdays.length > 0 ? hWeekdays : null,
        times_per_week: hSchedule === "times_per_week" && hTimesPerWeek ? Number(hTimesPerWeek) : null,
        target: Number(hTarget) || 1,
        tracking_method: hMethod,
        start_date: hStart || undefined,
        state: "active",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await db.habit_definitions.add(parsed as any);
      setOpenCreate(false);
      setHName(""); setHWeekdays([]); setHTimesPerWeek(""); setHTarget("1"); setHStart("");
      await loadData();
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid habit");
      } else {
        setError("Failed to create habit.");
      }
    }
  };

  const updateHabitState = async (id: number, state: HabitDefinition["state"]) => {
    try {
      await db.habit_definitions.update(id, { state, updated_at: new Date().toISOString() });
      await loadData();
    } catch (e) {
      setError("Failed to update habit state.");
    }
  };

  const deleteHabit = async (id: number) => {
    if (!window.confirm("Delete this habit and its check-in history?")) return;
    try {
      await db.habit_definitions.delete(id);
      await loadData();
    } catch (e) {
      setError("Failed to delete habit.");
    }
  };

  if (loading) {
    return <div className="p-6"><p className="text-text-muted">Loading habits&hellip;</p></div>;
  }

  return (
    <div className="p-4 sm:p-6 pb-24">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="font-serif text-text">Habits</h1>
        <button
          onClick={() => setOpenCreate(true)}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
        >
          + Add habit
        </button>
      </div>
      {error && <div className="mb-4 p-3 rounded-lg border border-error/20 bg-error/10 text-error text-sm">{error}</div>}
      {habits.length === 0 ? (
        <div className="p-6 rounded-lg border border-dashed border-border bg-surface text-center">
          <p className="text-text-muted">No habits yet. Add a habit to build or reduce.</p>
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
            />
          ))}
        </div>
      )}

      {openCreate && (
        <div className="mt-6 p-4 rounded-lg border border-border bg-surface shadow-sm">
          <form onSubmit={createHabit} className="space-y-3">
            <label className="block text-xs font-medium text-text-muted">Habit name</label>
            <input
              className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
              value={hName} onChange={(e) => setHName(e.target.value)} placeholder="e.g. Morning walk" required
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                value={hDirection}
                onChange={(e) => setHDirection(e.target.value as "build" | "reduce")}
              >
                <option value="build">Build habit</option>
                <option value="reduce">Reduce / break</option>
              </select>
              <select
                className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                value={hSchedule}
                onChange={(e) => setHSchedule(e.target.value as "daily" | "weekdays" | "times_per_week")}
              >
                <option value="daily">Daily</option>
                <option value="weekdays">Selected weekdays</option>
                <option value="times_per_week">X times per week</option>
              </select>
              <select
                className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                value={hMethod}
                onChange={(e) => setHMethod(e.target.value as "yes_no" | "count" | "duration" | "max_limit" | "occurrence")}
              >
                <option value="yes_no">Yes / No</option>
                <option value="count">Count</option>
                <option value="duration">Duration (min)</option>
                <option value="max_limit">Maximum limit</option>
                <option value="occurrence">Occurrence (reduction)</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {hSchedule === "weekdays" && (
                <div className="col-span-3">
                  <label className="block text-xs font-medium text-text-muted mb-1">Select weekdays</label>
                  <div className="flex gap-1">
                    {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((day, i) => (
                      <button
                        key={day}
                        onClick={() => {
                          const set = new Set(hWeekdays);
                          if (set.has(i)) set.delete(i); else set.add(i);
                          setHWeekdays(Array.from(set).sort((a,b)=>a-b));
                        }}
                        className={`px-2 py-1 rounded-md text-xs border ${
                          hWeekdays.includes(i) ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:bg-secondary"
                        }`}
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {hSchedule === "times_per_week" && (
                <div>
                  <label className="block text-xs font-medium text-text-muted">Times per week</label>
                  <input
                    className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    type="number" value={hTimesPerWeek} onChange={(e) => setHTimesPerWeek(e.target.value)}
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-text-muted">Target</label>
                <input
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  type="number" value={hTarget} onChange={(e) => setHTarget(e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-end gap-3">
              <label className="text-xs font-medium text-text-muted">Start date (optional)</label>
              <input
                className="px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                type="date" value={hStart} onChange={(e) => setHStart(e.target.value)}
              />
              <button type="submit" className="px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors">Create habit</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
