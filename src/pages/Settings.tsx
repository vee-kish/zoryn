import { useState } from "react";
import { db, localDateString } from "@/db/database";
import { exportSnapshot, validateSnapshot, importSnapshot } from "@/lib/backup";

export function SettingsPage() {
  const [lastExport, setLastExport] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [preview, setPreview] = useState<{ valid: boolean; counts: Record<string, number>; errors: string[] } | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const handleExport = async () => {
    setExporting(true);
    setStatus(null);
    try {
      const text = await exportSnapshot(db);
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `zoryn-backup-${localDateString(new Date())}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setLastExport(new Date().toISOString());
      setStatus("Backup exported.");
    } catch (e) {
      setStatus("Export failed.");
      console.error(e);
    } finally {
      setExporting(false);
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFile(file);
    setPreview(null);
    setConfirmRestore(false);
    setStatus(null);
    const text = await file.text();
    const valid = validateSnapshot(text);
    setPreview(valid);
  };

  const handleImport = async () => {
    if (!importFile) return;
    setImporting(true);
    setStatus(null);
    try {
      const text = await importFile.text();
      await importSnapshot(db, text);
      setConfirmRestore(false);
      setImportFile(null);
      setPreview(null);
      setStatus("Backup restored. Reload to see all data.");
    } catch (e) {
      setStatus("Import failed.");
      console.error(e);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-6 pb-24">
      <h2 className="font-serif text-text">Settings</h2>
      <p className="text-text-muted">Timezone: Africa/Nairobi &middot; Default currency: KES</p>

      <div className="border border-border rounded-lg p-4">
        <h3 className="font-serif text-sm text-text mb-3">Backup & restore</h3>
        <p className="text-xs text-text-muted mb-3">
          Export all your data as a portable JSON file. Import restores from a backup file and replaces all current data.
          {lastExport ? ` Last export: ${lastExport}` : "No backup exported yet."}
        </p>

        <div className="mb-4 flex gap-2">
          <button
            onClick={handleExport}
            disabled={exporting}
            className="px-3 py-2 text-xs border border-border rounded-md text-text hover:bg-secondary transition-colors disabled:opacity-50"
          >
            {exporting ? "Exporting&hellip;" : "Export backup"}
          </button>
          <button
            onClick={() => document.getElementById("import-file")!.click()}
            disabled={importing}
            className="px-3 py-2 text-xs border border-border rounded-md text-text hover:bg-secondary transition-colors disabled:opacity-50"
          >
            {importing ? "Restoring…" : "Choose backup file"}
          </button>
          <input
            id="import-file"
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleFile}
          />
        </div>

        {preview !== null && (
          <div className="mb-3 p-3 rounded-lg border border-border bg-surface">
            <p className="text-xs text-text-muted mb-1">
              Preview: {preview.valid ? "Valid backup" : "Invalid backup"}
            </p>
            <p className="text-[10px] text-text-muted">
              {Object.entries(preview.counts).map(([k, v]) => `${k}: ${v}`).join(" &middot; ")}
            </p>
            {preview.errors.length > 0 && (
              <p className="text-[10px] text-error mt-1">{preview.errors.join(" ")}</p>
            )}
          </div>
        )}

        {preview && preview.valid && importFile && !confirmRestore ? (
          <div className="mb-3 p-3 rounded-lg border border-accent/40 bg-accent/10">
            <p className="text-xs text-text-muted mb-1">Importing will replace all current data. This cannot be undone.</p>
            <button
              onClick={() => setConfirmRestore(true)}
              className="px-3 py-2 text-xs border border-accent rounded-md text-accent hover:bg-accent/20 transition-colors"
            >
              Confirm restore
            </button>
          </div>
        ) : null}

        {confirmRestore ? (
          <div className="mb-3 p-3 rounded-lg border border-error/20 bg-error/10">
            <p className="text-xs text-text-muted mb-2">Type <span className="font-medium text-text">RESTORE</span> to confirm replacing all data:</p>
            <input
              className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary outline-none text-xs"
              value=""
              onChange={(e) => {
                if (e.target.value === "RESTORE") handleImport();
              }}
              placeholder="RESTORE"
            />
          </div>
        ) : null}

        {status && <p className="mt-2 text-xs text-text-muted">{status}</p>}
      </div>

      <div className="border border-border rounded-lg p-4">
        <h3 className="font-serif text-sm text-text mb-3">About</h3>
        <p className="text-xs text-text-muted">
          Zoryn is local-first. All data lives in your browser (IndexedDB). It is not synced across devices and browser
          data can be cleared. Always export a backup before clearing browser data.
        </p>
      </div>
    </div>
  );
}

