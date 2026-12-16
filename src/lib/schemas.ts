import { z } from 'zod';
import { todayISO } from '../db/database';

const nonEmptyString = z.string().min(1, 'Required');
const id = z.string().min(1);

export const dateSchema = z
    .string()
    .refine(
        (d) => !d || /^\d{4}-\d{2}-\d{2}$/.test(d),
        'Date must be YYYY-MM-DD'
    )
    .optional()
    .nullable();

const timeSchema = z
    .string()
    .refine(
        (t) => !t || /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(t),
        'Time must be HH:mm'
    )
    .optional()
    .nullable();

const positiveNumber = z
    .number()
    .int()
    .positive('Must be a positive number')
    .optional()
    .nullable();
const currencySchema = z
    .string()
    .min(1, 'Currency required')
    .max(3, 'Currency code too long');

export const lifeAreaSchema = z.object({
    id: id.optional(),
    name: nonEmptyString,
    color: z.string().nullable().optional(),
    archived: z.boolean().optional(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
});

export const goalSchema = z.object({
    id: id.optional(),
    title: nonEmptyString,
    description: z.string().optional(),
    life_area_id: id.optional().nullable(),
    parent_goal_id: id.optional().nullable(),
    horizon: z
        .enum(['year', 'quarter', 'month', 'week', 'open'])
        .optional()
        .nullable(),
    status: z.enum([
        'not_started',
        'active',
        'paused',
        'completed',
        'archived',
    ]),
    priority: z.enum(['low', 'medium', 'high']),
    start_date: dateSchema,
    deadline: dateSchema,
    progress_method: z.enum(['task_based', 'manual']),
    manual_progress: z.number().min(0).max(100).optional().nullable(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
});

export const milestoneSchema = z.object({
    id: id.optional(),
    goal_id: id,
    title: nonEmptyString,
    description: z.string().optional(),
    status: z.enum(['not_started', 'active', 'completed', 'archived']),
    due_date: dateSchema,
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
});

export const taskSchema = z.object({
    id: id.optional(),
    title: nonEmptyString,
    notes: z.string().optional(),
    category: z.string().optional(),
    priority: z.enum(['low', 'medium', 'high']),
    status: z.enum([
        'inbox',
        'scheduled',
        'completed',
        'rescheduled',
        'cancelled',
    ]),
    goal_id: id.optional().nullable(),
    milestone_id: id.optional().nullable(),
    scheduled_date: dateSchema,
    start_time: timeSchema,
    duration_minutes: positiveNumber,
    deadline: dateSchema,
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
    completed_at: dateSchema,
});

export const habitDefinitionSchema = z.object({
    id: id.optional(),
    name: nonEmptyString,
    direction: z.enum(['build', 'reduce']),
    life_area_id: id.optional().nullable(),
    goal_id: id.optional().nullable(),
    schedule_type: z.enum(['daily', 'weekdays', 'times_per_week']),
    weekdays: z.array(z.number().min(0).max(6)).optional().nullable(),
    times_per_week: z.number().int().min(1).max(7).optional().nullable(),
    target: z.number().positive(),
    tracking_method: z.enum([
        'yes_no',
        'count',
        'duration',
        'max_limit',
        'occurrence',
    ]),
    start_date: dateSchema,
    end_date: dateSchema,
    state: z.enum(['active', 'paused', 'archived']),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
});

export const habitLogSchema = z.object({
    id: id.optional(),
    habit_definition_id: id,
    date: dateSchema,
    value: z.number().int().nonnegative(),
    result: z.enum([
        'successful',
        'unsuccessful',
        'unrecorded',
        'skipped',
        'not_scheduled',
        'paused',
    ]),
    notes: z.string().optional(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
});

export const accomplishmentSchema = z.object({
    id: id.optional(),
    description: nonEmptyString,
    date: dateSchema.default(todayISO),
    duration_minutes: positiveNumber,
    category: z.string().optional(),
    notes: z.string().optional(),
    goal_id: id.optional().nullable(),
    task_id: id.optional().nullable(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
});

export const noteSchema = z.object({
    id: id.optional(),
    title: z.string().optional(),
    content: nonEmptyString,
    date: dateSchema,
    goal_id: id.optional().nullable(),
    task_id: id.optional().nullable(),
    capture_item_id: id.optional().nullable(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
});

export type CaptureType =
    | 'link'
    | 'image'
    | 'text'
    | 'task'
    | 'shopping'
    | 'accomplishment';

export const captureItemSchema = z.object({
    id: id.optional(),
    type: z.enum([
        'link',
        'image',
        'text',
        'task',
        'shopping',
        'accomplishment',
    ]),
    title: z.string().optional(),
    content: z.string().optional(),
    url: z.string().url('Must be a valid URL').optional().nullable(),
    image_attachment_id: id.optional().nullable(),
    price: z.number().nonnegative().optional().nullable(),
    currency: currencySchema.optional().nullable(),
    date: dateSchema,
    status: z.enum(['inbox', 'organized']),
    goal_id: id.optional().nullable(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
});

export const captureItemCreateSchema = captureItemSchema.refine(
    (data) => {
        const hasUrl = Boolean(data.url?.trim());
        const hasImage = Boolean(data.image_attachment_id);
        const hasContent =
            Boolean(data.content?.trim()) || Boolean(data.title?.trim());
        return hasUrl || hasImage || hasContent;
    },
    {
        message: 'Provide a URL, an image, or some text/title',
        path: ['content'],
    }
);

export const boardSchema = z.object({
    id: id.optional(),
    name: nonEmptyString,
    color: z.string().nullable().optional(),
    cover_color: z.string().nullable().optional(),
    cover_attachment_id: id.nullable().optional(),
    parent_board_id: id.nullable().optional(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
});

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

export const shoppingItemSchema = z.object({
    id: id.optional(),
    name: nonEmptyString,
    category: z.string().optional(),
    quantity: z.number().int().min(1).default(1),
    priority: z.enum(['essential', 'important', 'nice_to_have', 'someday']),
    needed_by_date: dateSchema,
    status: z.enum(['considering', 'planned', 'purchased', 'cancelled']),
    seller_source: z.string().optional(),
    unit_price: z.number().nonnegative().optional().nullable(),
    currency: currencySchema.optional().nullable(),
    price_recorded_date: dateSchema,
    shipping_charges: z.number().nonnegative().optional().nullable(),
    other_charges: z.number().nonnegative().optional().nullable(),
    purchase_type: z.enum(['local', 'international', 'unknown']),
    delivery_availability: z.enum(['unknown', 'checking', 'confirmed']),
    actual_amount_paid: z.number().nonnegative().optional().nullable(),
    purchase_date: dateSchema,
    capture_item_id: id.optional().nullable(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
});

export const budgetSchema = z.object({
    id: id.optional(),
    name: nonEmptyString,
    amount: z.number().nonnegative(),
    currency: currencySchema,
    period: z.enum(['none', 'weekly', 'monthly', 'yearly']),
    start_date: dateSchema,
    end_date: dateSchema,
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
});

export const attachmentSchema = z.object({
    id: id.optional(),
    filename: nonEmptyString,
    mime_type: nonEmptyString,
    size: z.number().nonnegative(),
    blob: z.instanceof(Blob),
    capture_item_id: id.optional().nullable(),
    created_at: z.string().optional(),
});
