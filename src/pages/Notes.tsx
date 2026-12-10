import { useState, useEffect, useCallback } from "react";
import { db, todayISO } from "@/db/database";
import { noteSchema } from "@/lib/schemas";
import { z } from "zod";

type Note = {
  id: number;
  title?: string | null;
  content: string;
  date: string;
  goal_id?: number | null;
  task_id?: number | null;
  capture_item_id?: number | null;
  created_at: string;
  updated_at: string;
};

export function NotesPage() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [openCreate, setOpenCreate] = useState(false);
  const [nTitle, setNTitle] = useState("");
  const [nContent, setNContent] = useState("");
  const [nDate, setNDate] = useState(todayISO);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [eTitle, setETitle] = useState("");
  const [eContent, setEContent] = useState("");
  const [eDate, setEDate] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ns = await db.notes.orderBy("date").reverse().toArray();
      setNotes(ns as Note[]);
    } catch (e) {
      setError("Failed to load notes.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const createNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nContent.trim()) return;
    try {
      const parsed = noteSchema.parse({
        title: nTitle.trim() || undefined,
        content: nContent.trim(),
        date: nDate,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await db.notes.add(parsed as any);
      setOpenCreate(false);
      setNTitle(""); setNContent(""); setNDate(todayISO);
      await loadData();
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid note");
      } else {
        setError("Failed to create note.");
      }
    }
  };

  const startEdit = (note: Note) => {
    setEditingId(note.id);
    setETitle(note.title ?? "");
    setEContent(note.content);
    setEDate(note.date);
  };

  const saveEdit = async () => {
    if (!editingId) return;
    if (!eContent.trim()) return;
    try {
      await db.notes.update(editingId, {
        title: eTitle.trim() || undefined,
        content: eContent.trim(),
        date: eDate,
        updated_at: new Date().toISOString(),
      });
      setEditingId(null);
      await loadData();
    } catch (e) {
      setError("Failed to save note.");
    }
  };

  const deleteNote = async (id: number) => {
    if (!window.confirm("Delete this note?")) return;
    try {
      await db.notes.delete(id);
      await loadData();
    } catch (e) {
      setError("Failed to delete note.");
    }
  };

  if (loading) {
    return <div className="p-6"><p className="text-text-muted">Loading notes&hellip;</p></div>;
  }

  return (
    <div className="p-4 sm:p-6 pb-24">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-serif text-text">Notes</h1>
        <button
          onClick={() => setOpenCreate(true)}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
        >
          + Note
        </button>
      </div>
      {error && <div className="mb-4 p-3 rounded-lg border border-error/20 bg-error/10 text-error text-sm">{error}</div>}
      {notes.length === 0 ? (
        <div className="p-6 rounded-lg border border-dashed border-border bg-surface text-center">
          <p className="text-text-muted">No notes yet. Jot down a reflection or idea.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {notes.map((note) => (
            <li key={note.id} className="p-3 rounded-lg border border-border bg-surface">
              {editingId === note.id ? (
                <form onSubmit={(e) => { e.preventDefault(); saveEdit(); }} className="space-y-2">
                  <input
                    className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    value={eTitle} onChange={(e) => setETitle(e.target.value)} placeholder="Title"
                  />
                  <textarea
                    className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    value={eContent} onChange={(e) => setEContent(e.target.value)} rows={3}
                  />
                  <div className="flex items-end gap-2">
                    <input
                      className="px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                      type="date" value={eDate} onChange={(e) => setEDate(e.target.value)}
                    />
                    <button type="submit" className="px-3 py-2 bg-primary text-surface rounded-lg text-xs font-medium hover:bg-primary-hover transition-colors">Save</button>
                    <button type="button" onClick={() => setEditingId(null)} className="px-3 py-2 text-xs border border-border rounded-md text-text hover:bg-secondary transition-colors">Cancel</button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <h2 className="font-serif text-text">{note.title || "Untitled note"}</h2>
                    <p className="text-text truncate">{note.content}</p>
                    <p className="text-[10px] text-text-muted">{note.date}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => startEdit(note)}
                      className="p-1.5 text-primary hover:bg-primary/10 rounded-md"
                      aria-label="Edit note"
                    >
                      ✎
                    </button>
                    <button
                      onClick={() => deleteNote(note.id)}
                      className="p-1.5 text-error hover:bg-error/10 rounded-md"
                      aria-label="Delete note"
                    >
                      &times;
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {openCreate && (
        <div className="mt-6 p-4 rounded-lg border border-border bg-surface shadow-sm">
          <form onSubmit={createNote} className="space-y-3">
            <label className="block text-xs font-medium text-text-muted">Title (optional)</label>
            <input
              className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
              value={nTitle} onChange={(e) => setNTitle(e.target.value)} placeholder="Untitled note"
            />
            <label className="block text-xs font-medium text-text-muted">Content</label>
            <textarea
              className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
              value={nContent} onChange={(e) => setNContent(e.target.value)} rows={4} placeholder="A reflection, an idea, a note&hellip;" required
            />
            <div className="flex items-end gap-2">
              <label className="text-xs font-medium text-text-muted">Date</label>
              <input
                className="px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                type="date" value={nDate} onChange={(e) => setNDate(e.target.value)}
              />
              <button type="submit" className="px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
