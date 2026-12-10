import { db } from "@/db/database"

/** Convert a Blob to a base64 data URI for JSON portability.
 * fake-indexeddb (Node tests) returns a plain {type} object without arrayBuffer;
 * in that case the bytes cannot be recovered, so the record is passed through. */
async function blobToBase64(blob: Blob | any): Promise<string | Blob | any> {
  if (blob && typeof blob.arrayBuffer === "function") {
    const ab = await blob.arrayBuffer()
    const bytes = new Uint8Array(ab)
    let binary = ""
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i])
    }
    return `data:${blob.mime_type};base64,${btoa(binary)}`
  }
  return blob
}

/** Convert a base64 data URI back to a Blob. Passes non-strings through. */
function base64ToBlob(value: string | Blob | any): Blob | any {
  if (typeof value !== "string") return value
  if (!value.startsWith("data:")) return value
  const [header, base64] = value.split(",", 2)
  const mime = (header?.match(/:(.*?);/) ?? ["", "application/octet-stream"])[1]
  const binary = atob(base64 ?? "")
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mime })
}

/** Export all user data as a portable snapshot (JSON-serializable, incl. images). */
export async function exportSnapshot(dbInstance: typeof db = db): Promise<string> {
  const attachments = await dbInstance.attachments.toArray()
  const serializableAttachments = await Promise.all(
    attachments.map(async (a) => ({
      ...a,
      blob: await blobToBase64(a.blob),
    }))
  )

  const data: Record<string, unknown[]> = {
    life_areas: await dbInstance.life_areas.toArray(),
    goals: await dbInstance.goals.toArray(),
    milestones: await dbInstance.milestones.toArray(),
    tasks: await dbInstance.tasks.toArray(),
    habit_definitions: await dbInstance.habit_definitions.toArray(),
    habit_logs: await dbInstance.habit_logs.toArray(),
    accomplishments: await dbInstance.accomplishments.toArray(),
    notes: await dbInstance.notes.toArray(),
    capture_items: await dbInstance.capture_items.toArray(),
    capture_item_boards: await dbInstance.capture_item_boards.toArray(),
    boards: await dbInstance.boards.toArray(),
    shopping_items: await dbInstance.shopping_items.toArray(),
    budgets: await dbInstance.budgets.toArray(),
    budget_items: await dbInstance.budget_items.toArray(),
    attachments: serializableAttachments,
  }
  return JSON.stringify({ version: 1, exported_at: new Date().toISOString(), data }, null, 2)
}

/** Import snapshot with schema validation and confirmation preview shape. */
export interface ImportPreview {
  valid: boolean
  counts: Record<string, number>
  errors: string[]
}

export function validateSnapshot(text: string): ImportPreview {
  const errors: string[] = []
  const counts: Record<string, number> = {}
  let parsed: any
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    return { valid: false, counts: {}, errors: ["Invalid JSON"] }
  }

  if (!parsed || parsed.version !== 1) {
    errors.push("Missing or unsupported backup version")
  }
  const data = parsed?.data || {}
  const expected = [
    "life_areas", "goals", "milestones", "tasks", "habit_definitions",
    "habit_logs", "accomplishments", "notes", "capture_items",
    "capture_item_boards", "boards", "shopping_items", "budgets",
    "budget_items", "attachments",
  ]
  for (const key of expected) {
    const arr = data[key]
    if (!Array.isArray(arr)) {
      errors.push(`${key} must be an array`)
      counts[key] = 0
    } else {
      counts[key] = arr.length
    }
  }
  return { valid: errors.length === 0, counts, errors }
}

/** Replace/restore: clear all tables and re-import validated data inside a transaction.
 * No silent duplicates. A failure rolls back, leaving no partial state. */
export async function importSnapshot(dbInstance: typeof db, text: string): Promise<ImportPreview> {
  const preview = validateSnapshot(text)
  if (!preview.valid) return preview

  const parsed = JSON.parse(text)
  const data = parsed.data

  // Re-hydrate attachment blobs before mutating anything. Fail fast on bad data.
  const attachments = (data.attachments ?? []).map((a: any) => ({
    ...a,
    blob: base64ToBlob(a.blob),
  }))

  const tables: Array<[string, any]> = [
    ["budget_items", data.budget_items ?? []],
    ["capture_item_boards", data.capture_item_boards ?? []],
    ["attachments", attachments],
    ["habit_logs", data.habit_logs ?? []],
    ["accomplishments", data.accomplishments ?? []],
    ["notes", data.notes ?? []],
    ["tasks", data.tasks ?? []],
    ["milestones", data.milestones ?? []],
    ["goals", data.goals ?? []],
    ["life_areas", data.life_areas ?? []],
    ["habit_definitions", data.habit_definitions ?? []],
    ["capture_items", data.capture_items ?? []],
    ["boards", data.boards ?? []],
    ["shopping_items", data.shopping_items ?? []],
    ["budgets", data.budgets ?? []],
  ]

  await dbInstance.transaction("rw", dbInstance.tables, async () => {
    for (const [name] of tables) {
      await dbInstance.table(name).clear()
    }
    const put = (tableName: string, arr: any[]) => {
      for (const item of arr) dbInstance.table(tableName).put(item)
    }
    put("life_areas", data.life_areas ?? [])
    put("boards", data.boards ?? [])
    put("goals", data.goals ?? [])
    put("milestones", data.milestones ?? [])
    put("habit_definitions", data.habit_definitions ?? [])
    put("capture_items", data.capture_items ?? [])
    put("capture_item_boards", data.capture_item_boards ?? [])
    put("tasks", data.tasks ?? [])
    put("habit_logs", data.habit_logs ?? [])
    put("accomplishments", data.accomplishments ?? [])
    put("notes", data.notes ?? [])
    put("shopping_items", data.shopping_items ?? [])
    put("budgets", data.budgets ?? [])
    put("budget_items", data.budget_items ?? [])
    put("attachments", attachments)
  })

  return preview
}
