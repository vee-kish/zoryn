/// <reference types="node" />
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { ZorynDB, todayISO, localDateString } from "@/db/database"

/* Use a dedicated test database so tests never touch the real user DB. */
function makeTestDb() {
  return new ZorynDB(`ZorynTest-${Math.random().toString(36).slice(2)}`)
}

describe("database dates and planning-day handling", () => {
  let db: ReturnType<typeof makeTestDb>

  beforeEach(() => {
    db = makeTestDb()
  })

  afterEach(async () => {
    await db.close()
  })

  it("todayISO returns a local YYYY-MM-DD with no UTC shift", () => {
    const d = todayISO()
    expect(/^\d{4}-\d{2}-\d{2}$/.test(d)).toBe(true)
    // Round-trip through localDateString should be stable
    const parsed = new Date(d + "T00:00:00")
    expect(localDateString(parsed)).toBe(d)
  })

  it("todayISO follows the machine timezone instead of UTC", () => {
    const originalTz = process.env.TZ
    process.env.TZ = "America/Los_Angeles"
    try {
      const today = new Date(2024, 0, 2, 23, 30)
      expect(localDateString(today)).toBe("2024-01-02")
      expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    } finally {
      process.env.TZ = originalTz
    }
  })

  it("stores and retrieves a task scheduled for today using local date", async () => {
    const day = todayISO()
    const id = await db.tasks.add({
      title: "Test task",
      priority: "medium",
      status: "scheduled",
      scheduled_date: day,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    const found = await db.tasks.get(id)
    expect(found).toBeDefined()
    expect(found!.title).toBe("Test task")
    expect(found!.scheduled_date).toBe(day)
  })

  it("queries tasks for a specific planning day without UTC shift", async () => {
    const day = todayISO()
    await db.tasks.add({
      title: "Today task",
      priority: "low",
      status: "scheduled",
      scheduled_date: day,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    const yesterday = "2020-01-01"
    await db.tasks.add({
      title: "Old task",
      priority: "low",
      status: "scheduled",
      scheduled_date: yesterday,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })

    const todayTasks = await db.tasks.where("scheduled_date").equals(day).toArray()
    expect(todayTasks.length).toBe(1)
    expect(todayTasks[0].title).toBe("Today task")
  })

  it("rescheduling a task moves it to a new planning day", async () => {
    const day = todayISO()
    const id = await db.tasks.add({
      title: "Reschedulable",
      priority: "medium",
      status: "scheduled",
      scheduled_date: day,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    const newDay = "2026-01-15"
    await db.tasks.update(id, { scheduled_date: newDay, updated_at: new Date().toISOString() })
    const moved = await db.tasks.get(id)
    expect(moved!.scheduled_date).toBe(newDay)
    // Should no longer appear under today
    const todayTasks = await db.tasks.where("scheduled_date").equals(day).toArray()
    expect(todayTasks.length).toBe(0)
  })
})

