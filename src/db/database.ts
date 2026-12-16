import Dexie, { type Table } from 'dexie';
import dexieCloud from 'dexie-cloud-addon';
import { ID_TABLES, newId } from '../lib/ids';

export const DB_NAME = 'zoryn-cloud';

export type DateInput = string | Date | null;
export type Id = string;

export interface LifeArea {
    id?: Id;
    name: string;
    color?: string | null;
    archived: boolean;
    created_at?: DateInput;
    updated_at?: DateInput;
}

export type GoalStatus =
    | 'not_started'
    | 'active'
    | 'paused'
    | 'completed'
    | 'archived';
export type GoalPriority = 'low' | 'medium' | 'high';
export type ProgressMethod = 'task_based' | 'manual';
export type GoalHorizon = 'year' | 'quarter' | 'month' | 'week' | 'open';

export interface Goal {
    id?: Id;
    title: string;
    description?: string | null;
    life_area_id?: Id | null;
    parent_goal_id?: Id | null;
    horizon?: GoalHorizon | null;
    status: GoalStatus;
    priority: GoalPriority;
    start_date?: DateInput;
    deadline?: DateInput;
    progress_method: ProgressMethod;
    manual_progress?: number | null;
    created_at?: DateInput;
    updated_at?: DateInput;
}

export interface Milestone {
    id?: Id;
    goal_id: Id;
    title: string;
    description?: string | null;
    status: 'not_started' | 'active' | 'completed' | 'archived';
    due_date?: DateInput;
    created_at?: DateInput;
    updated_at?: DateInput;
}

export type TaskStatus =
    | 'inbox'
    | 'scheduled'
    | 'completed'
    | 'rescheduled'
    | 'cancelled';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface Task {
    id?: Id;
    title: string;
    notes?: string | null;
    category?: string | null;
    priority: TaskPriority;
    status: TaskStatus;
    goal_id?: Id | null;
    milestone_id?: Id | null;
    scheduled_date?: DateInput;
    start_time?: string | null;
    duration_minutes?: number | null;
    deadline?: DateInput;
    created_at?: DateInput;
    updated_at?: DateInput;
    completed_at?: DateInput;
}

export type HabitDirection = 'build' | 'reduce';
export type HabitScheduleType = 'daily' | 'weekdays' | 'times_per_week';
export type HabitTrackingMethod =
    | 'yes_no'
    | 'count'
    | 'duration'
    | 'max_limit'
    | 'occurrence';
export type HabitState = 'active' | 'paused' | 'archived';
export type HabitCheckinResult =
    | 'successful'
    | 'unsuccessful'
    | 'unrecorded'
    | 'skipped'
    | 'not_scheduled'
    | 'paused';

export interface HabitDefinition {
    id?: Id;
    name: string;
    direction: HabitDirection;
    life_area_id?: Id | null;
    goal_id?: Id | null;
    schedule_type: HabitScheduleType;
    weekdays?: number[] | null;
    times_per_week?: number | null;
    target: number;
    tracking_method: HabitTrackingMethod;
    start_date?: DateInput;
    end_date?: DateInput;
    state: HabitState;
    created_at?: DateInput;
    updated_at?: DateInput;
}

export interface HabitLog {
    id?: Id;
    habit_definition_id: Id;
    date: DateInput;
    value: number;
    result: HabitCheckinResult;
    notes?: string | null;
    created_at?: DateInput;
    updated_at?: DateInput;
}

export interface Accomplishment {
    id?: Id;
    description: string;
    date: DateInput;
    duration_minutes?: number | null;
    category?: string | null;
    notes?: string | null;
    goal_id?: Id | null;
    task_id?: Id | null;
    created_at?: DateInput;
    updated_at?: DateInput;
}

export interface Note {
    id?: Id;
    title?: string | null;
    content: string;
    date: DateInput;
    goal_id?: Id | null;
    task_id?: Id | null;
    capture_item_id?: Id | null;
    created_at?: DateInput;
    updated_at?: DateInput;
}

export type CaptureType =
    | 'link'
    | 'image'
    | 'text'
    | 'task'
    | 'shopping'
    | 'accomplishment';

export interface CaptureItem {
    id?: Id;
    type: CaptureType;
    title?: string | null;
    content?: string | null;
    url?: string | null;
    image_attachment_id?: Id | null;
    price?: number | null;
    currency?: string | null;
    date?: DateInput;
    status: 'inbox' | 'organized';
    goal_id?: Id | null;
    created_at?: DateInput;
    updated_at?: DateInput;
}

export interface CaptureItemBoard {
    capture_item_id: Id;
    board_id: Id;
}

export interface Board {
    id?: Id;
    name: string;
    color?: string | null;
    cover_color?: string | null;
    cover_attachment_id?: Id | null;
    parent_board_id?: Id | null;
    created_at?: DateInput;
    updated_at?: DateInput;
}

export type ShoppingPriority =
    | 'essential'
    | 'important'
    | 'nice_to_have'
    | 'someday';
export type ShoppingStatus =
    | 'considering'
    | 'planned'
    | 'purchased'
    | 'cancelled';
export type PurchaseType = 'local' | 'international' | 'unknown';
export type DeliveryAvailability = 'unknown' | 'checking' | 'confirmed';

