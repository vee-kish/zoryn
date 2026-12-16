import { useState, useEffect, useCallback, useMemo } from 'react';
import {
    db,
    nowISO,
    todayISO,
    type Board,
    type CaptureItem,
} from '@/db/database';
import { boardSchema, captureItemCreateSchema } from '@/lib/schemas';
import { errMsg } from '@/lib/errors';
import { AttachmentImage } from '@/components/AttachmentImage';
import { compressImage } from '@/lib/images';
import {
    type BoardRec,
    boardChildren,
    boardDescendants,
    boardPath,
    flattenBoards,
} from '@/lib/boardTree';

const SWATCHES = [
    '#DCE6D8',
    '#EBCDD2',
    '#E8DCCB',
    '#C9D8C5',
    '#F3E3E0',
    '#D8CBBE',
];
const TYPE_LABEL: Record<string, string> = {
    link: 'Link',
    image: 'Image',
    text: 'Text idea',
    task: 'Task',
    shopping: 'Shopping',
    accomplishment: 'Done',
};
const inputCls =
    'w-full px-3 py-2 border border-border rounded-lg bg-surface focus:ring-2 focus:ring-primary outline-none';

const indent = (d: number) => '\u00A0\u00A0'.repeat(d) + (d > 0 ? '↳ ' : '');

