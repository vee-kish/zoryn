import Dexie, { type Table } from "dexie";

export type DateInput = string | Date | null;

// ---------------- Entity types ----------------

export interface LifeArea {
  id?: number;
  name: string;
  color?: string | null;
  archived: boolean;
  created_at?: DateInput;
  updated_at?: DateInput;
}

export type GoalStatus = "not_started" | "active" | "paused" | "completed" | "archived";
export type GoalPriority = "low" | "medium" | "high";
export type ProgressMethod = "task_based" | "manual";

export interface Goal {
  id?: number;
  title: string;
  description?: string | null;
  life_area_id?: number | null;
  status: GoalStatus;
  priority: GoalPriority;
  start_date?: DateInput;
  deadline?: DateInput;
  progress_method: ProgressMethod;
  manual_progress?: number; // 0-100
  created_at?: DateInput;
  updated_at?: DateInput;
}

export interface Milestone {
  id?: number;
  goal_id: number;
  title: string;
  description?: string | null;
  status: "not_started" | "active" | "completed" | "archived";
  due_date?: DateInput;
  created_at?: DateInput;
  updated_at?: DateInput;
}

export type TaskStatus = "inbox" | "scheduled" | "completed" | "rescheduled" | "cancelled";
export type TaskPriority = "low" | "medium" | "high";

export interface Task {
  id?: number;
  title: string;
  notes?: string | null;
  category?: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  goal_id?: number | null;
  milestone_id?: number;
  scheduled_date?: DateInput; // local calendar date YYYY-MM-DD
  start_time?: string; // HH:mm
  duration_minutes?: number;
  deadline?: DateInput;
  created_at?: DateInput;
  updated_at?: DateInput;
  completed_at?: DateInput;
}

export type HabitDirection = "build" | "reduce";
export type HabitScheduleType = "daily" | "weekdays" | "times_per_week";
export type HabitTrackingMethod = "yes_no" | "count" | "duration" | "max_limit" | "occurrence";
export type HabitState = "active" | "paused" | "archived";
export type HabitCheckinResult = "successful" | "unsuccessful" | "unrecorded" | "skipped" | "not_scheduled" | "paused";

export interface HabitDefinition {
  id?: number;
  name: string;
  direction: HabitDirection;
  life_area_id?: number | null;
  goal_id?: number | null;
  schedule_type: HabitScheduleType;
  weekdays?: number[] | null; // 0=Sun..6=Sat, used when schedule_type === "weekdays"
  times_per_week?: number | null; // used when schedule_type === "times_per_week"
  target: number; // target count/duration etc.
  tracking_method: HabitTrackingMethod;
  start_date?: DateInput;
  end_date?: DateInput;
  state: HabitState;
  created_at?: DateInput;
  updated_at?: DateInput;
}

export interface HabitLog {
  id?: number;
  habit_definition_id: number;
  date: DateInput; // local calendar date
  value: number; // count/duration/etc.
  result: HabitCheckinResult;
  notes?: string | null;
  created_at?: DateInput;
  updated_at?: DateInput;
}

export interface Accomplishment {
  id?: number;
  description: string;
  date: DateInput; // local calendar date, default today
  duration_minutes?: number;
  category?: string | null;
  notes?: string | null;
  goal_id?: number | null;
  task_id?: number; // optional link to an existing task
  created_at?: DateInput;
  updated_at?: DateInput;
}

export interface Note {
  id?: number;
  title?: string | null;
  content: string;
  date: DateInput;
  goal_id?: number | null;
  task_id?: number;
  capture_item_id?: number;
  created_at?: DateInput;
  updated_at?: DateInput;
}

export type CaptureType = "link" | "image" | "text" | "task" | "shopping" | "accomplishment";

export interface CaptureItem {
  id?: number;
  type: CaptureType;
  title?: string | null;
  content?: string | null;
  url?: string | null;
  image_attachment_id?: number;
  price?: number;
  currency?: string | null;
  date?: DateInput;
  status: "inbox" | "organized";
  goal_id?: number | null;
  created_at?: DateInput;
  updated_at?: DateInput;
}

