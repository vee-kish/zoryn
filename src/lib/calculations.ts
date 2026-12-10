import { localDateString, type HabitDefinition, type ShoppingItem, type Accomplishment } from "@/db/database"

/* ---------- Habit schedule / target calculations ---------- */

/** Is this habit scheduled (due) on the given local date? */
export function isHabitDueOn(habit: HabitDefinition, date: string): boolean {
  if (habit.state !== "active") return false
  const d = new Date(date + "T00:00:00")
  const weekday = d.getDay() // 0=Sun .. 6=Sat

  if (habit.schedule_type === "daily") return true
  if (habit.schedule_type === "weekdays") {
    return Boolean(habit.weekdays?.includes(weekday))
  }
  if (habit.schedule_type === "times_per_week") {
    // Due on days within the week window; simplified: treat as due every day
    // within the week, user decides which days to check in.
    return true
  }
  return false
}

/** Result semantics for a single check-in. */
export type CheckinEvaluation = {
  due: boolean
  recorded: boolean
  successful: boolean | null // null when unrecorded/not scheduled
}

/** Evaluate a habit for a date based on its log. */
export function evaluateHabitDay(
  habit: HabitDefinition,
  date: string,
  log: { value: number; result: string } | null,
): CheckinEvaluation {
  const due = isHabitDueOn(habit, date)
  if (!due) return { due: false, recorded: false, successful: null }
  if (!log) return { due: true, recorded: false, successful: null }

  const successful =
    log.result === "successful"
      ? true
      : log.result === "unsuccessful"
        ? false
        : null // skipped / not_scheduled / paused / unrecorded
  return { due: true, recorded: true, successful }
}

/** Consistency: completed / due over a date range (excludes future days). */
export function habitConsistency(
  habit: HabitDefinition,
  logs: Array<{ date: string; result: string }>,
  dates: string[],
): { due: number; completed: number; consistency: number } {
  const today = localDateString(new Date())
  const pastDates = dates.filter((d) => d <= today)
  let due = 0
  let completed = 0
  for (const d of pastDates) {
    if (!isHabitDueOn(habit, d)) continue
    due += 1
    const log = logs.find((l) => l.date === d)
    if (log && log.result === "successful") completed += 1
  }
  return {
    due,
    completed,
    consistency: due === 0 ? 0 : Math.round((completed / due) * 100),
  }
}

/* ---------- Shopping totals and currency rules ---------- */

/** Estimated total for one item: qty * unit price + shipping + other (price known). */
export function itemEstimate(item: ShoppingItem): { amount: number | null; currency: string } {
  const currency = item.currency || "KES"
  const unit = item.unit_price ?? null
  const qty = item.quantity ?? 1
  const shipping = item.shipping_charges ?? 0
  const other = item.other_charges ?? 0
  if (unit === null) return { amount: null, currency } // unknown price is NOT zero
  return { amount: unit * qty + shipping + other, currency }
}

/** Group estimated totals by currency; unknown prices reported separately, never summed as zero. */
export function shoppingTotals(items: ShoppingItem[]) {
  const byCurrency: Record<string, { estimated: number; actual: number; unknownCount: number }> = {}
  for (const item of items) {
    const { amount, currency } = itemEstimate(item)
    if (!byCurrency[currency]) {
      byCurrency[currency] = { estimated: 0, actual: 0, unknownCount: 0 }
    }
    if (amount === null) {
      byCurrency[currency].unknownCount += 1
    } else {
      byCurrency[currency].estimated += amount
    }
    const actual = item.actual_amount_paid ?? null
    if (actual !== null) {
      byCurrency[currency].actual += actual
    }
  }
  return { byCurrency, currencies: Object.keys(byCurrency) }
}

/* ---------- Accomplishment dedup ---------- */

/** Remove duplicate accomplishments: same description + date + goal/task. */
export function dedupAccomplishments(list: Accomplishment[]): Accomplishment[] {
  const seen = new Set<string>()
  return list.filter((a) => {
    const key = `${a.description}|${a.date}|${a.goal_id ?? ""}|${a.task_id ?? ""}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