function normalizeUrl(u: string): string | undefined {
    const t = u.trim();
    if (!t) return undefined;
    return /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`;
}

type Link = { board_id: string; capture_item_id: string };

function Cover({ board, className }: { board: Board; className: string }) {
    return (
        <div
            className={`relative overflow-hidden ${className}`}
            style={{
                backgroundColor: board.cover_color || board.color || '#DCE6D8',
            }}
        >
            {board.cover_attachment_id != null && (
                <AttachmentImage
                    id={board.cover_attachment_id}
                    className="absolute inset-0 h-full w-full object-cover"
                />
            )}
        </div>
    );
}

export function VisionPage() {
    const [boards, setBoards] = useState<Board[]>([]);
    const [allItems, setAllItems] = useState<CaptureItem[]>([]);
    const [links, setLinks] = useState<Link[]>([]);
    const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [include, setInclude] = useState(true);

    const [openCreate, setOpenCreate] = useState(false);
    const [createParent, setCreateParent] = useState<string | null>(null);
    const [bName, setBName] = useState('');
    const [bColor, setBColor] = useState(SWATCHES[0]);
    const [bCover, setBCover] = useState<File | null>(null);

    const [openEdit, setOpenEdit] = useState(false);
    const [eName, setEName] = useState('');
    const [eParent, setEParent] = useState('');

    const [openAdd, setOpenAdd] = useState(false);
    const [aTitle, setATitle] = useState('');
    const [aUrl, setAUrl] = useState('');
    const [aContent, setAContent] = useState('');
    const [aPrice, setAPrice] = useState('');
    const [aCurrency, setACurrency] = useState('KES');
    const [aFile, setAFile] = useState<File | null>(null);

    const loadData = useCallback(async () => {
        try {
            const [bs, its, ls] = await Promise.all([
                db.boards.toArray(),
                db.capture_items.toArray(),
                db.board_items.toArray(),
            ]);
            bs.sort((a, b) => a.name.localeCompare(b.name));
            setBoards(bs);
            setAllItems(its);
            setLinks(ls as unknown as Link[]);
        } catch (e) {
            setError(errMsg(e, 'Failed to load boards.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    const recs = useMemo(() => boards as unknown as BoardRec[], [boards]);
    const kids = useMemo(() => boardChildren(recs), [recs]);
    const itemMap = useMemo(
        () => new Map(allItems.map((i) => [i.id as string, i])),
        [allItems]
    );
    const byBoard = useMemo(() => {
        const m = new Map<string, Set<string>>();
        for (const l of links) {
            const s = m.get(l.board_id) ?? new Set<string>();
            s.add(l.capture_item_id);
            m.set(l.board_id, s);
        }
        return m;
    }, [links]);

    const subtreeIds = (id: string) => {
        const s = new Set<string>(byBoard.get(id));
        for (const d of boardDescendants(id, recs))
            byBoard.get(d)?.forEach((x) => s.add(x));
        return s;
    };

    const storeImage = (blob: Blob, name: string, now: string) =>
        db.attachments.add({
            filename: name,
            mime_type: blob.type || 'image/jpeg',
            size: blob.size,
            blob,
            created_at: now,
        } as any) as Promise<string>;

    const resetCreate = () => {
        setOpenCreate(false);
        setBName('');
        setBColor(SWATCHES[0]);
        setBCover(null);
        setCreateParent(null);
    };

    const startCreate = (parent: string | null) => {
        if (openCreate && createParent === parent) {
            resetCreate();
            return;
        }
        setCreateParent(parent);
        setOpenCreate(true);
        setOpenEdit(false);
        setOpenAdd(false);
    };

    const createBoard = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        try {
            const now = nowISO();
            const p = boardSchema.parse({
                name: bName.trim(),
                color: bColor,
                cover_color: bColor,
                parent_board_id: createParent,
                created_at: now,
                updated_at: now,
            });
            const coverBlob = bCover ? await compressImage(bCover) : null;
            await db.transaction('rw', db.boards, db.attachments, async () => {
                const coverId = coverBlob
                    ? await storeImage(coverBlob, bCover!.name, now)
                    : undefined;
                await db.boards.add({
                    ...p,
                    cover_attachment_id: coverId,
                });
            });
            resetCreate();
            await loadData();
        } catch (err) {
            setError(errMsg(err, 'Failed to create board.'));
        }
    };

    const saveEdit = async (board: Board, e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        try {
            const now = nowISO();
            const p = boardSchema.parse({
                name: eName.trim(),
                parent_board_id: eParent || null,
                created_at: now,
                updated_at: now,
            });
            await db.boards.update(board.id!, {
                name: p.name,
                parent_board_id: p.parent_board_id,
                updated_at: now,
            });
            setOpenEdit(false);
            await loadData();
        } catch (err) {
            setError(errMsg(err, 'Failed to save the board.'));
        }
    };

    const changeCover = async (board: Board, file: File) => {
        try {
            const now = nowISO();
            const blob = await compressImage(file);
            await db.transaction('rw', db.boards, db.attachments, async () => {
                const id = await storeImage(blob, file.name, now);
                if (board.cover_attachment_id != null)
                    await db.attachments.delete(board.cover_attachment_id);
                await db.boards.update(board.id!, {
                    cover_attachment_id: id,
                    updated_at: now,
                });
            });
            await loadData();
        } catch (err) {
            setError(errMsg(err, 'Failed to change cover.'));
        }
    };

    const changeColor = async (board: Board, color: string) => {
        try {
            await db.boards.update(board.id!, {
                color,
                cover_color: color,
                updated_at: nowISO(),
            });
            await loadData();
        } catch (err) {
            setError(errMsg(err, 'Failed to change color.'));
        }
    };

    const deleteBoard = async (board: Board) => {
        if (
            !window.confirm(
                `Delete "${board.name}"? Its sub-boards move up one level. Items stay saved; ones only on this board go back to your inbox.`
            )
        )
            return;
        const up = board.parent_board_id ?? null;
        try {
            await db.transaction(
                'rw',
                db.boards,
                db.board_items,
                db.attachments,
                db.capture_items,
                async () => {
                    const mine = await db.board_items
                        .where('board_id')
                        .equals(board.id!)
                        .toArray();
                    await db.boards
                        .filter((b) => b.parent_board_id === board.id)
                        .modify({ parent_board_id: up });
                    await db.board_items
                        .where('board_id')
                        .equals(board.id!)
                        .delete();
                    for (const l of mine) {
                        const left = await db.board_items
                            .where('capture_item_id')
                            .equals(l.capture_item_id)
                            .count();
                        if (left === 0)
                            await db.capture_items.update(l.capture_item_id, {
                                status: 'inbox',
                                updated_at: nowISO(),
                            });
                    }
                    if (board.cover_attachment_id != null)
                        await db.attachments.delete(board.cover_attachment_id);
                    await db.boards.delete(board.id!);
                }
            );
            setActiveBoardId(up);
            setOpenEdit(false);
            await loadData();
        } catch (err) {
            setError(errMsg(err, 'Failed to delete board.'));
        }
    };

    const addToBoard = async (itemId: string, boardId: string | null) => {
        if (boardId == null) return;
        try {
            await db.transaction(
                'rw',
                db.board_items,
                db.capture_items,
                async () => {
                    await db.board_items.put({
                        board_id: boardId,
                        capture_item_id: itemId,
                    });
                    await db.capture_items.update(itemId, {
                        status: 'organized',
                        updated_at: nowISO(),
                    });
                }
            );
            await loadData();
        } catch (err) {
            setError(errMsg(err, 'Failed to add item to board.'));
        }
    };

    const removeFromBoard = async (itemId: string) => {
        if (activeBoardId == null) return;
        try {
            await db.board_items.delete([activeBoardId, itemId]);
            const left = await db.board_items
                .where('capture_item_id')
                .equals(itemId)
                .count();
            if (left === 0)
                await db.capture_items.update(itemId, {
                    status: 'inbox',
                    updated_at: nowISO(),
                });
            await loadData();
        } catch (err) {
            setError(errMsg(err, 'Failed to remove item.'));
        }
    };

    const createItemOnBoard = async (e: React.FormEvent) => {
        e.preventDefault();
        if (activeBoardId == null) return;
        setError(null);
        try {
            const now = nowISO();
            const url = normalizeUrl(aUrl);
            const type: CaptureItem['type'] = aFile
                ? 'image'
                : url
                  ? 'link'
                  : 'text';
            const price = aPrice.trim() === '' ? undefined : Number(aPrice);
            const base = {
                type,
                title: aTitle.trim() || undefined,
                content: aContent.trim() || undefined,
                url,
                price,
                currency:
                    price !== undefined
                        ? aCurrency.trim().toUpperCase()
                        : undefined,
                status: 'organized' as const,
                date: todayISO(),
                created_at: now,
                updated_at: now,
            };
            captureItemCreateSchema.parse({
                ...base,
                image_attachment_id: aFile ? 'pending' : undefined,
            });
            const blob = aFile ? await compressImage(aFile) : null;
            await db.transaction(
                'rw',
                db.capture_items,
                db.attachments,
                db.board_items,
                async () => {
                    const imageId = blob
                        ? await storeImage(blob, aFile!.name, now)
                        : undefined;
                    const id = (await db.capture_items.add({
                        ...base,
                        image_attachment_id: imageId,
                    } as any)) as string;
                    await db.board_items.put({
                        board_id: activeBoardId,
                        capture_item_id: id,
                    });
                }
            );
            setOpenAdd(false);
            setATitle('');
            setAUrl('');
            setAContent('');
            setAPrice('');
            setACurrency('KES');
            setAFile(null);
            await loadData();
        } catch (err) {
            setError(errMsg(err, 'Failed to add item.'));
        }
    };

    const createGoalFromItem = async (item: CaptureItem) => {
        try {
            const now = nowISO();
            const goalId = (await db.goals.add({
                title:
                    item.title || item.url || item.content || 'Goal from board',
                description: item.content || undefined,
                status: 'not_started',
                priority: 'medium',
                progress_method: 'task_based',
                horizon: 'open',
                parent_goal_id: null,
                created_at: now,
                updated_at: now,
            } as any)) as string;
            await db.capture_items.update(item.id!, {
                goal_id: goalId,
                updated_at: now,
            });
            await loadData();
        } catch (err) {
            setError(errMsg(err, 'Failed to create goal.'));
        }
    };

    const boardCard = (b: Board) => {
        const n = subtreeIds(b.id!).size;
        const subs = (kids.get(b.id!) ?? []).length;
        return (
            <button
                key={b.id}
                type="button"
                onClick={() => {
                    setActiveBoardId(b.id!);
                    setOpenAdd(false);
                    setOpenEdit(false);
                    setOpenCreate(false);
                }}
                className="text-left rounded-2xl border border-border bg-surface overflow-hidden hover:border-primary/50 transition-colors"
            >
                <Cover board={b} className="h-28" />
                <div className="p-3">
                    <p className="font-serif text-text truncate">{b.name}</p>
                    <p className="text-[11px] text-text-muted">
                        {subs} sub-board{subs === 1 ? '' : 's'} · {n} item
                        {n === 1 ? '' : 's'}
                    </p>
                </div>
            </button>
        );
    };

    const createForm = (
        <form
            onSubmit={createBoard}
            className="mb-6 p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3"
        >
            <h3 className="font-serif text-text">
                {createParent ? 'New sub-board' : 'New board'}
            </h3>
            <label className="block text-xs font-medium text-text-muted">
                Board name
            </label>
            <input
                className={inputCls}
                value={bName}
                onChange={(e) => setBName(e.target.value)}
                placeholder={createParent ? 'e.g. Bedroom' : 'e.g. First home'}
                required
            />
            <label className="block text-xs font-medium text-text-muted">
                Cover color
            </label>
            <div className="flex gap-2 flex-wrap">
                {SWATCHES.map((c) => (
                    <button
                        key={c}
                        type="button"
                        onClick={() => setBColor(c)}
                        aria-label={`Color ${c}`}
                        aria-pressed={bColor === c}
                        className={`h-9 w-9 rounded-full border-2 ${bColor === c ? 'border-primary' : 'border-border'}`}
                        style={{ backgroundColor: c }}
                    />
                ))}
            </div>
            <label className="block text-xs font-medium text-text-muted">
                Cover image (optional)
            </label>
            <input
                type="file"
                accept="image/*"
                onChange={(e) => setBCover(e.target.files?.[0] ?? null)}
                className="block w-full text-sm text-text-muted"
            />
            {error && (
                <p role="alert" className="text-sm text-error">
                    {error}
                </p>
            )}
            <button
                type="submit"
                className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors"
            >
                {createParent ? 'Create sub-board' : 'Create board'}
            </button>
        </form>
    );

    if (loading) {
        return (
            <div className="p-6">
                <p className="text-text-muted">Loading boards…</p>
            </div>
        );
    }

    const board = boards.find((b) => b.id === activeBoardId);

    if (!board) {
        const top = (kids.get(null) ?? []) as unknown as Board[];
        return (
            <div className="p-4 sm:p-6 pb-24">
                <div className="mb-6 flex items-center justify-between gap-3">
                    <h1 className="font-serif text-text">Vision boards</h1>
                    <button
                        type="button"
                        onClick={() => startCreate(null)}
                        className="px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
                    >
                        {openCreate ? 'Close' : '+ Board'}
                    </button>
                </div>

                {openCreate && createForm}

                {!openCreate && error && (
                    <p role="alert" className="mb-4 text-sm text-error">
                        {error}
                    </p>
                )}

                {top.length === 0 ? (
                    <div className="p-8 rounded-2xl border border-dashed border-border bg-surface text-center">
                        <p className="text-text-muted">
                            No boards yet. Create one to start collecting
                            inspiration, like "First home".
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {top.map(boardCard)}
                    </div>
                )}
            </div>
        );
    }

    const path = boardPath(board.id!, recs);
    const parentBoard = board.parent_board_id
        ? boards.find((b) => b.id === board.parent_board_id)
        : undefined;
    const subBoards = (kids.get(board.id!) ?? []) as unknown as Board[];
    const directIds = new Set<string>(byBoard.get(board.id!));
    const visibleIds = include ? subtreeIds(board.id!) : directIds;
    const visibleItems = [...visibleIds]
        .map((id) => itemMap.get(id))
        .filter(Boolean) as CaptureItem[];
    const addable = allItems.filter((i) => !directIds.has(i.id as string));

    const totals: Record<string, number> = {};
    let unknown = 0;
    for (const it of visibleItems) {
        if (it.price == null) unknown++;
        else {
            const cur = (it.currency || 'KES').toUpperCase();
            totals[cur] = (totals[cur] ?? 0) + it.price;
        }
    }

    const blockedForMove = new Set<string>([
        board.id!,
        ...boardDescendants(board.id!, recs),
    ]);
    const moveRows = flattenBoards(recs).filter(
        (r) => !blockedForMove.has(r.board.id)
    );
    const allRows = flattenBoards(recs);

    return (
        <div className="pb-24">
            <Cover board={board} className="h-36" />
            <div className="p-4 sm:p-6">
                <nav
                    aria-label="Board path"
                    className="mb-2 flex flex-wrap items-center gap-1 text-[11px] text-text-muted"
                >
                    <button
                        type="button"
                        onClick={() => setActiveBoardId(null)}
                        className="hover:text-text"
                    >
                        Vision
                    </button>
                    {path.map((b) => (
                        <span key={b.id} className="flex items-center gap-1">
                            <span aria-hidden="true">›</span>
                            <button
                                type="button"
                                onClick={() => setActiveBoardId(b.id)}
                                className={
                                    b.id === board.id
                                        ? 'text-text'
                                        : 'hover:text-text'
                                }
                            >
                                {b.name}
                            </button>
                        </span>
                    ))}
                </nav>

                <div className="mb-4 flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setActiveBoardId(board.parent_board_id ?? null);
                            setOpenAdd(false);
                            setOpenEdit(false);
                            setOpenCreate(false);
                        }}
                        className="px-3 py-2 border border-border rounded-md text-text hover:bg-secondary"
                    >
                        ← {parentBoard ? parentBoard.name : 'Boards'}
                    </button>
                    <h1 className="font-serif text-text truncate">
                        {board.name}
                    </h1>
                </div>

                {error && (
                    <p role="alert" className="mb-4 text-sm text-error">
                        {error}
                    </p>
                )}

                <div className="mb-4 flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setOpenAdd((o) => !o);
                            setOpenCreate(false);
                            setOpenEdit(false);
                        }}
                        className="px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
                    >
                        {openAdd ? 'Close' : '+ New item'}
                    </button>
                    <button
                        type="button"
                        onClick={() => startCreate(board.id!)}
                        className="px-3 py-2 text-xs border border-primary text-primary rounded-lg hover:bg-primary hover:text-surface transition-colors"
                    >
                        {openCreate ? 'Close' : '+ Sub-board'}
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setOpenEdit((o) => !o);
                            setEName(board.name);
                            setEParent(board.parent_board_id ?? '');
                            setOpenAdd(false);
                            setOpenCreate(false);
                        }}
                        className="px-3 py-2 text-xs border border-border rounded-lg text-text hover:bg-secondary"
                    >
                        Edit
                    </button>
                    <label className="px-3 py-2 text-xs border border-border rounded-lg text-text hover:bg-secondary cursor-pointer">
                        Change cover
                        <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void changeCover(board, f);
                            }}
                        />
                    </label>
                    <button
                        type="button"
                        onClick={() => deleteBoard(board)}
                        className="px-3 py-2 text-xs border border-error text-error rounded-lg hover:bg-error/10"
                    >
                        Delete board
                    </button>
                </div>

                <div className="mb-6 flex gap-2 flex-wrap">
                    {SWATCHES.map((c) => (
                        <button
                            key={c}
                            type="button"
                            onClick={() => changeColor(board, c)}
                            aria-label={`Set color ${c}`}
                            className="h-7 w-7 rounded-full border border-border"
                            style={{ backgroundColor: c }}
                        />
                    ))}
                </div>

                {openCreate && createForm}

                {openEdit && (
                    <form
                        onSubmit={(e) => saveEdit(board, e)}
                        className="mb-6 p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3"
                    >
                        <h3 className="font-serif text-text">Edit board</h3>
                        <input
                            className={inputCls}
                            value={eName}
                            onChange={(e) => setEName(e.target.value)}
                            required
                            aria-label="Board name"
                        />
                        <label className="block text-[11px] text-text-muted">
                            Part of
                            <select
                                className={`${inputCls} mt-1`}
                                value={eParent}
                                onChange={(e) => setEParent(e.target.value)}
                            >
                                <option value="">Top level</option>
                                {moveRows.map(({ board: b, depth }) => (
                                    <option key={b.id} value={b.id}>
                                        {indent(depth)}
                                        {b.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <div className="flex gap-2">
                            <button
                                type="submit"
                                className="flex-1 px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover"
                            >
                                Save
                            </button>
                            <button
                                type="button"
                                onClick={() => setOpenEdit(false)}
                                className="px-3 py-2 border border-border rounded-lg text-text hover:bg-secondary"
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                )}

                {openAdd && (
                    <form
                        onSubmit={createItemOnBoard}
                        className="mb-6 p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3"
                    >
                        <input
                            className={inputCls}
                            value={aTitle}
                            onChange={(e) => setATitle(e.target.value)}
                            placeholder="Title (optional)"
                        />
                        <input
                            className={inputCls}
                            value={aUrl}
                            onChange={(e) => setAUrl(e.target.value)}
                            placeholder="Link (optional)"
                            inputMode="url"
                        />
                        <textarea
                            className={inputCls}
                            rows={2}
                            value={aContent}
                            onChange={(e) => setAContent(e.target.value)}
                            placeholder="Notes (optional)"
                        />
                        <div className="grid grid-cols-3 gap-3">
                            <label className="col-span-2 text-[11px] text-text-muted">
                                Price (optional)
                                <input
                                    className={inputCls}
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={aPrice}
                                    onChange={(e) => setAPrice(e.target.value)}
                                />
                            </label>
                            <label className="text-[11px] text-text-muted">
                                Currency
                                <input
                                    className={inputCls}
                                    maxLength={3}
                                    value={aCurrency}
                                    onChange={(e) =>
                                        setACurrency(e.target.value)
                                    }
                                />
                            </label>
                        </div>
                        <input
                            type="file"
                            accept="image/*"
                            onChange={(e) =>
                                setAFile(e.target.files?.[0] ?? null)
                            }
                            className="block w-full text-sm text-text-muted"
                        />
                        <p className="text-[11px] text-text-muted">
                            A link, an image or some text is enough. No price
                            needed.
                        </p>
                        <button
                            type="submit"
                            className="w-full px-3 py-2 bg-primary text-surface rounded-lg font-medium hover:bg-primary-hover transition-colors"
                        >
                            Add to board
                        </button>
                    </form>
                )}

                <h2 className="font-serif text-lg text-text mb-3">
                    Sub-boards
                </h2>
                {subBoards.length === 0 ? (
                    <p className="mb-6 text-sm text-text-muted">
                        No sub-boards yet. Add rooms, themes or stages, like
                        Bedroom or Kitchen.
                    </p>
                ) : (
                    <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {subBoards.map(boardCard)}
                    </div>
                )}

                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-serif text-lg text-text">
                        Items{' '}
                        <span className="text-sm text-text-muted">
                            ({visibleItems.length})
                        </span>
                    </h2>
                    {subBoards.length > 0 && (
                        <label className="flex items-center gap-1 text-[11px] text-text-muted">
                            <input
                                type="checkbox"
                                checked={include}
                                onChange={(e) => setInclude(e.target.checked)}
                            />
                            Include sub-boards
                        </label>
                    )}
                </div>

                {Object.keys(totals).length > 0 && (
                    <div className="mb-3 rounded-xl border border-border bg-surface p-3 text-sm text-text">
                        <p className="text-[11px] text-text-muted">
                            Estimated cost
                            {include && subBoards.length > 0
                                ? ' (with sub-boards)'
                                : ''}
                        </p>
                        <p>
                            {Object.entries(totals)
                                .map(([c, v]) => `${c} ${v}`)
                                .join('  ·  ')}
                        </p>
                        {unknown > 0 && (
                            <p className="text-[11px] text-text-muted">
                                {unknown} item{unknown === 1 ? '' : 's'} without
                                a price, not counted as zero. Currencies are
                                kept separate.
                            </p>
                        )}
                    </div>
                )}

                {visibleItems.length === 0 ? (
                    <div className="p-8 rounded-2xl border border-dashed border-border bg-surface text-center">
                        <p className="text-text-muted">
                            This board is empty. Add a new item or one from your
                            captures.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {visibleItems.map((it) => {
                            const onNames = links
                                .filter((l) => l.capture_item_id === it.id)
                                .map(
                                    (l) =>
                                        boards.find((b) => b.id === l.board_id)
                                            ?.name
                                )
                                .filter(Boolean);
                            return (
                                <div
                                    key={it.id}
                                    className="rounded-2xl border border-border bg-surface overflow-hidden flex flex-col"
                                >
                                    {it.image_attachment_id != null && (
                                        <AttachmentImage
                                            id={it.image_attachment_id}
                                            className="h-32 w-full object-cover"
                                        />
                                    )}
                                    <div className="p-3 flex-1 flex flex-col gap-1">
                                        <p className="text-text font-medium text-sm line-clamp-2">
                                            {it.title ||
                                                it.url ||
                                                it.content ||
                                                '(untitled)'}
                                        </p>
                                        <p className="text-[11px] text-text-muted truncate">
                                            {TYPE_LABEL[it.type] ?? it.type}
                                            {it.url ? ` · ${it.url}` : ''}
                                        </p>
                                        {it.price != null && (
                                            <p className="text-[11px] text-text-muted">
                                                Est. {it.currency ?? ''}{' '}
                                                {it.price}
                                            </p>
                                        )}
                                        {it.goal_id != null && (
                                            <p className="text-[11px] text-primary">
                                                Linked to a goal
                                            </p>
                                        )}
                                        <p className="text-[10px] text-text-muted truncate">
                                            On: {onNames.join(', ')}
                                        </p>
                                        <select
                                            className="mt-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px]"
                                            value=""
                                            onChange={(e) =>
                                                e.target.value &&
                                                addToBoard(
                                                    it.id as string,
                                                    e.target.value
                                                )
                                            }
                                            aria-label="Also add to another board"
                                        >
                                            <option value="">
                                                Also add to…
                                            </option>
                                            {allRows
                                                .filter(
                                                    (r) =>
                                                        !links.some(
                                                            (l) =>
                                                                l.capture_item_id ===
                                                                    it.id &&
                                                                l.board_id ===
                                                                    r.board.id
                                                        )
                                                )
                                                .map(({ board: b, depth }) => (
                                                    <option
                                                        key={b.id}
                                                        value={b.id}
                                                    >
                                                        {indent(depth)}
                                                        {b.name}
                                                    </option>
                                                ))}
                                        </select>
                                        <div className="mt-auto pt-2 flex gap-1">
                                            {it.goal_id == null && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        createGoalFromItem(it)
                                                    }
                                                    className="flex-1 px-2 py-1 text-[11px] border border-primary rounded-md text-primary hover:bg-primary/10"
                                                >
                                                    Make goal
                                                </button>
                                            )}
                                            {directIds.has(it.id as string) && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        removeFromBoard(
                                                            it.id as string
                                                        )
                                                    }
                                                    className="px-2 py-1 text-[11px] border border-border rounded-md text-text-muted hover:bg-secondary"
                                                >
                                                    Remove
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                <h2 className="font-serif text-lg text-text mt-8 mb-3">
                    Add from your captures
                </h2>
                {addable.length === 0 ? (
                    <p className="text-text-muted">
                        Everything you've captured is already on this board.
                    </p>
                ) : (
                    <ul className="space-y-2">
                        {addable.map((it) => (
                            <li
                                key={it.id}
                                className="p-2 rounded-xl border border-border bg-surface flex items-center gap-3"
                            >
                                {it.image_attachment_id != null && (
                                    <AttachmentImage
                                        id={it.image_attachment_id}
                                        className="h-10 w-10 rounded-lg object-cover shrink-0"
                                    />
                                )}
                                <p className="flex-1 text-text text-sm truncate">
                                    {it.title ||
                                        it.url ||
                                        it.content ||
                                        '(untitled)'}
                                </p>
                                <button
                                    type="button"
                                    onClick={() =>
                                        addToBoard(it.id as string, board.id!)
                                    }
                                    className="px-2 py-1 text-xs border border-primary rounded-md text-primary hover:bg-primary/10"
                                >
                                    Add
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
