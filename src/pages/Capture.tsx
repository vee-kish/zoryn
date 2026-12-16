import { useState, useEffect, useCallback } from 'react';
import { db, todayISO, nowISO, type CaptureItem } from '@/db/database';
import {
    captureItemCreateSchema,
    taskSchema,
    accomplishmentSchema,
    shoppingItemSchema,
} from '@/lib/schemas';
import { errMsg } from '@/lib/errors';
import { AttachmentImage } from '@/components/AttachmentImage';
import { compressImage, imageAttachmentData } from '@/lib/images';

type CType = CaptureItem['type'];

const TYPE_LABEL: Record<CType, string> = {
    link: 'Link',
    image: 'Image',
    text: 'Text idea',
    task: 'Task',
    shopping: 'Shopping item',
    accomplishment: 'Done log entry',
};

const DESTINATION: Record<CType, string> = {
    link: 'your inbox',
    image: 'your inbox',
    text: 'your inbox',
    task: 'the Planner inbox',
    shopping: 'your shopping list',
    accomplishment: "today's done log",
};

const inputCls =
    'w-full px-3 py-2 border border-border rounded-lg bg-surface focus:ring-2 focus:ring-primary outline-none';

export function CapturePage() {
    const [items, setItems] = useState<CaptureItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const [open, setOpen] = useState(false);
    const [type, setType] = useState<CType>('link');
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [url, setUrl] = useState('');
    const [price, setPrice] = useState('');
    const [currency, setCurrency] = useState('KES');
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);

    useEffect(() => {
        if (!imageFile) {
            setPreview(null);
            return;
        }
        const u = URL.createObjectURL(imageFile);
        setPreview(u);
        return () => URL.revokeObjectURL(u);
    }, [imageFile]);

    const load = useCallback(async () => {
        try {
            const its = await db.capture_items.toArray();
            its.sort((a, b) =>
                String(b.created_at ?? '').localeCompare(
                    String(a.created_at ?? '')
                )
            );
            setItems(its);
        } catch (e) {
            setError(errMsg(e, 'Failed to load your inbox.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const resetForm = () => {
        setTitle('');
        setContent('');
        setUrl('');
        setPrice('');
        setCurrency('KES');
        setImageFile(null);
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setNotice(null);
        setSaving(true);
        const now = nowISO();
        const t = title.trim();
        const c = content.trim();
        const u = url.trim();
        const hasPrice = price.trim() !== '';

        try {
            if (type === 'task') {
                const p = taskSchema.parse({
                    title: t,
                    notes: c || undefined,
                    priority: 'medium',
                    status: 'inbox',
                    created_at: now,
                    updated_at: now,
                });
                await db.tasks.add(p as any);
            } else if (type === 'accomplishment') {
                const p = accomplishmentSchema.parse({
                    description: t,
                    notes: c || undefined,
                    date: todayISO(),
                    created_at: now,
                    updated_at: now,
                });
                await db.accomplishments.add(p as any);
            } else if (type === 'shopping') {
                const p = shoppingItemSchema.parse({
                    name: t,
                    quantity: 1,
                    priority: 'important',
                    status: 'considering',
                    purchase_type: 'unknown',
                    delivery_availability: 'unknown',
                    unit_price: hasPrice ? Number(price) : undefined,
                    currency: hasPrice
                        ? currency.trim().toUpperCase() || 'KES'
                        : undefined,
                    price_recorded_date: hasPrice ? todayISO() : undefined,
                    created_at: now,
                    updated_at: now,
                });
                await db.shopping_items.add(p as any);
            } else {
                const base = {
                    type,
                    title: t || undefined,
                    content: c || undefined,
                    url: u || undefined,
                    price: hasPrice ? Number(price) : undefined,
                    currency: hasPrice
                        ? currency.trim().toUpperCase() || 'KES'
                        : undefined,
                    date: todayISO(),
                    status: 'inbox' as const,
                    created_at: now,
                    updated_at: now,
                };
                captureItemCreateSchema.parse({
                    ...base,
                    image_attachment_id:
                        type === 'image' && imageFile ? 'pending' : undefined,
                });
                const imageData = imageFile
                    ? imageAttachmentData(
                          imageFile,
                          await compressImage(imageFile)
                      )
                    : undefined;
                await db.transaction(
                    'rw',
                    db.capture_items,
                    db.attachments,
                    async () => {
                        let attachmentId: string | undefined;
                        if (imageData) {
                            attachmentId = await db.attachments.add({
                                ...imageData,
                                created_at: now,
                            });
                        }
                        const id = await db.capture_items.add({
                            ...base,
                            image_attachment_id: attachmentId,
                        } as any);
                        if (attachmentId)
                            await db.attachments.update(attachmentId, {
                                capture_item_id: id,
                            });
                    }
                );
            }
            resetForm();
            setNotice(`Saved to ${DESTINATION[type]}.`);
            await load();
        } catch (err) {
            setError(
                errMsg(
                    err,
                    'Could not save. Please check the form and try again.'
                )
            );
        } finally {
            setSaving(false);
        }
    };

    const markOrganized = async (id: string, status: 'inbox' | 'organized') => {
        try {
            await db.capture_items.update(id, { status, updated_at: nowISO() });
            await load();
        } catch (e) {
            setError(errMsg(e, 'Failed to update item.'));
        }
    };

    const remove = async (it: CaptureItem) => {
        if (it.id == null || !window.confirm('Remove this item?')) return;
        try {
            await db.transaction(
                'rw',
                db.capture_items,
                db.board_items,
                db.attachments,
                async () => {
                    await db.board_items
                        .where('capture_item_id')
                        .equals(it.id!)
                        .delete();
                    if (it.image_attachment_id != null)
                        await db.attachments.delete(it.image_attachment_id);
                    await db.capture_items.delete(it.id!);
                }
            );
            await load();
        } catch (e) {
            setError(errMsg(e, 'Failed to remove item.'));
        }
    };

    if (loading) {
        return (
            <div className="p-6">
                <p className="text-text-muted">Loading your inbox…</p>
            </div>
        );
    }

    const inbox = items.filter((i) => i.status === 'inbox');
    const organized = items.filter((i) => i.status === 'organized');
    const showUrl = type === 'link';
    const showImage = type === 'image';
    const showPrice = type === 'link' || type === 'shopping';
    const titleRequired =
        type === 'task' || type === 'shopping' || type === 'accomplishment';

    const row = (it: CaptureItem) => (
        <li
            key={it.id}
            className="p-3 rounded-2xl border border-border bg-surface flex items-center gap-3"
        >
            {it.image_attachment_id != null && (
                <AttachmentImage
                    id={it.image_attachment_id}
                    className="h-14 w-14 rounded-xl object-cover shrink-0"
                />
            )}
            <div className="flex-1 min-w-0">
                <p className="text-text font-medium truncate">
                    {it.title || it.url || it.content || '(untitled)'}
                </p>
                <p className="text-[11px] text-text-muted truncate">
                    {TYPE_LABEL[it.type]}
                    {it.url ? ` · ${it.url}` : ''}
                    {it.price != null
                        ? ` · ${it.currency ?? ''} ${it.price}`
                        : ''}
                </p>
            </div>
            <div className="flex items-center gap-1">
                <button
                    type="button"
                    onClick={() =>
                        markOrganized(
                            it.id!,
                            it.status === 'inbox' ? 'organized' : 'inbox'
                        )
                    }
                    className="px-2 py-1 text-xs text-primary hover:bg-primary/10 rounded-md"
                    aria-label={
                        it.status === 'inbox'
                            ? 'Mark organized'
                            : 'Move back to inbox'
                    }
                >
                    {it.status === 'inbox' ? '✓' : '↩'}
                </button>
                <button
                    type="button"
                    onClick={() => remove(it)}
                    className="px-2 py-1 text-error hover:bg-error/10 rounded-md"
                    aria-label="Delete"
                >
                    ×
                </button>
            </div>
        </li>
    );

    return (
        <div className="p-4 sm:p-6 pb-24">
            <div className="mb-6 flex items-center justify-between gap-3">
                <h1 className="font-serif text-text">Capture</h1>
                <button
                    type="button"
                    onClick={() => setOpen((o) => !o)}
                    className="px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
                >
                    {open ? 'Close' : '+ Capture'}
                </button>
            </div>

            {open && (
                <form
                    onSubmit={submit}
                    className="mb-6 p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3"
                >
                    <label className="block text-xs font-medium text-text-muted">
                        What are you capturing?
                    </label>
                    <select
                        className={inputCls}
                        value={type}
                        onChange={(e) => setType(e.target.value as CType)}
                    >
                        {(Object.keys(TYPE_LABEL) as CType[]).map((t) => (
                            <option key={t} value={t}>
                                {TYPE_LABEL[t]}
                            </option>
                        ))}
                    </select>
                    <p className="text-[11px] text-text-muted">
                        Will be saved to {DESTINATION[type]}.
                    </p>

                    {showUrl && (
                        <>
                            <label className="block text-xs font-medium text-text-muted">
                                Link
                            </label>
                            <input
                                className={inputCls}
                                value={url}
                                onChange={(e) => setUrl(e.target.value)}
                                placeholder="https://example.com"
                                inputMode="url"
                            />
                        </>
                    )}

                    <label className="block text-xs font-medium text-text-muted">
                        {titleRequired ? 'Title' : 'Title (optional)'}
                    </label>
                    <input
                        className={inputCls}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="A short title"
                    />

                    <label className="block text-xs font-medium text-text-muted">
                        Notes (optional)
                    </label>
                    <textarea
                        className={inputCls}
                        rows={2}
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder="Why did this catch your eye?"
                    />

                    {showImage && (
                        <>
                            <label className="block text-xs font-medium text-text-muted">
                                Image
                            </label>
                            <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => {
                                    const f = e.target.files?.[0] ?? null;
                                    if (f && !f.type.startsWith('image/')) {
                                        setError(
                                            'Please choose an image file.'
                                        );
                                        return;
                                    }
                                    setImageFile(f);
                                }}
                                className="block w-full text-sm text-text-muted"
                            />
                            {preview && (
                                <img
                                    src={preview}
                                    alt="Preview"
                                    className="max-h-48 rounded-xl border border-border"
                                />
                            )}
                        </>
                    )}

                    {showPrice && (
                        <>
                            <label className="block text-xs font-medium text-text-muted">
                                Estimated price (optional)
                            </label>
                            <div className="flex gap-2">
                                <input
                                    className={inputCls}
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={price}
                                    onChange={(e) => setPrice(e.target.value)}
                                    placeholder="0.00"
                                />
                                <input
                                    className={`${inputCls} w-24`}
                                    value={currency}
                                    maxLength={3}
                                    onChange={(e) =>
                                        setCurrency(e.target.value)
                                    }
                                />
                            </div>
                            <p className="text-[11px] text-text-muted">
                                No price means unknown, never free.
                            </p>
                        </>
                    )}

                    {error && (
                        <p role="alert" className="text-sm text-error">
                            {error}
                        </p>
                    )}
                    <button
                        type="submit"
                        disabled={saving}
                        className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors disabled:opacity-50"
                    >
                        {saving ? 'Saving…' : 'Save'}
                    </button>
                </form>
            )}

            {!open && error && (
                <p role="alert" className="mb-4 text-sm text-error">
                    {error}
                </p>
            )}
            {notice && (
                <p
                    role="status"
                    className="mb-4 p-3 rounded-xl bg-secondary text-sm text-text"
                >
                    {notice}
                </p>
            )}

            <section className="mb-8">
                <h2 className="font-serif text-lg text-text mb-3">
                    Inbox ({inbox.length})
                </h2>
                {inbox.length === 0 ? (
                    <p className="text-text-muted">
                        Nothing waiting. Capture a link, image or idea.
                    </p>
                ) : (
                    <ul className="space-y-2">{inbox.map(row)}</ul>
                )}
            </section>

            <section>
                <h2 className="font-serif text-lg text-text mb-3">
                    Organized ({organized.length})
                </h2>
                {organized.length === 0 ? (
                    <p className="text-text-muted">
                        Items you mark as organized, or add to boards, appear
                        here.
                    </p>
                ) : (
                    <ul className="space-y-2">{organized.map(row)}</ul>
                )}
            </section>
        </div>
    );
}
