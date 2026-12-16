import { useState, useEffect, useCallback } from 'react';
import {
    db,
    todayISO,
    nowISO,
    type ShoppingItem,
    type Budget,
    type BudgetItem,
} from '@/db/database';
import { shoppingItemSchema, budgetSchema } from '@/lib/schemas';
import { itemEstimate, shoppingTotals } from '@/lib/calculations';
import { errMsg } from '@/lib/errors';

const PRIORITY_LABEL: Record<string, string> = {
    essential: 'Essential',
    important: 'Important',
    nice_to_have: 'Nice to have',
    someday: 'Someday',
};
const PRIORITY_ORDER = ['essential', 'important', 'nice_to_have', 'someday'];
const STATUS_LABEL: Record<string, string> = {
    considering: 'Considering',
    planned: 'Planned',
    purchased: 'Purchased',
    cancelled: 'Cancelled',
};
const PRIORITY_CLS: Record<string, string> = {
    essential: 'bg-primary/15 text-primary',
    important: 'bg-accent/60 text-text',
    nice_to_have: 'bg-secondary text-text',
    someday: 'bg-border/50 text-text-muted',
};

const inputCls =
    'w-full px-3 py-2 border border-border rounded-lg bg-surface focus:ring-2 focus:ring-primary outline-none';

const EMPTY = {
    name: '',
    category: '',
    quantity: '1',
    priority: 'important',
    status: 'considering',
    seller: '',
    unit_price: '',
    currency: 'KES',
    needed_by: '',
    shipping: '',
    other: '',
    actual: '',
    purchase_date: '',
    purchase_type: 'local',
    delivery: 'unknown',
};

const num = (s: string) => (s.trim() === '' ? undefined : Number(s));

