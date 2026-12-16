export interface BoardRec {
    id: string;
    name: string;
    color?: string | null;
    cover_color?: string | null;
    cover_attachment_id?: string | null;
    parent_board_id?: string | null;
}

export function boardChildren(
    boards: BoardRec[]
): Map<string | null, BoardRec[]> {
    const ids = new Set(boards.map((b) => b.id));
    const map = new Map<string | null, BoardRec[]>();
    for (const b of boards) {
        const key =
            b.parent_board_id != null && ids.has(b.parent_board_id)
                ? b.parent_board_id
                : null;
        const list = map.get(key) ?? [];
        list.push(b);
        map.set(key, list);
    }
    for (const list of map.values())
        list.sort((a, b) => a.name.localeCompare(b.name));
    return map;
}

export function boardDescendants(id: string, boards: BoardRec[]): Set<string> {
    const map = boardChildren(boards);
    const out = new Set<string>();
    const walk = (x: string) => {
        for (const c of map.get(x) ?? []) {
            if (!out.has(c.id)) {
                out.add(c.id);
                walk(c.id);
            }
        }
    };
    walk(id);
    return out;
}

export function boardPath(id: string, boards: BoardRec[]): BoardRec[] {
    const byId = new Map(boards.map((b) => [b.id, b]));
    const seen = new Set<string>();
    const path: BoardRec[] = [];
    let cur = byId.get(id);
    while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        path.unshift(cur);
        cur = cur.parent_board_id ? byId.get(cur.parent_board_id) : undefined;
    }
    return path;
}

export function flattenBoards(
    boards: BoardRec[]
): { board: BoardRec; depth: number }[] {
    const map = boardChildren(boards);
    const out: { board: BoardRec; depth: number }[] = [];
    const seen = new Set<string>();
    const walk = (b: BoardRec, depth: number) => {
        if (seen.has(b.id)) return;
        seen.add(b.id);
        out.push({ board: b, depth });
        for (const c of map.get(b.id) ?? []) walk(c, depth + 1);
    };
    for (const r of map.get(null) ?? []) walk(r, 0);
    return out;
}
