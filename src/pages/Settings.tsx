import { useCallback, useEffect, useState } from 'react';
import {
    db,
    ensureDefaultLifeAreas,
    nowISO,
    localDateString,
    type LifeArea,
} from '@/db/database';
import { SyncCard } from '@/components/SyncCard';
import {
    exportSnapshot,
    validateSnapshot,
    importSnapshot,
    type SnapshotPreview,
} from '@/lib/backup';
import {
    THEMES,
    FONTS,
    SIZES,
    readStoredAppearance,
    saveAppearance,
    applyAppearance,
    type Appearance,
} from '@/lib/theme';
import { errMsg } from '@/lib/errors';

const inputCls =
    'w-full px-3 py-2 border border-border rounded-lg bg-surface focus:ring-2 focus:ring-primary outline-none';

function Card({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    return (
        <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
            <h2 className="mb-3 font-serif text-lg text-text">{title}</h2>
            {children}
        </section>
    );
}

export function SettingsPage() {
    const [savedAppearance, setSavedAppearance] = useState<Appearance>(
        readStoredAppearance
    );
    const [appearance, setAppearance] = useState<Appearance>(
        readStoredAppearance
    );
    const [savingAppearance, setSavingAppearance] = useState(false);
    const [areas, setAreas] = useState<LifeArea[]>([]);
    const [newArea, setNewArea] = useState('');
    const [editId, setEditId] = useState<string | null>(null);
    const [editName, setEditName] = useState('');

    const [lastExport, setLastExport] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const [fileText, setFileText] = useState<string | null>(null);
    const [fileName, setFileName] = useState('');
    const [preview, setPreview] = useState<SnapshotPreview | null>(null);
    const [confirmText, setConfirmText] = useState('');

    const loadAreas = useCallback(async () => {
        const all = await db.life_areas.toArray();
        setAreas(
            all
                .filter((a) => !a.archived)
                .sort((a, b) => a.name.localeCompare(b.name))
        );
    }, []);

    useEffect(() => {
        void loadAreas();
        db.settings
            .get('last_export')
            .then((s) => setLastExport((s?.value as string) ?? null));
    }, [loadAreas]);

    const updateAppearancePreview = (patch: Partial<Appearance>) => {
        const next = { ...appearance, ...patch };
        setAppearance(next);
        applyAppearance(next);
    };

    const saveAppearanceSettings = async () => {
        setSavingAppearance(true);
        setStatus(null);
        setError(null);
        try {
            const normalized = await saveAppearance({
                ...appearance,
                name: appearance.name.trim(),
            });
            setAppearance(normalized);
            setSavedAppearance(normalized);
            setStatus('Appearance settings saved.');
        } catch (e) {
            setError(errMsg(e, 'Could not save your appearance.'));
        } finally {
            setSavingAppearance(false);
        }
    };

    const resetAppearanceDraft = () => {
        setAppearance(savedAppearance);
        applyAppearance(savedAppearance);
        setStatus(null);
    };

    const appearanceDirty =
        appearance.theme !== savedAppearance.theme ||
        appearance.font !== savedAppearance.font ||
        appearance.size !== savedAppearance.size ||
        appearance.name.trim() !== savedAppearance.name;

    const addArea = async (e: React.FormEvent) => {
        e.preventDefault();
        const name = newArea.trim();
        if (!name) return;
        if (areas.some((a) => a.name.toLowerCase() === name.toLowerCase())) {
            setError('You already have a life area with that name.');
            return;
        }
        try {
            const now = nowISO();
            await db.life_areas.add({
                name,
                archived: false,
                created_at: now,
                updated_at: now,
            });
            setNewArea('');
            setError(null);
            await loadAreas();
        } catch (err) {
            setError(errMsg(err, 'Could not add the life area.'));
        }
    };

    const renameArea = async (id: string) => {
        const name = editName.trim();
        if (!name) return;
        try {
            await db.life_areas.update(id, { name, updated_at: nowISO() });
            setEditId(null);
            await loadAreas();
        } catch (err) {
            setError(errMsg(err, 'Could not rename the life area.'));
        }
    };

    const archiveArea = async (id: string) => {
        if (
            !window.confirm(
                'Hide this life area? Goals that use it keep their link.'
            )
        )
            return;
        try {
            await db.life_areas.update(id, {
                archived: true,
                updated_at: nowISO(),
            });
            await loadAreas();
        } catch (err) {
            setError(errMsg(err, 'Could not hide the life area.'));
        }
    };

    const handleExport = async () => {
        setBusy(true);
        setStatus(null);
        setError(null);
        try {
            const text = await exportSnapshot(db);
            const url = URL.createObjectURL(
                new Blob([text], { type: 'application/json' })
            );
            const a = document.createElement('a');
            a.href = url;
            a.download = `zoryn-backup-${localDateString(new Date())}.json`;
            a.click();
            URL.revokeObjectURL(url);
            const iso = nowISO();
            await db.settings.put({ key: 'last_export', value: iso });
            setLastExport(iso);
            setStatus(
                'Backup downloaded. Keep it somewhere safe, like your email or cloud drive.'
            );
        } catch (e) {
            setError(errMsg(e, 'Export failed.'));
        } finally {
            setBusy(false);
        }
    };

    const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setStatus(null);
        setError(null);
        setConfirmText('');
        try {
            const text = await file.text();
            setFileText(text);
            setFileName(file.name);
            setPreview(validateSnapshot(text));
        } catch (err) {
            setError(errMsg(err, 'Could not read that file.'));
        }
    };

    const handleRestore = async () => {
        if (!fileText) return;
        setBusy(true);
        setError(null);
        try {
            const result = await importSnapshot(db, fileText);
            if (!result.valid) {
                throw new Error(
                    result.errors.join(' ') || 'Restore failed.'
                );
            }
            setStatus('Backup restored. Reloading…');
            setTimeout(() => window.location.reload(), 800);
        } catch (err) {
            setError(
                errMsg(
                    err,
                    'Restore failed. Your current data was not changed.'
                )
            );
        } finally {
            setBusy(false);
        }
    };

    const daysSince = lastExport
        ? Math.floor((Date.now() - new Date(lastExport).getTime()) / 86_400_000)
        : null;
    const needsBackup = daysSince === null || daysSince >= 7;

    return (
        <div className="space-y-4 p-4 pb-24 sm:p-6">
            <h1 className="font-serif text-text">Settings</h1>

            {error && (
                <p
                    role="alert"
                    className="rounded-xl border border-error/20 bg-error/10 p-3 text-sm text-error"
                >
                    {error}
                </p>
            )}

            <Card title="Appearance">
                <label className="mb-1 block text-xs font-medium text-text-muted">
                    Your name (for the greeting)
                </label>
                <input
                    className={`${inputCls} mb-4`}
                    value={appearance.name}
                    onChange={(e) =>
                        updateAppearancePreview({ name: e.target.value })
                    }
                    maxLength={100}
                    placeholder="Optional"
                />

                <p className="mb-2 text-xs font-medium text-text-muted">
                    Colour theme
                </p>
                <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {THEMES.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => updateAppearancePreview({ theme: t.id })}
                            aria-pressed={appearance.theme === t.id}
                            className={`rounded-xl border p-3 text-left transition-colors ${
                                appearance.theme === t.id
                                    ? 'border-primary bg-primary/5'
                                    : 'border-border hover:bg-secondary/40'
                            }`}
                        >
                            <span className="mb-2 flex">
                                {t.swatch.map((c) => (
                                    <span
                                        key={c}
                                        className="-ml-1 h-6 w-6 rounded-full border border-border first:ml-0"
                                        style={{ backgroundColor: c }}
                                    />
                                ))}
                            </span>
                            <span className="text-sm text-text">
                                {t.name}
                                {appearance.theme === t.id ? ' ✓' : ''}
                            </span>
                        </button>
                    ))}
                </div>

                <p className="mb-2 text-xs font-medium text-text-muted">
                    Fonts
                </p>
                <div className="mb-4 grid gap-2 sm:grid-cols-2">
                    {FONTS.map((f) => (
                        <button
                            key={f.id}
                            type="button"
                            onClick={() => updateAppearancePreview({ font: f.id })}
                            aria-pressed={appearance.font === f.id}
                            className={`rounded-xl border p-3 text-left transition-colors ${
                                appearance.font === f.id
                                    ? 'border-primary bg-primary/5'
                                    : 'border-border hover:bg-secondary/40'
                            }`}
                        >
                            <span className="block text-sm text-text">
                                {f.name}
                                {appearance.font === f.id ? ' ✓' : ''}
                            </span>
                            <span className="block text-[11px] text-text-muted">
                                {f.sample}
                            </span>
                        </button>
                    ))}
                </div>

                <p className="mb-2 text-xs font-medium text-text-muted">
                    Text size
                </p>
                <div className="flex gap-2">
                    {SIZES.map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            onClick={() => updateAppearancePreview({ size: s.id })}
                            aria-pressed={appearance.size === s.id}
                            className={`flex-1 rounded-lg border px-3 py-2 text-sm ${
                                appearance.size === s.id
                                    ? 'border-primary bg-primary/10 text-primary'
                                    : 'border-border text-text-muted hover:bg-secondary'
                            }`}
                        >
                            {s.name}
                        </button>
                    ))}
                </div>

                <div className="mt-4 flex items-center gap-2">
                    <button
                        type="button"
                        onClick={saveAppearanceSettings}
                        disabled={!appearanceDirty || savingAppearance}
                        className="rounded-lg bg-primary px-3 py-2 text-sm text-surface disabled:opacity-40"
                    >
                        {savingAppearance ? 'Saving…' : 'Save appearance'}
                    </button>
                    <button
                        type="button"
                        onClick={resetAppearanceDraft}
                        disabled={!appearanceDirty || savingAppearance}
                        className="rounded-lg border border-border px-3 py-2 text-sm text-text-muted hover:bg-secondary disabled:opacity-40"
                    >
                        Reset
                    </button>
                    {appearanceDirty && (
                        <span className="text-xs text-text-muted">
                            Unsaved changes
                        </span>
                    )}
                </div>
                {status === 'Appearance settings saved.' && (
                    <p role="status" className="mt-3 text-sm text-success">
                        {status}
                    </p>
                )}
            </Card>

            <Card title="Life areas">
                {areas.length === 0 && (
                    <button
                        type="button"
                        onClick={async () => {
                            await ensureDefaultLifeAreas();
                            await loadAreas();
                        }}
                        className="mb-3 rounded-lg border border-primary px-3 py-2 text-xs text-primary"
                    >
                        Add suggested life areas
                    </button>
                )}
                <form onSubmit={addArea} className="mb-3 flex gap-2">
                    <input
                        className={inputCls}
                        value={newArea}
                        onChange={(e) => setNewArea(e.target.value)}
                        placeholder="Add an area, e.g. Family"
                        aria-label="New life area"
                    />
                    <button
                        type="submit"
                        className="rounded-lg bg-primary px-3 py-2 text-sm text-surface"
                    >
                        Add
                    </button>
                </form>
                <ul className="space-y-1">
                    {areas.map((a) => (
                        <li
                            key={a.id}
                            className="flex items-center gap-2 rounded-xl border border-border/70 px-3 py-2"
                        >
                            <span
                                className="h-3 w-3 shrink-0 rounded-full border border-border"
                                style={{
                                    backgroundColor: a.color || '#DCE6D8',
                                }}
                            />
                            {editId === a.id ? (
                                <>
                                    <input
                                        className="flex-1 rounded-md border border-border bg-surface px-2 py-1 text-sm"
                                        value={editName}
                                        onChange={(e) =>
                                            setEditName(e.target.value)
                                        }
                                        autoFocus
                                    />
                                    <button
                                        type="button"
                                        onClick={() => renameArea(a.id!)}
                                        className="text-xs text-primary"
                                    >
                                        Save
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setEditId(null)}
                                        className="text-xs text-text-muted"
                                    >
                                        Cancel
                                    </button>
                                </>
                            ) : (
                                <>
                                    <span className="flex-1 truncate text-sm text-text">
                                        {a.name}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setEditId(a.id!);
                                            setEditName(a.name);
                                        }}
                                        className="text-xs text-text-muted hover:text-text"
                                    >
                                        Rename
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => archiveArea(a.id!)}
                                        className="text-xs text-error"
                                    >
                                        Hide
                                    </button>
                                </>
                            )}
                        </li>
                    ))}
                </ul>
            </Card>

            <SyncCard />

            <Card title="Backup and restore">
                <p className="mb-3 text-xs text-text-muted">
                    Zoryn keeps everything on this device only. If you clear
                    your browser data or lose the phone, a backup file is the
                    only way back.{' '}
                    {lastExport
                        ? `Last backup: ${new Date(lastExport).toLocaleDateString()}.`
                        : "You haven't made a backup yet."}
                </p>
                {needsBackup && (
                    <p className="mb-3 rounded-xl bg-accent/40 p-3 text-xs text-text">
                        {daysSince === null
                            ? 'Make your first backup now.'
                            : `It's been ${daysSince} days since your last backup.`}
                    </p>
                )}
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={handleExport}
                        disabled={busy}
                        className="rounded-lg bg-primary px-3 py-2 text-sm text-surface disabled:opacity-50"
                    >
                        Download backup
                    </button>
                    <label className="cursor-pointer rounded-lg border border-border px-3 py-2 text-sm text-text hover:bg-secondary">
                        Choose backup file
                        <input
                            type="file"
                            accept=".json,application/json"
                            className="hidden"
                            onChange={handleFile}
                        />
                    </label>
                </div>

                {preview && (
                    <div className="mt-4 rounded-xl border border-border p-3">
                        <p className="text-sm text-text">
                            {fileName}:{' '}
                            {preview.valid
                                ? 'valid backup'
                                : 'cannot be restored'}
                        </p>
                        {preview.valid ? (
                            <p className="mt-1 text-[11px] text-text-muted">
                                {Object.entries(preview.counts)
                                    .filter(([, n]) => n > 0)
                                    .map(
                                        ([k, n]) =>
                                            `${k.replace(/_/g, ' ')}: ${n}`
                                    )
                                    .join(' · ') || 'No records'}
                            </p>
                        ) : (
                            <ul className="mt-1 list-disc pl-4 text-[11px] text-error">
                                {preview.errors.map((m) => (
                                    <li key={m}>{m}</li>
                                ))}
                            </ul>
                        )}
                        {preview.valid && (
                            <div className="mt-3 space-y-2">
                                <p className="text-xs text-text-muted">
                                    Restoring replaces everything currently in
                                    Zoryn. Type <strong>RESTORE</strong> to
                                    continue.
                                </p>
                                <input
                                    className={inputCls}
                                    value={confirmText}
                                    onChange={(e) =>
                                        setConfirmText(e.target.value)
                                    }
                                    aria-label="Type RESTORE to confirm"
                                />
                                <button
                                    type="button"
                                    onClick={handleRestore}
                                    disabled={busy || confirmText !== 'RESTORE'}
                                    className="rounded-lg bg-error px-3 py-2 text-sm text-surface disabled:opacity-40"
                                >
                                    Restore this backup
                                </button>
                            </div>
                        )}
                    </div>
                )}
                {status && (
                    <p role="status" className="mt-3 text-sm text-text">
                        {status}
                    </p>
                )}
            </Card>

            <Card title="About">
                <p className="text-xs text-text-muted">
                    Zoryn is a personal planner that works offline. Time zone
                    Africa/Nairobi, default currency KES. Your data is not sent
                    anywhere.
                </p>
            </Card>
        </div>
    );
}
