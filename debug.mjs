import { ZorynDB } from "@/db/database"
import { exportSnapshot, importSnapshot } from "@/lib/backup"

const db = new ZorynDB("debug-db")
await db.life_areas.add({ name: "Health", archived: false, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" })
const all = await db.life_areas.toArray()
console.log("EXPORT SOURCE life_areas:", JSON.stringify(all))
const text = await exportSnapshot()
const parsed = JSON.parse(text)
console.log("EXPORTED data.life_areas:", JSON.stringify(parsed.data.life_areas))

const db2 = new ZorynDB("debug-db-2")
await importSnapshot(db2, text)
const areas2 = await db2.life_areas.toArray()
console.log("IMPORTED life_areas:", JSON.stringify(areas2), "count:", areas2.length)
await db.close()
await db2.close()

