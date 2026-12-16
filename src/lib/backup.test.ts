import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { ZorynDB } from "@/db/database"
import { exportSnapshot, validateSnapshot, importSnapshot } from "@/lib/backup"

function makeTestDb() {
  return new ZorynDB(`ZorynBackupTest-${Math.random().toString(36).slice(2)}`)
}

describe("backup validation and round-trip restoration", () => {
  let db: ReturnType<typeof makeTestDb>

  beforeEach(() => {
    db = makeTestDb()
  })

  afterEach(async () => {
    await db.close()
  })

  it("validateSnapshot accepts a valid v1 snapshot", () => {
    const text = JSON.stringify({
      version: 1,
      exported_at: "2026-01-01T00:00:00.000Z",
      data: {
        life_areas: [],
        goals: [{ id: 1, title: "Run a marathon", status: "active", priority: "medium", progress_method: "task_based" }],
        milestones: [],
        tasks: [{ id: 1, title: "Buy shoes", priority: "medium", status: "inbox", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" }],
        habit_definitions: [],
        habit_logs: [],
        accomplishments: [],
        notes: [],
        capture_items: [],
        capture_item_boards: [],
        boards: [],
        shopping_items: [],
        budgets: [],
        budget_items: [],
        attachments: [],
      },
    })
    const v = validateSnapshot(text)
    expect(v.valid).toBe(true)
    expect(v.errors.length).toBe(0)
    expect(v.counts["goals"]).toBe(1)
    expect(v.counts["tasks"]).toBe(1)
  })

  it("validateSnapshot rejects invalid JSON", () => {
    const v = validateSnapshot("{ not valid json")
    expect(v.valid).toBe(false)
    expect(v.errors.length).toBeGreaterThan(0)
  })

  it("validateSnapshot rejects wrong version", () => {
    const text = JSON.stringify({ version: 99, data: {} })
    const v = validateSnapshot(text)
    expect(v.valid).toBe(false)
  })

  it("exportSnapshot includes all tables", async () => {
    await db.life_areas.add({ name: "Health", archived: false, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    const text = await exportSnapshot(db)
    const parsed = JSON.parse(text)
    expect(parsed.version).toBe(1)
    expect(parsed.data.life_areas.length).toBe(1)
    expect(parsed.data.life_areas[0].name).toBe("Health")
    expect(Array.isArray(parsed.data.tasks)).toBe(true)
    expect(Array.isArray(parsed.data.goals)).toBe(true)
  })

  it("round-trip: export then import preserves relationships", async () => {
    // Seed related records: life area -> goal -> task
    const laId = await db.life_areas.add({ name: "Health", archived: false, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    const goalId = await db.goals.add({ title: "Run 5k", life_area_id: laId, status: "active", priority: "high", progress_method: "task_based", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    await db.tasks.add({ title: "Buy shoes", goal_id: goalId, priority: "medium", status: "inbox", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })

    const text = await exportSnapshot(db)
    const v = validateSnapshot(text)
    expect(v.valid).toBe(true)

    // Import into a fresh DB to simulate restore
    const db2 = makeTestDb()
    const result = await importSnapshot(db2, text)
    expect(result.valid).toBe(true)

    const goals = await db2.goals.toArray()
    const tasks = await db2.tasks.toArray()
    const areas = await db2.life_areas.toArray()
    expect(areas.length).toBe(1)
    expect(goals.length).toBe(1)
    expect(goals[0].life_area_id).toBe(laId) // relationship preserved
    expect(tasks.length).toBe(1)
    expect(tasks[0].goal_id).toBe(goalId) // relationship preserved
    expect(tasks[0].title).toBe("Buy shoes")

    await db2.close()
  })

  it("import does not create silent duplicates on replace", async () => {
    await db.life_areas.add({ name: "Health", archived: false, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    const text = await exportSnapshot(db)

    // Import twice into same DB (replace semantics)
    await importSnapshot(db, text)
    await importSnapshot(db, text)
    const areas = await db.life_areas.toArray()
    expect(areas.length).toBe(1) // replaced, not duplicated
  })

  it("remaps numeric IDs and relationships from legacy backups", async () => {
    const text = JSON.stringify({
      version: 1,
      data: {
        life_areas: [{ id: 1, name: "Health", archived: false }],
        goals: [{
          id: 7,
          title: "Run 5k",
          life_area_id: 1,
          status: "active",
          priority: "high",
          progress_method: "task_based",
        }],
        milestones: [],
        tasks: [{
          id: 11,
          title: "Buy shoes",
          goal_id: 7,
          priority: "medium",
          status: "inbox",
        }],
        habit_definitions: [],
        habit_logs: [],
        accomplishments: [],
        notes: [],
        capture_items: [],
        capture_item_boards: [],
        boards: [],
        shopping_items: [],
        budgets: [],
        budget_items: [],
        attachments: [],
      },
    })

    const result = await importSnapshot(db, text)
    expect(result.valid).toBe(true)

    const [area] = await db.life_areas.toArray()
    const [goal] = await db.goals.toArray()
    const [task] = await db.tasks.toArray()
    expect(typeof area.id).toBe("string")
    expect(typeof goal.id).toBe("string")
    expect(goal.life_area_id).toBe(area.id)
    expect(typeof task.id).toBe("string")
    expect(task.goal_id).toBe(goal.id)
  })

  it("full round-trip preserves relationships and image attachment", async () => {
    // Seed a linked graph: life area -> goal -> task; habit + log; board + capture item; shopping + budget; note; image attachment
    const laId = await db.life_areas.add({ name: "Health", archived: false, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    const goalId = await db.goals.add({ title: "Run 5k", life_area_id: laId, status: "active", priority: "high", progress_method: "task_based", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    const taskId = await db.tasks.add({ title: "Buy shoes", goal_id: goalId, priority: "medium", status: "inbox", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    expect(typeof taskId).toBe("string")
    const habitId = await db.habit_definitions.add({ name: "Walk", direction: "build", schedule_type: "daily", tracking_method: "yes_no", target: 1, state: "active", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    await db.habit_logs.add({ habit_definition_id: habitId, date: "2026-01-01", value: 1, result: "successful", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    const boardId = await db.boards.add({ name: "Inspiration", color: "#DCE6D8", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    const itemId = await db.capture_items.add({ type: "image", title: "Leaf photo", status: "organized", goal_id: goalId, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    await db.capture_item_boards.add({ capture_item_id: itemId, board_id: boardId })
    const attId = await db.attachments.add({ filename: "leaf.png", mime_type: "image/png", size: 123, blob: new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }), capture_item_id: itemId, created_at: "2026-01-01T00:00:00.000Z" })
    expect(typeof attId).toBe("string")
    const shoppingId = await db.shopping_items.add({ name: "Tea", quantity: 2, priority: "essential", status: "planned", unit_price: 150, currency: "KES", purchase_type: "local", delivery_availability: "unknown", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    const budId = await db.budgets.add({ name: "Groceries", amount: 1000, currency: "KES", period: "monthly", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    await db.budget_items.add({ budget_id: budId, shopping_item_id: shoppingId })
    await db.notes.add({ content: "Felt good today.", date: "2026-01-01", goal_id: goalId, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })

    const text = await exportSnapshot(db)
    const v = validateSnapshot(text)
    expect(v.valid).toBe(true)
    expect(v.counts.attachments).toBe(1)

    const db2 = makeTestDb()
    const result = await importSnapshot(db2, text)
    expect(result.valid).toBe(true)

    // Relationships preserved
    const areas = await db2.life_areas.toArray()
    const goals = await db2.goals.toArray()
    const tasks = await db2.tasks.toArray()
    const habits = await db2.habit_definitions.toArray()
    const logs = await db2.habit_logs.toArray()
    const boards = await db2.boards.toArray()
    const items = await db2.capture_items.toArray()
    const memberships = await db2.capture_item_boards.toArray()
    const attachments = await db2.attachments.toArray()
    const shopping = await db2.shopping_items.toArray()
    const budgets = await db2.budgets.toArray()
    const bitems = await db2.budget_items.toArray()
    const notes = await db2.notes.toArray()

    expect(areas.length).toBe(1)
    expect(goals.length).toBe(1)
    expect(goals[0].life_area_id).toBe(laId)
    expect(tasks.length).toBe(1)
    expect(tasks[0].goal_id).toBe(goalId)
    expect(habits.length).toBe(1)
    expect(logs.length).toBe(1)
    expect(boards.length).toBe(1)
    expect(items.length).toBe(1)
    expect(items[0].goal_id).toBe(goalId)
    expect(memberships.length).toBe(1)
    expect(memberships[0].capture_item_id).toBe(itemId)
    expect(memberships[0].board_id).toBe(boardId)
    expect(attachments.length).toBe(1)
    expect(attachments[0].filename).toBe("leaf.png")
    // Image record round-trips. In the real browser the Blob bytes survive base64
    // round-trip; in Node fake-indexeddb the blob is passed through as a plain
    // {type} object (bytes cannot be recovered) — see IMPLEMENTATION_AUDIT.md.
    expect(attachments[0].mime_type).toBe("image/png")
    expect(shopping.length).toBe(1)
    expect(budgets.length).toBe(1)
    expect(bitems.length).toBe(1)
    expect(notes.length).toBe(1)

    await db2.close()
  })

  it("malformed import is rejected before changing existing data", async () => {
    await db.life_areas.add({ name: "Health", archived: false, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    const before = await db.life_areas.toArray()

    // Invalid JSON
    let res = await importSnapshot(db, "{ not valid json")
    expect(res.valid).toBe(false)

    // Wrong version
    res = await importSnapshot(db, JSON.stringify({ version: 99, data: {} }))
    expect(res.valid).toBe(false)

    // Missing required table
    res = await importSnapshot(db, JSON.stringify({ version: 1, data: { life_areas: [] } }))
    expect(res.valid).toBe(false)

    // Existing data untouched
    const after = await db.life_areas.toArray()
    expect(after.length).toBe(before.length)
    expect(after[0].name).toBe("Health")
  })

  it("import of structurally valid but empty snapshot replaces data cleanly", async () => {
    await db.life_areas.add({ name: "Health", archived: false, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
    const text = JSON.stringify({ version: 1, exported_at: "2026-01-01T00:00:00.000Z", data: {
      life_areas: [], goals: [], milestones: [], tasks: [], habit_definitions: [], habit_logs: [],
      accomplishments: [], notes: [], capture_items: [], capture_item_boards: [], boards: [],
      shopping_items: [], budgets: [], budget_items: [], attachments: [],
    } })
    const res = await importSnapshot(db, text)
    expect(res.valid).toBe(true)
    const areas = await db.life_areas.toArray()
    expect(areas.length).toBe(0) // replaced with empty
  })
})

