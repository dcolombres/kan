/** Axial hex geometry for a radius-3 board (37 cells), pointy-top. */

export const BOARD_RADIUS = 3;

/** Clockwise from top-left, matching piece edge colors. */
export const DIRECTIONS = [
    { key: 'top_left', q: 0, r: -1 },
    { key: 'top_right', q: 1, r: -1 },
    { key: 'middle_right', q: 1, r: 0 },
    { key: 'bottom_right', q: 0, r: 1 },
    { key: 'bottom_left', q: -1, r: 1 },
    { key: 'middle_left', q: -1, r: 0 },
];

export function cellId(q, r) {
    return `${q},${r}`;
}

export function parseCellId(id) {
    const [q, r] = id.split(',').map(Number);
    return { q, r };
}

export function inBoard(q, r, radius = BOARD_RADIUS) {
    return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= radius;
}

export function allCells(radius = BOARD_RADIUS) {
    const cells = [];
    for (let q = -radius; q <= radius; q++) {
        for (let r = -radius; r <= radius; r++) {
            if (inBoard(q, r, radius)) {
                cells.push({ q, r, id: cellId(q, r) });
            }
        }
    }
    return cells;
}

export function neighbor(q, r, dirIndex) {
    const d = DIRECTIONS[dirIndex];
    return { q: q + d.q, r: r + d.r, id: cellId(q + d.q, r + d.r), dirIndex };
}

export function neighborsOf(id) {
    const { q, r } = parseCellId(id);
    return DIRECTIONS.map((d, dirIndex) => {
        const nq = q + d.q;
        const nr = r + d.r;
        return {
            q: nq,
            r: nr,
            id: cellId(nq, nr),
            dirIndex,
            onBoard: inBoard(nq, nr),
        };
    });
}

export function oppositeDir(dirIndex) {
    return (dirIndex + 3) % 6;
}

export function cellLabel(id) {
    const { q, r } = parseCellId(id);
    const letter = String.fromCharCode(65 + q + BOARD_RADIUS);
    const number = r + BOARD_RADIUS + 1;
    return `${letter}${number}`;
}

/** Pointy-top pixel center relative to board origin. */
export function axialToPixel(q, r, size) {
    return {
        x: size * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r),
        y: size * ((3 / 2) * r),
    };
}

export const BOARD_CELLS = allCells();
export const BOARD_IDS = BOARD_CELLS.map((c) => c.id);