export interface ShoppingItem {
    id?: Id;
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
    capture_item_id?: Id | null;
    created_at?: DateInput;
    updated_at?: DateInput;
}

export interface Budget {
    id?: Id;
    name: string;
    amount: number;
    currency: string;
    period: 'none' | 'weekly' | 'monthly' | 'yearly';
    start_date?: DateInput;
    end_date?: DateInput;
    created_at?: DateInput;
    updated_at?: DateInput;
}

export interface BudgetItem {
    budget_id: Id;
    shopping_item_id: Id;
}

export interface Attachment {
    id?: Id;
    filename: string;
    mime_type: string;
    size: number;
    blob: Blob;
    capture_item_id?: Id | null;
    created_at?: DateInput;
}

export interface AppSetting {
    key: string;
    value: unknown;
}

export interface ZorynOptions {
    cloud?: boolean;
}

export class ZorynDB extends Dexie {
    life_areas!: Table<LifeArea, Id>;
    goals!: Table<Goal, Id>;
    milestones!: Table<Milestone, Id>;
    tasks!: Table<Task, Id>;
    habit_definitions!: Table<HabitDefinition, Id>;
    habit_logs!: Table<HabitLog, Id>;
    accomplishments!: Table<Accomplishment, Id>;
    notes!: Table<Note, Id>;
    capture_items!: Table<CaptureItem, Id>;
    board_items!: Table<CaptureItemBoard, [Id, Id]>;
    boards!: Table<Board, Id>;
    shopping_items!: Table<ShoppingItem, Id>;
    budgets!: Table<Budget, Id>;
    budget_shopping_items!: Table<BudgetItem, [Id, Id]>;
    attachments!: Table<Attachment, Id>;
    settings!: Table<AppSetting, string>;

    get capture_item_boards(): Table<CaptureItemBoard, [Id, Id]> {
        return this.board_items as unknown as Table<CaptureItemBoard, [Id, Id]>;
    }

    get budget_items(): Table<BudgetItem, [Id, Id]> {
        return this.budget_shopping_items as unknown as Table<
            BudgetItem,
            [Id, Id]
        >;
    }

    constructor(dbName?: string, options: ZorynOptions = {}) {
        super(
            dbName || DB_NAME,
            options.cloud ? { addons: [dexieCloud] } : undefined
        );

        this.version(1).stores({
            life_areas: 'id, name, archived, updated_at',
            goals: 'id, title, status, priority, life_area_id, parent_goal_id, horizon, deadline, updated_at',
            milestones: 'id, goal_id, status, due_date, updated_at',
            tasks: 'id, title, status, priority, goal_id, milestone_id, scheduled_date, deadline, updated_at',
            habit_definitions:
                'id, name, direction, state, schedule_type, goal_id, updated_at',
            habit_logs: 'id, habit_definition_id, date, result, updated_at',
            accomplishments:
                'id, description, date, goal_id, task_id, created_at, updated_at',
            notes: 'id, title, date, goal_id, task_id, capture_item_id, updated_at',
            capture_items:
                'id, type, status, goal_id, date, created_at, updated_at',
            board_items:
                '[board_id+capture_item_id], board_id, capture_item_id',
            boards: 'id, name, created_at, updated_at',
            shopping_items:
                'id, name, status, priority, category, needed_by_date, currency, updated_at',
            budgets: 'id, name, currency, period, created_at, updated_at',
            budget_shopping_items:
                '[budget_id+shopping_item_id], budget_id, shopping_item_id',
            attachments: 'id, capture_item_id, created_at',
            settings: 'key',
        });

        for (const name of ID_TABLES) {
            this.table(name).hook('creating', (primKey: unknown, obj: any) => {
                if (primKey === undefined && obj.id === undefined)
                    return newId();
            });
        }
    }
}

export const db = new ZorynDB(DB_NAME, { cloud: true });

const CLOUD_URL = import.meta.env.VITE_DEXIE_CLOUD_URL as string | undefined;
export const cloudEnabled = Boolean(CLOUD_URL);

if (CLOUD_URL) {
    db.cloud.configure({
        databaseUrl: CLOUD_URL,
        requireAuth: false,
        unsyncedTables: ['settings'],
    });
}

export function localDateString(d: Date): string {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(): string {
    return localDateString(new Date());
}

export function nowISO(): string {
    return new Date().toISOString();
}

export const DEFAULT_LIFE_AREAS = [
    { name: 'Spiritual', color: '#C9B8E0' },
    { name: 'Mental', color: '#B8D4E3' },
    { name: 'Health', color: '#BFE0C4' },
    { name: 'Career', color: '#E8D3A8' },
    { name: 'Finance', color: '#D6E3B0' },
    { name: 'Relationships', color: '#EBCDD2' },
    { name: 'Home', color: '#DCCFC0' },
    { name: 'Personal growth', color: '#F0C9A8' },
];

export async function ensureDefaultLifeAreas(): Promise<void> {
    await db.transaction('rw', db.life_areas, async () => {
        if ((await db.life_areas.count()) > 0) return;
        const now = nowISO();
        await db.life_areas.bulkAdd(
            DEFAULT_LIFE_AREAS.map((a) => ({
                ...a,
                archived: false,
                created_at: now,
                updated_at: now,
            })) as any
        );
    });
}