export interface CaptureItemBoard {
  capture_item_id: number;
  board_id: number;
}

export interface Board {
  id?: number;
  name: string;
  color?: string | null;
  created_at?: DateInput;
  updated_at?: DateInput;
}

export type ShoppingPriority = "essential" | "important" | "nice_to_have" | "someday";
export type ShoppingStatus = "considering" | "planned" | "purchased" | "cancelled";
export type PurchaseType = "local" | "international" | "unknown";
export type DeliveryAvailability = "unknown" | "checking" | "confirmed";

export interface ShoppingItem {
  id?: number;
  name: string;
  category?: string | null;
  quantity: number;
  priority: ShoppingPriority;
  needed_by_date?: DateInput;
  status: ShoppingStatus;
  seller_source?: string | null;
  unit_price?: number | null;
  currency?: string | null;
  price_recorded_date?: DateInput;
  shipping_charges?: number | null;
  other_charges?: number | null;
  purchase_type: PurchaseType;
  delivery_availability: DeliveryAvailability;
  actual_amount_paid?: number | null;
  purchase_date?: DateInput;
  capture_item_id?: number | null;
  created_at?: DateInput;
  updated_at?: DateInput;
}

export interface Budget {
  id?: number;
  name: string;
  amount: number;
  currency: string;
  period: "none" | "weekly" | "monthly" | "yearly";
  start_date?: DateInput;
  end_date?: DateInput;
  created_at?: DateInput;
  updated_at?: DateInput;
}

export interface BudgetItem {
  budget_id: number;
  shopping_item_id: number;
}

export interface Attachment {
  id?: number;
  filename: string;
  mime_type: string;
  size: number;
  blob: Blob;
  capture_item_id?: number;
  created_at?: DateInput;
}

// ---------------- Database ----------------

export class ZorynDB extends Dexie {
  life_areas!: Table<LifeArea, number>;
  goals!: Table<Goal, number>;
  milestones!: Table<Milestone, number>;
  tasks!: Table<Task, number>;
  habit_definitions!: Table<HabitDefinition, number>;
  habit_logs!: Table<HabitLog, number>;
  accomplishments!: Table<Accomplishment, number>;
  notes!: Table<Note, number>;
  capture_items!: Table<CaptureItem, number>;
  capture_item_boards!: Table<CaptureItemBoard, [number, number]>;
  boards!: Table<Board, number>;
  shopping_items!: Table<ShoppingItem, number>;
  budgets!: Table<Budget, number>;
  budget_items!: Table<BudgetItem, [number, number]>;
  attachments!: Table<Attachment, number>;

  constructor(dbName?: string) {
    super(dbName || "ZorynDB");
    this.version(1).stores({
      life_areas: "++id, name, archived, updated_at",
      goals: "++id, title, status, priority, life_area_id, deadline, updated_at",
      milestones: "++id, goal_id, status, due_date, updated_at",
      tasks: "++id, title, status, priority, goal_id, milestone_id, scheduled_date, deadline, updated_at",
      habit_definitions: "++id, name, direction, state, schedule_type, goal_id, updated_at",
      habit_logs: "++id, habit_definition_id, date, result, updated_at",
      accomplishments: "++id, description, date, goal_id, task_id, created_at, updated_at",
      notes: "++id, title, date, goal_id, task_id, capture_item_id, updated_at",
      capture_items: "++id, type, status, goal_id, date, created_at, updated_at",
      capture_item_boards: "capture_item_id, board_id",
      boards: "++id, name, updated_at",
      shopping_items: "++id, name, status, priority, category, needed_by_date, currency, updated_at",
      budgets: "++id, name, currency, period, updated_at",
      budget_items: "budget_id, shopping_item_id",
      attachments: "++id, capture_item_id, created_at",
    });
  }
}

export const db = new ZorynDB();

// Helper: today as local YYYY-MM-DD (no UTC shift)
export function todayISO(): string {
  return localDateString(new Date());
}

// Helper: local date string from a Date (no UTC shift)
export function localDateString(d: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function nowISO(): string {
  return new Date().toISOString();
}


