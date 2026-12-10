import { useState, useEffect, useCallback } from "react";
import { db, todayISO } from "@/db/database";
import { boardSchema, captureItemCreateSchema } from "@/lib/schemas";
import { z } from "zod";

type Board = {
  id: number;
  name: string;
  color?: string | null;
  created_at: string;
  updated_at: string;
};

type CaptureItem = {
  id: number;
  type: "link" | "image" | "text" | "task" | "shopping" | "accomplishment";
  title?: string | null;
  content?: string | null;
  url?: string | null;
  image_attachment_id?: number | null;
  price?: number | null;
  currency?: string | null;
  status: "inbox" | "organized";
  goal_id?: number | null;
  created_at: string;
  updated_at: string;
};

const TYPE_LABEL: Record<string, string> = {
  link: "Link",
  image: "Image",
  text: "Text",
  task: "Task",
  shopping: "Shopping",
  accomplishment: "Accomplishment",
};

export function VisionPage() {
  const [boards, setBoards] = useState<Board[]>([]);
  const [boardItems, setBoardItems] = useState<CaptureItem[]>([]);
  const [allItems, setAllItems] = useState<CaptureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"boards" | "detail">("boards");
  const [activeBoardId, setActiveBoardId] = useState<number | null>(null);

  /* board creation */
  const [openCreateBoard, setOpenCreateBoard] = useState(false);
  const [bName, setBName] = useState("");
  const [bColor, setBColor] = useState("#DCE6D8");

  /* add item to board */
  const [openAdd, setOpenAdd] = useState(false);
  const [addTitle, setAddTitle] = useState("");
  const [addType, setAddType] = useState<CaptureItem["type"]>("text");
  const [addContent, setAddContent] = useState("");
  const [addUrl, setAddUrl] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bs, its] = await Promise.all([
        db.boards.orderBy("created_at").reverse().toArray(),
        db.capture_items.orderBy("created_at").reverse().toArray(),
      ]);
      setBoards(bs as Board[]);
      setAllItems(its as CaptureItem[]);
    } catch (e) {
      setError("Failed to load boards.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBoard = useCallback(async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      const memberships = await db.capture_item_boards.where("board_id").equals(id).toArray();
      const itemIds = memberships.map((m) => m.capture_item_id);
      const items = await Promise.all(itemIds.map((itemId) => db.capture_items.get(itemId)));
      setBoardItems(items.filter(Boolean) as CaptureItem[]);
      setActiveBoardId(id);
      setView("detail");
    } catch (e) {
      setError("Failed to load board.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const markOrganized = async (id: number) => {
    await db.capture_items.update(id, { status: "organized", updated_at: new Date().toISOString() });
    await loadData();
    if (activeBoardId != null) await loadBoard(activeBoardId);
  };

  const createBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim()) return;
    try {
      const parsed = boardSchema.parse({
        name: bName.trim(),
        color: bColor || undefined,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await db.boards.add(parsed as any);
      setOpenCreateBoard(false);
      setBName(""); setBColor("#DCE6D8");
      await loadData();
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid board");
      } else {
        setError("Failed to create board.");
      }
    }
  };

  const deleteBoard = async (id: number) => {
    if (!window.confirm("Delete this board? Items on it are not deleted &mdash; they remain on any other board and in the inbox.")) return;
    try {
      await db.capture_item_boards.where("board_id").equals(id).delete();
      await db.boards.delete(id);
      await loadData();
      if (view === "detail" && activeBoardId === id) setView("boards");
    } catch (e) {
      setError("Failed to delete board.");
    }
  };

  const addItemToBoard = async (itemId: number) => {
    if (!activeBoardId) return;
    try {
      await db.capture_item_boards.add({ capture_item_id: itemId, board_id: activeBoardId });
      await loadBoard(activeBoardId);
    } catch (e) {
      // Duplicate membership (same item already on board) is silently ignored.
      await loadBoard(activeBoardId);
    }
  };

  const removeItemFromBoard = async (itemId: number) => {
    if (!activeBoardId) return;
    try {
      await db.capture_item_boards.where({ capture_item_id: itemId, board_id: activeBoardId }).delete();
      await loadBoard(activeBoardId);
    } catch (e) {
      setError("Failed to remove item from board.");
    }
  };

  const createItemOnBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBoardId) return;
    try {
      const parsed = captureItemCreateSchema.parse({
        type: addType,
        title: addTitle.trim() || undefined,
        content: addContent.trim() || undefined,
        url: addUrl.trim() || undefined,
        status: "organized" as const,
        date: todayISO,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      const id = await db.capture_items.add(parsed as any);
      await db.capture_item_boards.add({ capture_item_id: id, board_id: activeBoardId });
      setOpenAdd(false);
      setAddTitle(""); setAddContent(""); setAddUrl(""); setAddType("text");
      await loadBoard(activeBoardId);
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid item");
      } else {
        setError("Failed to create item.");
      }
    }
  };

  const createGoalFromItem = async (itemId: number) => {
    const item = allItems.find((i) => i.id === itemId);
    if (!item) return;
    try {
      const goalId = await db.goals.add({
        title: item.title || item.url || item.content || "Goal from capture",
        description: item.content || undefined,
        status: "not_started",
        priority: "medium",
        progress_method: "task_based",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      } as any);
      await db.capture_items.update(itemId, { goal_id: goalId, status: "organized", updated_at: new Date().toISOString() });
      await loadBoard(activeBoardId!);
      await loadData();
    } catch (e) {
      setError("Failed to create goal from item.");
    }
  };

  if (loading) {
    return <div className="p-6"><p className="text-text-muted">Loading boards&hellip;</p></div>;
  }

  if (view === "boards") {
    return (
      <div className="p-4 sm:p-6 pb-24">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h1 className="font-serif text-text">Vision boards</h1>
          <button
            onClick={() => setOpenCreateBoard(true)}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
          >
            + Board
          </button>
        </div>
        {error && <div className="mb-4 p-3 rounded-lg border border-error/20 bg-error/10 text-error text-sm">{error}</div>}
        {boards.length === 0 ? (
          <div className="p-6 rounded-lg border border-dashed border-border bg-surface text-center">
            <p className="text-text-muted">No boards yet. Create a board to collect inspiration.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {boards.map((board) => (
              <div
                key={board.id}
                className="p-3 rounded-lg border border-border bg-surface cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => loadBoard(board.id)}
              >
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: board.color || "#DCE6D8" }}></span>
                  <h2 className="font-serif text-text truncate flex-1">{board.name}</h2>
                </div>
                <p className="text-[11px] text-text-muted">Collection board &middot; add capture items</p>
              </div>
            ))}
          </div>
        )}

        {openCreateBoard && (
          <div className="mt-6 p-4 rounded-lg border border-border bg-surface shadow-sm">
            <form onSubmit={createBoard} className="space-y-3">
              <label className="block text-xs font-medium text-text-muted">Board name</label>
              <input
                className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                value={bName} onChange={(e) => setBName(e.target.value)}
                placeholder="e.g. Garden dreams" required
              />
              <label className="block text-xs font-medium text-text-muted">Color</label>
              <input
                className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                type="color" value={bColor} onChange={(e) => setBColor(e.target.value)}
              />
              <button type="submit" className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors">Create board</button>
            </form>
          </div>
        )}
      </div>
    );
  }

  /* Board detail */
  const board = boards.find((b) => b.id === activeBoardId);
  if (!board) {
    return (
      <div className="p-6">
        <p className="text-text-muted">Board not found.</p>
        <button onClick={() => setView("boards")} className="px-3 py-2 border border-border rounded-md text-text hover:bg-secondary">Back to boards</button>
      </div>
    );
  }

  const unorganizedItems = allItems.filter((i) => i.status === "inbox" && !boardItems.some((bi) => bi.id === i.id));

  return (
    <div className="p-4 sm:p-6 pb-24">
      <div className="mb-4 flex items-center gap-2">
        <button onClick={() => setView("boards")} className="px-3 py-2 border border-border rounded-md text-text hover:bg-secondary">&larr; Boards</button>
        <h1 className="font-serif text-text" style={{ color: board.color || "#355747" }}>{board.name}</h1>
      </div>
      {error && <div className="mb-4 p-3 rounded-lg border border-error/20 bg-error/10 text-error text-sm">{error}</div>}
      <p className="text-text-muted text-sm mb-6">Items on this board may also appear on other boards &mdash; they are not duplicated.</p>

      <div className="mb-6 flex items-end gap-2">
        <button
          onClick={() => setOpenAdd(true)}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
        >
          + Add item
        </button>
        <button
          onClick={() => deleteBoard(board.id)}
          className="px-3 py-2 text-xs border border-error text-error rounded-md hover:bg-error/10 transition-colors"
        >
          Delete board
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {boardItems.length === 0 ? (
          <div className="col-span-2 p-6 rounded-lg border border-dashed border-border bg-surface text-center">
            <p className="text-text-muted">No items on this board yet.</p>
          </div>
        ) : (
          boardItems.map((it) => (
            <div key={it.id} className="p-3 rounded-lg border border-border bg-surface flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <div className="flex-1 min-w-0">
                  <p className="text-text font-medium truncate">{it.title || it.url || it.content || "(untitled)"}</p>
                  <p className="text-[11px] text-text-muted truncate">{TYPE_LABEL[it.type]} {it.url ? `&middot; ${it.url}` : ""}</p>
                </div>
                <button
                  onClick={() => removeItemFromBoard(it.id)}
                  className="p-1.5 text-error hover:bg-error/10 rounded-md"
                  aria-label="Remove from board"
                >
                  &times;
                </button>
              </div>
              {it.price != null && (
                <p className="text-[10px] text-text-muted">Est. {it.currency ?? ""} {it.price}</p>
              )}
              <div className="flex items-center gap-2 mt-2">
                <button
                  onClick={() => createGoalFromItem(it.id)}
                  className="flex-1 px-2 py-1 text-xs border border-accent rounded-md text-accent hover:bg-accent/10 transition-colors"
                >
                  Create goal
                </button>
                <button
                  onClick={() => markOrganized(it.id)}
                  className="px-2 py-1 text-xs border border-primary rounded-md text-primary hover:bg-primary/10 transition-colors"
                >
                  Organized
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <h2 className="font-serif text-lg text-text mb-3 mt-6">Add from inbox</h2>
      {unorganizedItems.length === 0 ? (
        <p className="text-text-muted">No unorganized capture items. Create a new item below.</p>
      ) : (
        <ul className="space-y-1 mb-6">
          {unorganizedItems.map((it) => (
            <li key={it.id} className="p-2 rounded-lg border border-border bg-surface flex items-center justify-between">
              <p className="text-text truncate flex-1">{it.title || it.url || it.content || "(untitled)"}</p>
              <button
                onClick={() => addItemToBoard(it.id)}
                className="px-2 py-1 text-xs border border-primary rounded-md text-primary hover:bg-primary/10 transition-colors"
              >
                Add
              </button>
            </li>
          ))}
        </ul>
      )}

      {openAdd && (
        <div className="mt-6 p-4 rounded-lg border border-border bg-surface shadow-sm">
          <form onSubmit={createItemOnBoard} className="space-y-3">
            <label className="block text-xs font-medium text-text-muted">Item type</label>
            <select
              className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
              value={addType}
              onChange={(e) => setAddType(e.target.value as CaptureItem["type"])}
            >
              {["link", "image", "text", "task", "shopping", "accomplishment"].map((t) => (
                <option key={t} value={t}>{TYPE_LABEL[t]}</option>
              ))}
            </select>
            <label className="block text-xs font-medium text-text-muted">Title / URL / content</label>
            <input
              className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
              value={addType === "link" ? addUrl : addTitle}
              onChange={(e) => {
                if (addType === "link") setAddUrl(e.target.value); else setAddTitle(e.target.value);
              }}
              placeholder={addType === "link" ? "https://example.com" : "Title"}
            />
            {addType !== "link" && (
              <>
                <label className="block text-xs font-medium text-text-muted">Content / notes (optional)</label>
                <textarea
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  value={addContent} onChange={(e) => setAddContent(e.target.value)}
                  rows={2}
                />
              </>
            )}
            <p className="text-[10px] text-text-muted">Image-only or text-only items are valid. Adding to a board does not duplicate the item elsewhere.</p>
            <button type="submit" className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors">Add to board</button>
          </form>
        </div>
      )}
    </div>
  );
}
