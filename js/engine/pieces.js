/** Official KAN pieces: names, six edge colors, rotations. */

export const PLAYERS = {
    WHITE: 'white',
    BLACK: 'black',
};

export const PLAYER_LABEL = {
    white: 'Blancas',
    black: 'Negras',
};

export const QUDAK_ID = 5;

export const COLORS = {
    orange: { id: 'orange', hex: '#ff5624' },
    magenta: { id: 'magenta', hex: '#872996' },
    green: { id: 'green', hex: '#44b94a' },
    gray: { id: 'gray', hex: '#c1cac8' },
    yellow: { id: 'yellow', hex: '#ffe951' },
    blue: { id: 'blue', hex: '#162061' },
};

/** Edge order: top_left, top_right, middle_right, bottom_right, bottom_left, middle_left. */
const { orange, magenta, green, gray, yellow, blue } = COLORS;

export const PIECE_DEFS = [
    { id: 1, name: 'Guyuk', edges: [orange, magenta, magenta, gray, green, orange] },
    { id: 2, name: 'Ogodei', edges: [orange, yellow, yellow, orange, green, gray] },
    { id: 3, name: 'Kublai', edges: [orange, yellow, green, magenta, gray, orange] },
    { id: 4, name: 'Temuyin', edges: [blue, blue, magenta, gray, green, orange] },
    { id: 5, name: 'Qudak', edges: [gray, green, magenta, orange, yellow, blue] },
    { id: 6, name: 'Yesugei', edges: [blue, gray, magenta, yellow, green, yellow] },
    { id: 7, name: 'Borte', edges: [blue, yellow, magenta, orange, green, orange] },
    { id: 8, name: 'Mongke', edges: [green, green, magenta, orange, blue, orange] },
    { id: 9, name: 'Jamuka', edges: [blue, yellow, orange, orange, gray, magenta] },
    { id: 10, name: 'Batu', edges: [blue, yellow, magenta, orange, green, orange] },
    { id: 11, name: 'Toghan', edges: [green, yellow, orange, magenta, blue, orange] },
];

export function pieceKey(player, pieceId) {
    return `${player}:${pieceId}`;
}

export function parsePieceKey(key) {
    const [player, id] = key.split(':');
    return { player, pieceId: Number(id) };
}

export function getDef(pieceId) {
    return PIECE_DEFS[pieceId - 1];
}

/** Colors after clockwise 60° steps. */
export function rotatedEdges(pieceId, rotation = 0) {
    const base = getDef(pieceId).edges;
    const rot = ((rotation % 6) + 6) % 6;
    return base.map((_, i) => base[(i - rot + 6) % 6]);
}

export function edgeColor(pieceId, rotation, dirIndex) {
    return rotatedEdges(pieceId, rotation)[dirIndex];
}

export function pieceImagePath(player, pieceId) {
    const folder = player === PLAYERS.BLACK ? 'FichasNegras' : 'FichasBlancas';
    const prefix = player === PLAYERS.BLACK ? 'black' : 'white';
    const file = pieceId === QUDAK_ID
        ? `${prefix}-Qudak.svg`
        : `${prefix}-${String(pieceId).padStart(2, '0')}.svg`;
    return `./imgs/${folder}/${file}`;
}

/** Hex vertices, pointy-top, viewBox 0 0 100 100. */
const HEX_VERTS = [
    [50, 0],
    [95, 25],
    [95, 75],
    [50, 100],
    [5, 75],
    [5, 25],
];

export function pieceSvgMarkup(player, pieceId, rotation = 0) {
    const edges = rotatedEdges(pieceId, rotation);
    const rim = player === PLAYERS.BLACK ? '#1a1208' : '#f7f1d8';
    const wedges = edges.map((color, i) => {
        const a = HEX_VERTS[i];
        const b = HEX_VERTS[(i + 1) % 6];
        return `<polygon points="50,50 ${a[0]},${a[1]} ${b[0]},${b[1]}" fill="${color.hex}"/>`;
    }).join('');
    const name = getDef(pieceId).name;
    const mark = pieceId === QUDAK_ID
        ? `<circle cx="50" cy="50" r="11" fill="${rim}" stroke="#c9a227" stroke-width="2"/>`
        : `<circle cx="50" cy="50" r="8" fill="${rim}"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-label="${name}">${wedges}<polygon points="50,0 95,25 95,75 50,100 5,75 5,25" fill="none" stroke="${rim}" stroke-width="3"/>${mark}</svg>`;
}

export function opponentOf(player) {
    return player === PLAYERS.WHITE ? PLAYERS.BLACK : PLAYERS.WHITE;
}
