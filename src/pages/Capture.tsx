import { useState, useEffect, useCallback } from "react";
import { db, todayISO } from "@/db/database";
import { captureItemCreateSchema, attachmentSchema } from "@/lib/schemas";
import { z } from "zod";

type CaptureItem = {
  id: number;
  type: "link" | "image" | "text" | "task" | "shopping" | "accomplishment";
  title?: string | null;
  content?: string | null;
  url?: string | null;
  image_attachment_id?: number | null;
  price?: number | null;
  currency?: string | null;
  date?: string | null;
  status: "inbox" | "organized";
  goal_id?: number | null;
  created_at: string;
  updated_at: string;
};

type Attachment = {
  id: number;
  filename: string;
  mime_type: string;
  size: number;
  created_at: string;
};

const TYPE_LABEL: Record<string, string> = {
  link: "Link",
  image: "Image",
  text: "Text idea",
  task: "Task",
  shopping: "Shopping item",
  accomplishment: "Accomplishment",
};

export function CapturePage() {
  const [items, setItems] = useState<CaptureItem[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /* creation state */
  const [openCreate, setOpenCreate] = useState(false);
  const [cType, setCType] = useState<CaptureItem["type"]>("link");
  const [cTitle, setCTitle] = useState("");
  const [cContent, setCContent] = useState("");
  const [cUrl, setCUrl] = useState("");
  const [cPrice, setCPrice] = useState("");
  const [cCurrency, setCCurrency] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [its, atts] = await Promise.all([
        db.capture_items.orderBy("created_at").reverse().toArray(),
        db.attachments.orderBy("created_at").reverse().toArray(),
      ]);
      setItems(its as CaptureItem[]);
      setAttachments(atts as Attachment[]);
    } catch (e) {
      setError("Failed to load capture inbox.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const createCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    let attachmentId: number | undefined;
    try {
      if (imageFile) {
        const ab = await imageFile.arrayBuffer();
        const blob = new Blob([ab], { type: imageFile.type });
        const parsedAtt = attachmentSchema.parse({
          filename: imageFile.name,
          mime_type: imageFile.type,
          size: imageFile.size,
          blob,
          capture_item_id: undefined,
          created_at: new Date().toISOString(),
        });
        attachmentId = await db.attachments.add(parsedAtt as any);
      }

      const base = {
        type: cType,
        title: cTitle.trim() || undefined,
        content: cContent.trim() || undefined,
        url: cUrl.trim() || undefined,
        image_attachment_id: attachmentId,
        price: cPrice ? Number(cPrice) : undefined,
        currency: cCurrency.trim() || undefined,
        date: todayISO,
        status: "inbox" as const,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const parsed = captureItemCreateSchema.parse(base);
      await db.capture_items.add(parsed as any);
      setOpenCreate(false);
      setCType("link"); setCTitle(""); setCContent(""); setCUrl("");
      setCPrice(""); setCCurrency("");
      setImageFile(null); setImagePreview(null); setUploading(false);
      await loadData();
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message || "Invalid capture item");
      } else {
        setError("Failed to save capture item.");
      }
    } finally {
      setUploading(false);
    }
  };

  const handleImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file.");
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const markOrganized = async (id: number) => {
    try {
      await db.capture_items.update(id, { status: "organized", updated_at: new Date().toISOString() });
      await loadData();
    } catch (e) {
      setError("Failed to update item.");
    }
  };

  const deleteItem = async (id: number) => {
    if (!window.confirm("Remove this capture item?")) return;
    try {
      await db.capture_items.delete(id);
      await loadData();
    } catch (e) {
      setError("Failed to remove item.");
    }
  };

  if (loading) {
    return <div className="p-6"><p className="text-text-muted">Loading inbox&hellip;</p></div>;
  }

  const inbox = items.filter((i) => i.status === "inbox");
  const organized = items.filter((i) => i.status === "organized");

  return (
    <div className="p-4 sm:p-6 pb-24">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="font-serif text-text">Capture</h1>
        <button
          onClick={() => setOpenCreate(true)}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
        >
          + Capture
        </button>
      </div>
      {error && <div className="mb-4 p-3 rounded-lg border border-error/20 bg-error/10 text-error text-sm">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <section>
          <h2 className="font-serif text-lg text-text mb-3">Inbox ({inbox.length})</h2>
          {inbox.length === 0 ? (
            <p className="text-text-muted">Nothing captured yet. Add a link, image, or idea.</p>
          ) : (
            <ul className="space-y-2">
              {inbox.map((it) => {
                const att = attachments.find((a) => a.id === it.image_attachment_id);
                return (
                  <li key={it.id} className="p-3 rounded-lg border border-border bg-surface flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-text font-medium truncate">{it.title || it.url || it.content || "(untitled)"}</p>
                      <p className="text-[11px] text-text-muted truncate">{TYPE_LABEL[it.type]} {it.url ? `&middot; ${it.url}` : ""}</p>
                      {att && (
                        <p className="text-[10px] text-text-muted mt-1">{att.filename} &middot; ${Math.round(att.size / 1024)} KB</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => markOrganized(it.id)}
                        className="p-1.5 text-primary hover:bg-primary/10 rounded-md"
                        aria-label="Mark organized"
                      >
                        ✓
                      </button>
                      <button
                        onClick={() => deleteItem(it.id)}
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
        </section>

        <section>
          <h2 className="font-serif text-lg text-text mb-3">Organized</h2>
          {organized.length === 0 ? (
            <p className="text-text-muted">No organized items yet.</p>
          ) : (
            <p className="text-text-muted">{organized.length} item{organized.length !== 1 ? "s" : ""} organized.</p>
          )}
        </section>
      </div>

      {openCreate && (
        <div className="p-4 rounded-lg border border-border bg-surface shadow-sm">
          <form onSubmit={createCapture} className="space-y-3">
            <label className="block text-xs font-medium text-text-muted">What are you capturing?</label>
            <select
              className="w-full px-3 py-2 border border-border rounded-lg bg-surface"
              value={cType}
              onChange={(e) => setCType(e.target.value as CaptureItem["type"])}
            >
              {["link", "image", "text", "task", "shopping", "accomplishment"].map((t) => (
                <option key={t} value={t}>{TYPE_LABEL[t]}</option>
              ))}
            </select>

            {cType === "link" && (
              <>
                <label className="block text-xs font-medium text-text-muted">URL</label>
                <input
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  value={cUrl} onChange={(e) => setCUrl(e.target.value)}
                  placeholder="https://example.com"
                />
                <p className="text-[10px] text-text-muted">Paste any http/https link. It is saved as-is even if page details cannot be extracted.</p>
              </>
            )}
            {(cType === "image" || cType === "text") && (
              <>
                <label className="block text-xs font-medium text-text-muted">Title (optional)</label>
                <input
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  value={cTitle} onChange={(e) => setCTitle(e.target.value)}
                  placeholder="A title for this item&hellip;"
                />
                <label className="block text-xs font-medium text-text-muted">Content / notes (optional)</label>
                <textarea
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  value={cContent} onChange={(e) => setCContent(e.target.value)}
                  rows={2} placeholder="What caught your attention?&hellip;"
                />
                {cType === "image" && (
                  <>
                    <label className="block text-xs font-medium text-text-muted">Image file</label>
                    <input
                      type="file"
                      accept="image/*"
                      className="block w-full text-sm text-text-muted file:mr-2 file:px-3 file:py-1.5 file:border file:border-border file:rounded-lg file:text-text file:bg-secondary hover:file:bg-secondary/80"
                      onChange={handleImage}
                    />
                    {imagePreview && (
                      <div className="mt-2">
                        <img src={imagePreview} alt="Preview" className="max-w-full max-h-48 rounded-lg border border-border" />
                        <button
                          type="button"
                          onClick={() => { setImageFile(null); setImagePreview(null); }}
                          className="mt-1 text-[10px] text-error underline underline-offset-2"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                    <p className="text-[10px] text-text-muted">Image-only captures are valid &mdash; no title or URL required.</p>
                  </>
                )}
              </>
            )}
            {(cType === "task" || cType === "shopping" || cType === "accomplishment") && (
              <>
                <label className="block text-xs font-medium text-text-muted">Title</label>
                <input
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  value={cTitle} onChange={(e) => setCTitle(e.target.value)}
                  placeholder="Title" required
                />
                <label className="block text-xs font-medium text-text-muted">Content / notes (optional)</label>
                <textarea
                  className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                  value={cContent} onChange={(e) => setCContent(e.target.value)}
                  rows={2}
                />
              </>
            )}

            {(cType === "link" || cType === "shopping") && (
              <>
                <label className="block text-xs font-medium text-text-muted">Estimated price (optional)</label>
                <div className="flex gap-2">
                  <input
                    className="flex-1 px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    type="number" value={cPrice} onChange={(e) => setCPrice(e.target.value)} placeholder="0.00"
                  />
                  <input
                    className="w-24 px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none"
                    type="text" value={cCurrency} onChange={(e) => setCCurrency(e.target.value)} placeholder="KES"
                  />
                </div>
                <p className="text-[10px] text-text-muted">No price means unknown &mdash; it is never treated as free.</p>
              </>
            )}

            <button
              type="submit"
              disabled={uploading}
              className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors disabled:opacity-50"
            >
              {uploading ? "Saving&hellip;" : "Save to inbox"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
