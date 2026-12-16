import { useEffect, useState } from 'react';
import type { SyncState } from 'dexie-cloud-addon';
import { db, cloudEnabled } from '@/db/database';

export function SyncCard() {
    const [syncState, setSyncState] = useState<SyncState | null>(null);
    const [syncError, setSyncError] = useState<string | null>(null);

    useEffect(() => {
        if (!cloudEnabled) return;
        const subscription = db.cloud.syncState.subscribe(setSyncState);
        return () => subscription.unsubscribe();
    }, []);

    const syncing =
        syncState?.phase === 'initial' ||
        syncState?.phase === 'pushing' ||
        syncState?.phase === 'pulling';
    const upToDate =
        syncState?.status === 'connected' && syncState.phase === 'in-sync';

    const syncNow = async () => {
        setSyncError(null);
        try {
            await db.cloud.sync();
        } catch (error) {
            setSyncError(
                error instanceof Error ? error.message : 'Sync failed.'
            );
        }
    };

    let status = 'Connecting to sync…';
    if (!cloudEnabled) status = 'Cloud sync is not configured.';
    else if (upToDate) status = 'Up to date';
    else if (syncing) status = 'Syncing…';
    else if (syncState?.status === 'offline')
        status = 'Offline; changes will sync when connected.';
    else if (syncState?.status === 'error') status = 'Sync error';
    else if (syncState?.status === 'disconnected')
        status = 'Disconnected; waiting to reconnect.';

    return (
        <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
            <div className="flex items-center justify-between gap-3">
                <div>
                    <h2 className="mb-1 font-serif text-lg text-text">
                        Sync
                    </h2>
                    <p
                        role="status"
                        aria-live="polite"
                        className="text-sm text-text-muted"
                    >
                        {status}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={syncNow}
                    disabled={!cloudEnabled || syncing}
                    className="rounded-lg border border-primary px-3 py-2 text-xs text-primary disabled:opacity-40"
                >
                    Sync now
                </button>
            </div>
            {syncError && (
                <p role="alert" className="mt-2 text-sm text-error">
                    {syncError}
                </p>
            )}
        </section>
    );
}
