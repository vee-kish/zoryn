import { describe, it, expect } from "vitest"
import {
  isHabitDueOn,
  evaluateHabitDay,
  habitConsistency,
  shoppingTotals,
  itemEstimate,
  dedupAccomplishments,
} from "@/lib/calculations"

const baseHabit = (overrides: any = {}) => ({
  id: 1,
  name: "Walk",
  direction: "build",
  schedule_type: "daily" as const,
  tracking_method: "yes_no" as const,
  target: 1,
  state: "active" as const,
  weekdays: null,
  times_per_week: null,
  ...overrides,
})

describe("habit schedule / target calculations", () => {
  it("daily habit is due every day", () => {
    expect(isHabitDueOn(baseHabit({ schedule_type: "daily" }), "2026-01-05")).toBe(true)
  })

  it("weekdays habit is due only on selected weekdays", () => {
    const mon = new Date("2026-01-05T00:00:00").getDay() // Monday = 1
    const sat = new Date("2026-01-10T00:00:00").getDay() // Saturday = 6
    const h = baseHabit({ schedule_type: "weekdays", weekdays: [1] })
    expect(isHabitDueOn(h, "2026-01-05")).toBe(mon === 1) // Monday selected
    expect(isHabitDueOn(h, "2026-01-10")).toBe(sat === 1) // Saturday not selected
  })

  it("paused habit is never due", () => {
    expect(isHabitDueOn(baseHabit({ state: "paused" }), "2026-01-05")).toBe(false)
  })

  it("evaluateHabitDay: unrecorded due day -> successful null", () => {
    const r = evaluateHabitDay(baseHabit(), "2026-01-05", null)
    expect(r.due).toBe(true)
    expect(r.recorded).toBe(false)
    expect(r.successful).toBeNull()
  })

  it("evaluateHabitDay: successful check-in", () => {
    const r = evaluateHabitDay(baseHabit(), "2026-01-05", { value: 1, result: "successful" })
    expect(r.successful).toBe(true)
  })

  it("evaluateHabitDay: unsuccessful check-in", () => {
    const r = evaluateHabitDay(baseHabit(), "2026-01-05", { value: 0, result: "unsuccessful" })
    expect(r.successful).toBe(false)
  })

  it("habitConsistency excludes future days", () => {
    const h = baseHabit()
    const logs = [
      { date: "2026-01-01", result: "successful" },
      { date: "2026-01-02", result: "successful" },
      { date: "2099-01-01", result: "successful" }, // future, ignored
    ]
    const dates = ["2026-01-01", "2026-01-02", "2026-01-03", "2099-01-01"]
    const res = habitConsistency(h, logs, dates)
    expect(res.due).toBe(3)
    expect(res.completed).toBe(2)
    expect(res.consistency).toBe(Math.round((2 / 3) * 100))
  })
})

describe("shopping totals and currency rules", () => {
  it("itemEstimate computes qty * unit price + shipping", () => {
    const r = itemEstimate({
      name: "Tea",
      quantity: 2,
      unit_price: 150,
      currency: "KES",
      shipping_charges: 20,
      other_charges: 10,
      purchase_type: "local" as const,
      delivery_availability: "unknown" as const,
      status: "planned" as const,
      priority: "essential" as const,
    })
    expect(r.amount).toBe(2 * 150 + 20 + 10) // 330
    expect(r.currency).toBe("KES")
  })

  it("unknown unit price returns null (not zero)", () => {
    const r = itemEstimate({
      name: "Widget",
      quantity: 1,
      unit_price: null,
      currency: "KES",
      shipping_charges: 0,
      other_charges: 0,
      purchase_type: "unknown" as const,
      delivery_availability: "unknown" as const,
      status: "considering" as const,
      priority: "someday" as const,
    })
    expect(r.amount).toBeNull()
    expect(r.currency).toBe("KES")
  })

  it("shoppingTotals separates currencies and does not sum mixed currencies", () => {
    const items = [
      { name: "A", quantity: 1, unit_price: 100, currency: "KES", shipping_charges: 0, other_charges: 0, purchase_type: "local" as const, delivery_availability: "unknown" as const, status: "planned" as const, priority: "essential" as const },
      { name: "B", quantity: 1, unit_price: 50, currency: "USD", shipping_charges: 0, other_charges: 0, purchase_type: "international" as const, delivery_availability: "unknown" as const, status: "planned" as const, priority: "essential" as const },
      { name: "C", quantity: 1, unit_price: null, currency: "KES", shipping_charges: 0, other_charges: 0, purchase_type: "unknown" as const, delivery_availability: "unknown" as const, status: "considering" as const, priority: "someday" as const },
    ]
    const t = shoppingTotals(items)
    expect(t.currencies).toContain("KES")
    expect(t.currencies).toContain("USD")
    expect(t.byCurrency["KES"].estimated).toBe(100)
    expect(t.byCurrency["USD"].estimated).toBe(50)
    expect(t.byCurrency["KES"].unknownCount).toBe(1)
    // Mixed currencies must not be summed without explicit conversion
    expect(Object.keys(t.byCurrency).length).toBe(2)
  })
})

describe("accomplishment dedup", () => {
  it("removes duplicates by description + date + goal/task", () => {
    const list = [
      { id: 1, description: "Walked", date: "2026-01-01", goal_id: 1, task_id: null },
      { id: 2, description: "Walked", date: "2026-01-01", goal_id: 1, task_id: null }, // duplicate
      { id: 3, description: "Walked", date: "2026-01-02", goal_id: 1, task_id: null }, // diff date
      { id: 4, description: "Walked", date: "2026-01-01", goal_id: null, task_id: 5 }, // diff task
    ]
    const deduped = dedupAccomplishments(list as any)
    expect(deduped.length).toBe(3)
    const ids = deduped.map((a) => a.id)
    expect(ids).toContain(1)
    expect(ids).not.toContain(2) // duplicate removed
    expect(ids).toContain(3)
    expect(ids).toContain(4)
  })
})