export function ShoppingPage() {
    const [items, setItems] = useState<ShoppingItem[]>([]);
    const [budgets, setBudgets] = useState<Budget[]>([]);
    const [links, setLinks] = useState<BudgetItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [view, setView] = useState<'items' | 'budgets'>('items');

    const [openItem, setOpenItem] = useState(false);
    const [f, setF] = useState(EMPTY);
    const set =
        (k: keyof typeof EMPTY) =>
        (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
            setF((prev) => ({ ...prev, [k]: e.target.value }));

    const [openBudget, setOpenBudget] = useState(false);
    const [bName, setBName] = useState('');
    const [bAmount, setBAmount] = useState('');
    const [bCurrency, setBCurrency] = useState('KES');
    const [bPeriod, setBPeriod] = useState<Budget['period']>('monthly');

    const load = useCallback(async () => {
        try {
            const [its, buds, bis] = await Promise.all([
                db.shopping_items.toArray(),
                db.budgets.toArray(),
                db.budget_shopping_items.toArray(),
            ]);
            its.sort(
                (a, b) =>
                    PRIORITY_ORDER.indexOf(a.priority) -
                        PRIORITY_ORDER.indexOf(b.priority) ||
                    a.name.localeCompare(b.name)
            );
            buds.sort((a, b) =>
                String(b.created_at ?? '').localeCompare(
                    String(a.created_at ?? '')
                )
            );
            setItems(its);
            setBudgets(buds);
            setLinks(bis);
        } catch (e) {
            setError(errMsg(e, 'Failed to load shopping data.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const run = async (fn: () => Promise<unknown>, fail: string) => {
        setError(null);
        try {
            await fn();
            await load();
            return true;
        } catch (e) {
            setError(errMsg(e, fail));
            return false;
        }
    };

    const createItem = async (e: React.FormEvent) => {
        e.preventDefault();
        const ok = await run(async () => {
            const now = nowISO();
            const hasPrice = f.unit_price.trim() !== '';
            const p = shoppingItemSchema.parse({
                name: f.name.trim(),
                category: f.category.trim() || undefined,
                quantity: Math.max(1, Math.round(Number(f.quantity) || 1)),
                priority: f.priority,
                needed_by_date: f.needed_by || undefined,
                status: f.status,
                seller_source: f.seller.trim() || undefined,
                unit_price: num(f.unit_price),
                currency: f.currency.trim().toUpperCase() || undefined,
                price_recorded_date: hasPrice ? todayISO() : undefined,
                shipping_charges: num(f.shipping),
                other_charges: num(f.other),
                purchase_type: f.purchase_type,
                delivery_availability: f.delivery,
                actual_amount_paid: num(f.actual),
                purchase_date: f.purchase_date || undefined,
                created_at: now,
                updated_at: now,
            });
            await db.shopping_items.add(p as any);
        }, 'Failed to add the item.');
        if (ok) {
            setF(EMPTY);
            setOpenItem(false);
        }
    };

    const setStatus = (id: string, status: ShoppingItem['status']) =>
        run(
            () =>
                db.shopping_items.update(id, { status, updated_at: nowISO() }),
            'Failed to update the item.'
        );

    const removeItem = (id: string) => {
        if (!window.confirm('Remove this item?')) return;
        return run(
            () =>
                db.transaction(
                    'rw',
                    db.shopping_items,
                    db.budget_shopping_items,
                    async () => {
                        await db.budget_shopping_items
                            .where('shopping_item_id')
                            .equals(id)
                            .delete();
                        await db.shopping_items.delete(id);
                    }
                ),
            'Failed to remove the item.'
        );
    };

    const createBudget = async (e: React.FormEvent) => {
        e.preventDefault();
        if (bAmount.trim() === '') {
            setError('Enter a budget amount.');
            return;
        }
        const ok = await run(async () => {
            const now = nowISO();
            const p = budgetSchema.parse({
                name: bName.trim(),
                amount: Number(bAmount),
                currency: bCurrency.trim().toUpperCase(),
                period: bPeriod,
                created_at: now,
                updated_at: now,
            });
            await db.budgets.add(p as any);
        }, 'Failed to create the budget.');
        if (ok) {
            setBName('');
            setBAmount('');
            setBCurrency('KES');
            setBPeriod('monthly');
            setOpenBudget(false);
        }
    };

    const toggleInBudget = (budgetId: string, itemId: string, add: boolean) =>
        run(
            () =>
                add
                    ? db.budget_shopping_items.put({
                          budget_id: budgetId,
                          shopping_item_id: itemId,
                      })
                    : db.budget_shopping_items.delete([budgetId, itemId]),
            'Failed to update the budget.'
        );

    const removeBudget = (id: string) => {
        if (!window.confirm('Delete this budget? Your items are kept.')) return;
        return run(
            () =>
                db.transaction(
                    'rw',
                    db.budgets,
                    db.budget_shopping_items,
                    async () => {
                        await db.budget_shopping_items
                            .where('budget_id')
                            .equals(id)
                            .delete();
                        await db.budgets.delete(id);
                    }
                ),
            'Failed to delete the budget.'
        );
    };

    const summary = (b: Budget) => {
        const ids = new Set(
            links
                .filter((l) => l.budget_id === b.id)
                .map((l) => l.shopping_item_id)
        );
        const list = items.filter((i) => ids.has(i.id!));
        const sameCurrency = list.filter(
            (i) => itemEstimate(i).currency === b.currency
        );
        const t = shoppingTotals(sameCurrency).byCurrency[b.currency];
        const planned = t?.estimated ?? 0;
        return {
            count: list.length,
            planned,
            actual: t?.actual ?? 0,
            unknown: t?.unknownCount ?? 0,
            other: list.length - sameCurrency.length,
            remaining: b.amount - planned,
            pct:
                b.amount > 0
                    ? Math.min(100, Math.round((planned / b.amount) * 100))
                    : 0,
        };
    };

    if (loading) {
        return (
            <div className="p-6">
                <p className="text-text-muted">Loading shopping…</p>
            </div>
        );
    }

    const totals = shoppingTotals(items).byCurrency;
    const tab = (v: string) =>
        `px-3 py-1 text-xs rounded-md border ${
            view === v
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border text-text-muted hover:bg-secondary'
        }`;

    return (
        <div className="p-4 sm:p-6 pb-24">
            <div className="mb-6 flex items-center justify-between gap-3">
                <h1 className="font-serif text-text">Shopping</h1>
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => setView('items')}
                        className={tab('items')}
                    >
                        Items
                    </button>
                    <button
                        type="button"
                        onClick={() => setView('budgets')}
                        className={tab('budgets')}
                    >
                        Budgets
                    </button>
                </div>
            </div>

            {error && (
                <p
                    role="alert"
                    className="mb-4 p-3 rounded-xl border border-error/20 bg-error/10 text-error text-sm"
                >
                    {error}
                </p>
            )}

            {view === 'items' ? (
                <>
                    <button
                        type="button"
                        onClick={() => setOpenItem((o) => !o)}
                        className="mb-4 px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
                    >
                        {openItem ? 'Close' : '+ Item'}
                    </button>

                    {openItem && (
                        <form
                            onSubmit={createItem}
                            className="mb-6 p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3"
                        >
                            <input
                                className={inputCls}
                                value={f.name}
                                onChange={set('name')}
                                placeholder="Item name"
                                required
                            />
                            <div className="grid grid-cols-2 gap-3">
                                <input
                                    className={inputCls}
                                    value={f.category}
                                    onChange={set('category')}
                                    placeholder="Category"
                                />
                                <input
                                    className={inputCls}
                                    type="number"
                                    min="1"
                                    value={f.quantity}
                                    onChange={set('quantity')}
                                    aria-label="Quantity"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <select
                                    className={inputCls}
                                    value={f.priority}
                                    onChange={set('priority')}
                                    aria-label="Priority"
                                >
                                    {PRIORITY_ORDER.map((p) => (
                                        <option key={p} value={p}>
                                            {PRIORITY_LABEL[p]}
                                        </option>
                                    ))}
                                </select>
                                <select
                                    className={inputCls}
                                    value={f.status}
                                    onChange={set('status')}
                                    aria-label="Status"
                                >
                                    {Object.keys(STATUS_LABEL).map((s) => (
                                        <option key={s} value={s}>
                                            {STATUS_LABEL[s]}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="grid grid-cols-3 gap-3">
                                <label className="col-span-2 text-[11px] text-text-muted">
                                    Unit price (optional)
                                    <input
                                        className={inputCls}
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={f.unit_price}
                                        onChange={set('unit_price')}
                                    />
                                </label>
                                <label className="text-[11px] text-text-muted">
                                    Currency
                                    <input
                                        className={inputCls}
                                        maxLength={3}
                                        value={f.currency}
                                        onChange={set('currency')}
                                    />
                                </label>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <label className="text-[11px] text-text-muted">
                                    Shipping
                                    <input
                                        className={inputCls}
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={f.shipping}
                                        onChange={set('shipping')}
                                    />
                                </label>
                                <label className="text-[11px] text-text-muted">
                                    Other charges
                                    <input
                                        className={inputCls}
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={f.other}
                                        onChange={set('other')}
                                    />
                                </label>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <label className="text-[11px] text-text-muted">
                                    Needed by
                                    <input
                                        className={inputCls}
                                        type="date"
                                        value={f.needed_by}
                                        onChange={set('needed_by')}
                                    />
                                </label>
                                <label className="text-[11px] text-text-muted">
                                    Seller or shop
                                    <input
                                        className={inputCls}
                                        value={f.seller}
                                        onChange={set('seller')}
                                    />
                                </label>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <select
                                    className={inputCls}
                                    value={f.purchase_type}
                                    onChange={set('purchase_type')}
                                    aria-label="Purchase type"
                                >
                                    <option value="local">Local</option>
                                    <option value="international">
                                        International
                                    </option>
                                    <option value="unknown">Unknown</option>
                                </select>
                                <select
                                    className={inputCls}
                                    value={f.delivery}
                                    onChange={set('delivery')}
                                    aria-label="Delivery"
                                >
                                    <option value="unknown">
                                        Delivery unknown
                                    </option>
                                    <option value="checking">
                                        Checking delivery
                                    </option>
                                    <option value="confirmed">
                                        Delivery confirmed
                                    </option>
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <label className="text-[11px] text-text-muted">
                                    Actual paid
                                    <input
                                        className={inputCls}
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={f.actual}
                                        onChange={set('actual')}
                                    />
                                </label>
                                <label className="text-[11px] text-text-muted">
                                    Purchase date
                                    <input
                                        className={inputCls}
                                        type="date"
                                        value={f.purchase_date}
                                        onChange={set('purchase_date')}
                                    />
                                </label>
                            </div>
                            <p className="text-[11px] text-text-muted">
                                Leave the price empty if you don't know it.
                                Unknown is never counted as zero.
                            </p>
                            <button
                                type="submit"
                                className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors"
                            >
                                Add item
                            </button>
                        </form>
                    )}

                    <h2 className="font-serif text-lg text-text mb-2">
                        Estimated totals
                    </h2>
                    {Object.keys(totals).length === 0 ? (
                        <p className="mb-6 text-text-muted">No items yet.</p>
                    ) : (
                        <div className="mb-6 space-y-1">
                            {Object.entries(totals).map(([cur, t]) => (
                                <div
                                    key={cur}
                                    className="flex justify-between px-3 py-2 rounded-xl border border-border bg-surface"
                                >
                                    <span className="text-text">{cur}</span>
                                    <span className="text-text font-medium">
                                        {t.estimated}
                                        {t.unknownCount > 0
                                            ? ` + ${t.unknownCount} unknown`
                                            : ''}
                                    </span>
                                </div>
                            ))}
                            <p className="text-[11px] text-text-muted">
                                Different currencies are never added together.
                            </p>
                        </div>
                    )}

                    <h2 className="font-serif text-lg text-text mb-3">
                        Your list
                    </h2>
                    {items.length === 0 ? (
                        <p className="text-text-muted">Nothing here yet.</p>
                    ) : (
                        <ul className="space-y-2">
                            {items.map((it) => {
                                const est = itemEstimate(it);
                                return (
                                    <li
                                        key={it.id}
                                        className="p-3 rounded-2xl border border-border bg-surface"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="text-text font-medium truncate">
                                                    {it.name}
                                                </p>
                                                <p className="text-[11px] text-text-muted truncate">
                                                    {it.category
                                                        ? `${it.category} · `
                                                        : ''}
                                                    qty {it.quantity}
                                                </p>
                                                <p className="text-xs text-text-muted mt-1">
                                                    {est.amount != null
                                                        ? `Est. ${est.currency} ${est.amount}`
                                                        : 'Price unknown'}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0">
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-[10px] ${PRIORITY_CLS[it.priority]}`}
                                                >
                                                    {
                                                        PRIORITY_LABEL[
                                                            it.priority
                                                        ]
                                                    }
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        removeItem(it.id!)
                                                    }
                                                    className="px-2 text-error hover:bg-error/10 rounded-md"
                                                    aria-label="Delete"
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        </div>
                                        <div className="mt-2 flex flex-wrap gap-1">
                                            {(
                                                Object.keys(
                                                    STATUS_LABEL
                                                ) as ShoppingItem['status'][]
                                            ).map((s) => (
                                                <button
                                                    key={s}
                                                    type="button"
                                                    onClick={() =>
                                                        setStatus(it.id!, s)
                                                    }
                                                    aria-pressed={
                                                        it.status === s
                                                    }
                                                    className={`px-2 py-1 text-[11px] rounded-md border ${
                                                        it.status === s
                                                            ? 'border-primary bg-primary/10 text-primary'
                                                            : 'border-border text-text-muted hover:bg-secondary'
                                                    }`}
                                                >
                                                    {STATUS_LABEL[s]}
                                                </button>
                                            ))}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </>
            ) : (
                <>
                    <button
                        type="button"
                        onClick={() => setOpenBudget((o) => !o)}
                        className="mb-4 px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
                    >
                        {openBudget ? 'Close' : '+ Budget'}
                    </button>

                    {openBudget && (
                        <form
                            onSubmit={createBudget}
                            className="mb-6 p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3"
                        >
                            <input
                                className={inputCls}
                                value={bName}
                                onChange={(e) => setBName(e.target.value)}
                                placeholder="Budget name, e.g. December shopping"
                                required
                            />
                            <div className="grid grid-cols-3 gap-3">
                                <label className="col-span-2 text-[11px] text-text-muted">
                                    Amount
                                    <input
                                        className={inputCls}
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={bAmount}
                                        onChange={(e) =>
                                            setBAmount(e.target.value)
                                        }
                                        required
                                    />
                                </label>
                                <label className="text-[11px] text-text-muted">
                                    Currency
                                    <input
                                        className={inputCls}
                                        maxLength={3}
                                        value={bCurrency}
                                        onChange={(e) =>
                                            setBCurrency(e.target.value)
                                        }
                                    />
                                </label>
                            </div>
                            <select
                                className={inputCls}
                                value={bPeriod}
                                onChange={(e) =>
                                    setBPeriod(
                                        e.target.value as Budget['period']
                                    )
                                }
                                aria-label="Period"
                            >
                                <option value="none">No period</option>
                                <option value="weekly">Weekly</option>
                                <option value="monthly">Monthly</option>
                                <option value="yearly">Yearly</option>
                            </select>
                            <button
                                type="submit"
                                className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors"
                            >
                                Create budget
                            </button>
                        </form>
                    )}

                    {budgets.length === 0 ? (
                        <p className="text-text-muted">No budgets yet.</p>
                    ) : (
                        <div className="space-y-4">
                            {budgets.map((b) => {
                                const s = summary(b);
                                return (
                                    <div
                                        key={b.id}
                                        className="p-4 rounded-2xl border border-border bg-surface"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <h2 className="font-serif text-text truncate">
                                                    {b.name}
                                                </h2>
                                                <p className="text-[11px] text-text-muted">
                                                    {b.currency} ·{' '}
                                                    {b.period === 'none'
                                                        ? 'no period'
                                                        : b.period}{' '}
                                                    · {s.count} item
                                                    {s.count === 1 ? '' : 's'}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    removeBudget(b.id!)
                                                }
                                                className="px-2 text-error hover:bg-error/10 rounded-md"
                                                aria-label="Delete budget"
                                            >
                                                ×
                                            </button>
                                        </div>

                                        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                                            <div className="rounded-xl bg-secondary/40 p-2">
                                                <p className="text-[10px] text-text-muted">
                                                    Budget
                                                </p>
                                                <p className="text-sm font-medium text-text">
                                                    {b.amount}
                                                </p>
                                            </div>
                                            <div className="rounded-xl bg-secondary/40 p-2">
                                                <p className="text-[10px] text-text-muted">
                                                    Planned
                                                </p>
                                                <p className="text-sm font-medium text-text">
                                                    {s.planned}
                                                </p>
                                            </div>
                                            <div className="rounded-xl bg-secondary/40 p-2">
                                                <p className="text-[10px] text-text-muted">
                                                    Remaining
                                                </p>
                                                <p
                                                    className={`text-sm font-medium ${s.remaining < 0 ? 'text-error' : 'text-text'}`}
                                                >
                                                    {s.remaining}
                                                </p>
                                            </div>
                                        </div>

                                        <div
                                            className="mt-3 h-2 w-full rounded-full bg-secondary"
                                            role="progressbar"
                                            aria-valuenow={s.pct}
                                            aria-valuemin={0}
                                            aria-valuemax={100}
                                        >
                                            <div
                                                className="h-2 rounded-full bg-primary"
                                                style={{ width: `${s.pct}%` }}
                                            />
                                        </div>

                                        <p className="mt-2 text-[11px] text-text-muted">
                                            Remaining = budget minus planned
                                            estimates. Actual paid so far:{' '}
                                            {s.actual}.
                                        </p>
                                        {s.unknown > 0 && (
                                            <p className="text-[11px] text-warning">
                                                {s.unknown} item
                                                {s.unknown === 1 ? '' : 's'}{' '}
                                                with an unknown price not
                                                counted.
                                            </p>
                                        )}
                                        {s.other > 0 && (
                                            <p className="text-[11px] text-warning">
                                                {s.other} item
                                                {s.other === 1
                                                    ? ' is'
                                                    : 's are'}{' '}
                                                in another currency and not
                                                counted.
                                            </p>
                                        )}

                                        <h3 className="mt-4 mb-2 text-sm text-text-muted">
                                            Choose items for this budget
                                        </h3>
                                        {items.length === 0 ? (
                                            <p className="text-[11px] text-text-muted">
                                                Add shopping items first.
                                            </p>
                                        ) : (
                                            <ul className="space-y-1">
                                                {items.map((it) => {
                                                    const inBudget = links.some(
                                                        (l) =>
                                                            l.budget_id ===
                                                                b.id &&
                                                            l.shopping_item_id ===
                                                                it.id
                                                    );
                                                    const est =
                                                        itemEstimate(it);
                                                    return (
                                                        <li
                                                            key={it.id}
                                                            className="flex items-center gap-2 p-2 rounded-xl border border-border/60"
                                                        >
                                                            <div className="min-w-0 flex-1">
                                                                <p className="text-sm text-text truncate">
                                                                    {it.name}
                                                                </p>
                                                                <p className="text-[10px] text-text-muted">
                                                                    {est.amount !=
                                                                    null
                                                                        ? `${est.currency} ${est.amount}`
                                                                        : 'price unknown'}
                                                                </p>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    toggleInBudget(
                                                                        b.id!,
                                                                        it.id!,
                                                                        !inBudget
                                                                    )
                                                                }
                                                                aria-pressed={
                                                                    inBudget
                                                                }
                                                                className={`px-2 py-1 text-xs rounded-md border ${
                                                                    inBudget
                                                                        ? 'border-primary bg-primary/10 text-primary'
                                                                        : 'border-border text-text-muted hover:bg-secondary'
                                                                }`}
                                                            >
                                                                {inBudget
                                                                    ? 'In budget ✓'
                                                                    : 'Add'}
                                                            </button>
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}