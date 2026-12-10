import { useState, useEffect, useCallback } from "react";
import { db, todayISO } from "@/db/database";
import { shoppingItemSchema, budgetSchema } from "@/lib/schemas";
import { itemEstimate, shoppingTotals } from "@/lib/calculations";
import { z } from "zod";

type ShoppingItem = {
  id?: number;
  name: string;
  category?: string | null;
  quantity: number;
  priority: "essential" | "important" | "nice_to_have" | "someday";
  needed_by_date?: string | null;
  status: "considering" | "planned" | "purchased" | "cancelled";
  seller_source?: string | null;
  unit_price?: number | null;
  currency?: string | null;
  price_recorded_date?: string | null;
  shipping_charges?: number | null;
  other_charges?: number | null;
  purchase_type: "local" | "international" | "unknown";
  delivery_availability: "unknown" | "checking" | "confirmed";
  actual_amount_paid?: number | null;
  purchase_date?: string | null;
  capture_item_id?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
};

type Budget = {
  id?: number;
  name: string;
  amount: number;
  currency: string;
  period: "none" | "weekly" | "monthly" | "yearly";
  start_date?: string | null;
  end_date?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

type BudgetItem = { budget_id: number; shopping_item_id: number };

const PRIORITY_LABEL: Record<string, string> = {
  essential: "Essential",
  important: "Important",
  nice_to_have: "Nice to have",
  someday: "Someday",
};

const STATUS_LABEL: Record<string, string> = {
  considering: "Considering",
  planned: "Planned",
  purchased: "Purchased",
  cancelled: "Cancelled",
};

export function ShoppingPage() {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [budgetItems, setBudgetItems] = useState<BudgetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"items" | "budgets">("items");

  /* item creation */
  const [openCreate, setOpenCreate] = useState(false);
  const [sName, setSName] = useState("");
  const [sCategory, setSCategory] = useState("");
  const [sQuantity, setSQuantity] = useState("1");
  const [sPriority, setSPriority] = useState<ShoppingItem["priority"]>("essential");
  const [sNeededBy, setSNeededBy] = useState("");
  const [sStatus, setSStatus] = useState<ShoppingItem["status"]>("considering");
  const [sSeller, setSSeller] = useState("");
  const [sUnitPrice, setSUnitPrice] = useState("");
  const [sCurrency, setSCurrency] = useState("KES");
  const [sShipping, setSShipping] = useState("");
  const [sOther, setSOther] = useState("");
  const [sPurchaseType, setSPurchaseType] = useState<ShoppingItem["purchase_type"]>("local");
  const [sDelivery, setSDelivery] = useState<ShoppingItem["delivery_availability"]>("unknown");
  const [sActual, setSActual] = useState("");
  const [sPurchaseDate, setSPurchaseDate] = useState("");

  /* budget creation */
  const [openCreateBudget, setOpenCreateBudget] = useState(false);
  const [budName, setBudName] = useState("");
  const [budAmount, setBudAmount] = useState("");
  const [budCurrency, setBudCurrency] = useState("KES");
  const [budPeriod, setBudPeriod] = useState<Budget["period"]>("monthly");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [its, buds, bis] = await Promise.all([
        db.shopping_items.orderBy("updated_at").reverse().toArray(),
        db.budgets.orderBy("created_at").reverse().toArray(),
        db.budget_items.toArray(),
      ]);
      setItems(its as ShoppingItem[]);
      setBudgets(buds as Budget[]);
      setBudgetItems(bis as BudgetItem[]);
    } catch (e) {
      setError("Failed to load shopping data.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const createItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sName.trim()) return;
    try {
      const parsed = shoppingItemSchema.parse({
        name: sName.trim(),
        category: sCategory.trim() || undefined,
        quantity: Number(sQuantity) || 1,
        priority: sPriority,
        needed_by_date: sNeededBy || undefined,
        status: sStatus,
        seller_source: sSeller.trim() || undefined,
        unit_price: sUnitPrice ? Number(sUnitPrice) : undefined,
        currency: sCurrency.trim() || undefined,
        price_recorded_date: sUnitPrice ? todayISO : undefined,
        shipping_charges: sShipping ? Number(sShipping) : undefined,
        other_charges: sOther ? Number(sOther) : undefined,
        purchase_type: sPurchaseType,
        delivery_availability: sDelivery,
        actual_amount_paid: sActual ? Number(sActual) : undefined,
        purchase_date: sPurchaseDate || undefined,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await db.shopping_items.add(parsed as any);
      setOpenCreate(false);
      setSName(""); setSCategory(""); setSQuantity("1"); setSNeededBy(""); setSSeller("");
      setSUnitPrice(""); setSCurrency("KES"); setSShipping(""); setSOther("");
      setSActual(""); setSPurchaseDate("");
      await loadData();
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid item");
      } else {
        setError("Failed to create item.");
      }
    }
  };

  const updateItemStatus = async (id: number, status: ShoppingItem["status"]) => {
    try {
      await db.shopping_items.update(id, { status, updated_at: new Date().toISOString() });
      await loadData();
    } catch (e) {
      setError("Failed to update item.");
    }
  };

  const deleteItem = async (id: number) => {
    if (!window.confirm("Remove this shopping item?")) return;
    try {
      await db.shopping_items.delete(id);
      await loadData();
    } catch (e) {
      setError("Failed to remove item.");
    }
  };

  const createBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!budName.trim()) return;
    try {
      const parsed = budgetSchema.parse({
        name: budName.trim(),
        amount: Number(budAmount) || 0,
        currency: budCurrency.trim(),
        period: budPeriod,
        start_date: undefined,
        end_date: undefined,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await db.budgets.add(parsed as any);
      setOpenCreateBudget(false);
      setBudName(""); setBudAmount(""); setBudCurrency("KES"); setBudPeriod("monthly");
      await loadData();
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid budget");
      } else {
        setError("Failed to create budget.");
      }
    }
  };

  const toggleBudgetItem = async (budgetId: number, itemId: number, checked: boolean) => {
    try {
      if (checked) {
        await db.budget_items.add({ budget_id: budgetId, shopping_item_id: itemId });
      } else {
        await db.budget_items.where({ budget_id: budgetId, shopping_item_id: itemId }).delete();
      }
      await loadData();
    } catch (e) {
      // ignore duplicate membership errors
      await loadData();
    }
  };

  const deleteBudget = async (id: number) => {
    if (!window.confirm("Delete this budget?")) return;
    try {
      await db.budget_items.where("budget_id").equals(id).delete();
      await db.budgets.delete(id);
      await loadData();
    } catch (e) {
      setError("Failed to delete budget.");
    }
  };

  /* ---------- calculations ---------- */
  const totalsByCurrency = shoppingTotals(items).byCurrency;

  const budgetSummary = (budget: Budget) => {
    const memberships = budgetItems.filter((b) => b.budget_id === budget.id);
    const budgetItemsList = memberships.map((m) => items.find((i) => i.id === m.shopping_item_id)).filter(Boolean) as ShoppingItem[];
    const itemTotals = shoppingTotals(budgetItemsList);
    const budgetCurrencyTotal = itemTotals.byCurrency[budget.currency]?.estimated ?? 0;
    const remaining = budget.amount - budgetCurrencyTotal;
    const spentPct = budget.amount > 0 ? Math.min(100, Math.max(0, Math.round((budgetCurrencyTotal / budget.amount) * 100))) : 0;
    return {
      items: budgetItemsList,
      plannedTotal: budgetCurrencyTotal,
      remaining,
      spentPct,
      unknownCount: itemTotals.byCurrency[budget.currency]?.unknownCount ?? 0,
    };
  };

  if (loading) {
    return <div className="p-6"><p className="text-text-muted">Loading shopping&hellip;</p></div>;
  }

  return (
    <div className="p-4 sm:p-6 pb-24">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="font-serif text-text">Shopping &amp; budgets</h1>
        <div className="flex gap-2">
          <button
            onClick={() => setView("items")}
            className={`px-3 py-1 text-xs rounded-md border ${view === "items" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:bg-secondary"}`}
          >
            Items
          </button>
          <button
            onClick={() => setView("budgets")}
            className={`px-3 py-1 text-xs rounded-md border ${view === "budgets" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:bg-secondary"}`}
          >
            Budgets
          </button>
        </div>
      </div>
      {error && <div className="mb-4 p-3 rounded-lg border border-error/20 bg-error/10 text-error text-sm">{error}</div>}

      {view === "items" ? (
        <>
          <div className="mb-4 flex items-end gap-2">
            <button
              onClick={() => setOpenCreate(true)}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
            >
              + Item
            </button>
            <button
              onClick={() => setOpenCreateBudget(true)}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs border border-border text-text rounded-lg hover:bg-secondary transition-colors"
            >
              + Budget
            </button>
          </div>

          <div className="mb-6">
            <h2 className="font-serif text-lg text-text mb-2">Estimated totals by currency</h2>
            {Object.keys(totalsByCurrency).length === 0 ? (
              <p className="text-text-muted">No items yet.</p>
            ) : (
              <div className="space-y-1">
                {Object.entries(totalsByCurrency).map(([currency, t]) => (
                  <div key={currency} className="flex justify-between px-3 py-2 rounded-lg border border-border bg-surface">
                    <span className="text-text">{currency}</span>
                    <span className="text-text font-medium">
                      {t.unknownCount > 0 ? `~${t.estimated} + ${t.unknownCount} unknown-price item${t.unknownCount !== 1 ? "s" : ""}` : t.estimated}
                    </span>
                  </div>
                ))}
                <p className="text-[10px] text-text-muted mt-1">Unknown prices are not counted as zero. Different currencies are not summed.</p>
              </div>
            )}
          </div>

          <h2 className="font-serif text-lg text-text mb-3">Items</h2>
          {items.length === 0 ? (
            <p className="text-text-muted">No shopping items yet.</p>
          ) : (
            <ul className="space-y-1">
              {items.map((it) => {
                const est = itemEstimate(it);
                return (
                  <li key={it.id} className="p-3 rounded-lg border border-border bg-surface flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-text font-medium truncate">{it.name}</p>
                      <p className="text-[11px] text-text-muted truncate">
                        {it.category ?? ""} &middot; qty {it.quantity} &middot; {PRIORITY_LABEL[it.priority]} &middot; {STATUS_LABEL[it.status]}
                      </p>
                      {est.amount != null ? (
                        <p className="text-xs text-text-muted">Est. {it.currency ?? ""} {est.amount}</p>
                      ) : (
                        <p className="text-xs text-warning">Price unknown &mdash; not counted as free</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      {(["considering", "planned", "purchased", "cancelled"] as const).map((st) => (
                        <button
                          key={st}
                          onClick={() => {
                            if (it.id != null) updateItemStatus(it.id, st);
                          }}
                          className={`px-2 py-1 text-xs rounded-md border ${
                            it.status === st
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border text-text-muted hover:bg-secondary"
                          }`}
                        >
                          {STATUS_LABEL[st]}
                        </button>
                      ))}
                      <button
                        onClick={() => {
                          if (it.id != null) deleteItem(it.id);
                        }}
                        className="p-1.5 text-error hover:bg-error/10 rounded-md"
                        aria-label="Delete"
                      >
                        &times;
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {openCreate && (
            <div className="mt-6 p-4 rounded-lg border border-border bg-surface shadow-sm">
              <form onSubmit={createItem} className="space-y-3">
                <label className="block text-xs font-medium text-text-muted">Item name</label>
                <input
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  value={sName} onChange={(e) => setSName(e.target.value)} placeholder="e.g. Loose-leaf tea" required
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    value={sCategory} onChange={(e) => setSCategory(e.target.value)} placeholder="Category"
                  />
                  <input
                    className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    type="number" value={sQuantity} onChange={(e) => setSQuantity(e.target.value)} placeholder="1"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                    value={sPriority}
                    onChange={(e) => setSPriority(e.target.value as ShoppingItem["priority"])}
                  >
                    {["essential","important","nice_to_have","someday"].map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
                  </select>
                  <select
                    className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                    value={sStatus}
                    onChange={(e) => setSStatus(e.target.value as ShoppingItem["status"])}
                  >
                    {["considering","planned","purchased","cancelled"].map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="text-xs font-medium text-text-muted">Unit price</label>
                  <input
                    className="px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    type="number" value={sUnitPrice} onChange={(e) => setSUnitPrice(e.target.value)}
                  />
                  <label className="text-xs font-medium text-text-muted">Currency</label>
                  <input
                    className="w-20 px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    value={sCurrency} onChange={(e) => setSCurrency(e.target.value)}
                  />
                  <label className="text-xs font-medium text-text-muted">Needed by</label>
                  <input
                    className="px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    type="date" value={sNeededBy} onChange={(e) => setSNeededBy(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-text-muted">Shipping / other</label>
                  <div className="flex gap-2">
                    <input className="flex-1 px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none" type="number" value={sShipping} onChange={(e)=>setSShipping(e.target.value)} />
                    <input className="flex-1 px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none" type="number" value={sOther} onChange={(e)=>setSOther(e.target.value)} />
                  </div>
                  <label className="text-xs font-medium text-text-muted">Actual paid</label>
                  <div className="flex gap-2">
                    <input className="flex-1 px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none" type="number" value={sActual} onChange={(e)=>setSActual(e.target.value)} />
                    <input className="flex-1 px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none" type="date" value={sPurchaseDate} onChange={(e)=>setSPurchaseDate(e.target.value)} />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-text-muted">Purchase type</label>
                  <select className="w-full px-3 py-2 border border-border rounded-lg bg-surface" value={sPurchaseType} onChange={(e)=>setSPurchaseType(e.target.value as ShoppingItem["purchase_type"])}>
                    {["local","international","unknown"].map((t)=>(<option key={t} value={t}>{t}</option>))}
                  </select>
                  <label className="text-xs font-medium text-text-muted">Delivery</label>
                  <select className="w-full px-3 py-2 border border-border rounded-lg bg-surface" value={sDelivery} onChange={(e)=>setSDelivery(e.target.value as ShoppingItem["delivery_availability"])}>
                    {["unknown","checking","confirmed"].map((d)=>(<option key={d} value={d}>{d}</option>))}
                  </select>
                </div>
                <p className="text-[10px] text-text-muted">Unknown prices are not zero. Different currencies are not summed without manual conversion.</p>
                <button type="submit" className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors">Add item</button>
              </form>
            </div>
          )}
        </>
      ) : (
        <>
          <h2 className="font-serif text-lg text-text mb-4">Budgets</h2>
          {budgets.length === 0 ? (
            <p className="text-text-muted">No budgets yet.</p>
          ) : (
            <div className="space-y-3">
              {budgets.map((budget) => {
                const summary = budgetSummary(budget);
                return (
                  <div key={budget.id ?? budget.name} className="p-4 rounded-lg border border-border bg-surface">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <h2 className="font-serif text-text">{budget.name}</h2>
                        <p className="text-[11px] text-text-muted">{budget.currency} &middot; {budget.period} &middot; {summary.items.length} item{summary.items.length !== 1 ? "s" : ""}</p>
                      </div>
                      <button
                        onClick={() => {
                          if (budget.id != null) deleteBudget(budget.id);
                        }}
                        className="p-1.5 text-error hover:bg-error/10 rounded-md"
                        aria-label="Delete budget"
                      >
                        &times;
                      </button>
                    </div>
                    <div className="flex items-end gap-2 mb-3">
                      <span className="text-lg font-medium text-text">{budget.amount}</span>
                      <span className="text-xs text-text-muted">planned {summary.plannedTotal}</span>
                      <span className="text-xs text-text-muted">remaining {summary.remaining}</span>
                      {summary.unknownCount > 0 && <span className="text-xs text-warning">{summary.unknownCount} unknown-price item{summary.unknownCount !== 1 ? "s" : ""}</span>}
                    </div>
                    <div className="w-full bg-secondary/20 rounded-lg h-2">
                      <div className="bg-primary h-2 rounded-lg" style={{ width: `${summary.spentPct}%` }}></div>
                    </div>
                    <ul className="mt-3 space-y-1">
                      {summary.items.map((it) => {
                        const est = itemEstimate(it);
                        const itemId = it.id;
                        if (itemId == null || budget.id == null) return null;
                        const inBudget = budgetItems.some((b) => b.budget_id === budget.id && b.shopping_item_id === itemId);
                        return (
                          <li key={itemId} className="flex items-center justify-between p-2 rounded-lg border border-border/50 bg-surface/50">
                            <div className="flex-1 min-w-0">
                              <p className="text-text text-sm truncate">{it.name}</p>
                              <p className="text-[10px] text-text-muted">{est.amount != null ? `${it.currency} ${est.amount}` : "price unknown"}</p>
                            </div>
                            <button
                              onClick={() => toggleBudgetItem(budget.id as number, itemId, !inBudget)}
                              className="w-5 h-5 rounded-full border flex-shrink-0 shrink-0"
                              aria-label={inBudget ? "Remove from budget" : "Add to budget"}
                            >
                              {inBudget ? "✓" : "+"}
                            </button>
                          </li>
                        );
                      })}
                      {summary.items.length === 0 && <p className="text-[11px] text-text-muted">No items in this budget yet.</p>}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}

          {openCreateBudget && (
            <div className="mt-6 p-4 rounded-lg border border-border bg-surface shadow-sm">
              <form onSubmit={createBudget} className="space-y-3">
                <label className="block text-xs font-medium text-text-muted">Budget name</label>
                <input
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  value={budName} onChange={(e) => setBudName(e.target.value)} placeholder="e.g. Monthly groceries" required
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="text-xs font-medium text-text-muted">Amount</label>
                  <input
                    className="px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    type="number" value={budAmount} onChange={(e) => setBudAmount(e.target.value)}
                  />
                  <label className="text-xs font-medium text-text-muted">Currency</label>
                  <input
                    className="px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    value={budCurrency} onChange={(e) => setBudCurrency(e.target.value)}
                  />
                  <label className="text-xs font-medium text-text-muted">Period</label>
                  <select
                    className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
                    value={budPeriod}
                    onChange={(e) => setBudPeriod(e.target.value as Budget["period"])}
                  >
                    <option value="none">None</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
                <p className="text-[10px] text-text-muted">A budget holds items in a single currency. Don't mix currencies without manual conversion.</p>
                <button type="submit" className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors">Create budget</button>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}
