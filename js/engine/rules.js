import {
    BOARD_IDS,
    neighborsOf,
    oppositeDir,
} from './hex.js';
import {
    PLAYERS,
    QUDAK_ID,
    getDef,
    pieceKey,
    opponentOf,
    edgeColor,
} from './pieces.js';

export { PLAYERS, QUDAK_ID, pieceKey, opponentOf } from './pieces.js';

export const WIN_REASONS = {
    FLOWER: 'flower',
    HAND: 'hand',
    QUDAK: 'qudak',
};

export function createGame() {
    const pieces = {};
    for (const player of [PLAYERS.WHITE, PLAYERS.BLACK]) {
        for (let id = 1; id <= 11; id++) {
            pieces[pieceKey(player, id)] = {
                player,
                pieceId: id,
                cellId: null,
                rotation: 0,
            };
        }
    }
    return {
        turn: PLAYERS.WHITE,
        firstTurn: { white: true, black: true },
        pieces,
        cells: {},
        winner: null,
        lastAction: null,
        captured: [],
    };
}

export function cloneState(state) {
    return structuredClone(state);
}

export function pieceAt(state, cellId) {
    const key = state.cells[cellId];
    return key ? state.pieces[key] : null;
}

export function ownPieces(state, player) {
    return Object.values(state.pieces).filter((p) => p.player === player);
}

export function piecesOnBoard(state, player) {
    return ownPieces(state, player).filter((p) => p.cellId != null);
}

export function piecesInHand(state, player) {
    return ownPieces(state, player).filter((p) => p.cellId == null);
}

export function isFirstTurn(state, player = state.turn) {
    return state.firstTurn[player];
}

export function isPlacementLegal(state, pieceId, cellId, rotation, movingFrom = null) {
    if (!BOARD_IDS.includes(cellId)) return false;
    const occupant = state.cells[cellId];
    if (occupant) {
        const occ = state.pieces[occupant];
        if (!(movingFrom && occ.pieceId === pieceId && occ.player === state.turn && occ.cellId === movingFrom)) {
            return false;
        }
    }

    for (const n of neighborsOf(cellId)) {
        if (!n.onBoard) continue;
        if (movingFrom && n.id === movingFrom) continue;
        const other = pieceAt(state, n.id);
        if (!other) continue;
        const myColor = edgeColor(pieceId, rotation, n.dirIndex);
        const theirColor = edgeColor(other.pieceId, other.rotation, oppositeDir(n.dirIndex));
        if (myColor.id !== theirColor.id) return false;
    }
    return true;
}

function emptyCells(state, except = null) {
    return BOARD_IDS.filter((id) => !state.cells[id] || id === except);
}

export function legalActions(state) {
    if (state.winner) return [];
    const player = state.turn;
    const actions = [];

    if (isFirstTurn(state, player)) {
        const qudak = state.pieces[pieceKey(player, QUDAK_ID)];
        if (qudak.cellId == null) {
            for (const cell of emptyCells(state)) {
                for (let rotation = 0; rotation < 6; rotation++) {
                    if (isPlacementLegal(state, QUDAK_ID, cell, rotation)) {
                        actions.push({ type: 'place', player, pieceId: QUDAK_ID, cellId: cell, rotation });
                    }
                }
            }
        }
        return actions;
    }

    for (const piece of piecesInHand(state, player)) {
        for (const cell of emptyCells(state)) {
            for (let rotation = 0; rotation < 6; rotation++) {
                if (isPlacementLegal(state, piece.pieceId, cell, rotation)) {
                    actions.push({ type: 'place', player, pieceId: piece.pieceId, cellId: cell, rotation });
                }
            }
        }
    }

    for (const piece of piecesOnBoard(state, player)) {
        actions.push({ type: 'remove', player, pieceId: piece.pieceId, cellId: piece.cellId });
        for (const cell of emptyCells(state, piece.cellId)) {
            if (cell === piece.cellId) continue;
            for (let rotation = 0; rotation < 6; rotation++) {
                if (isPlacementLegal(state, piece.pieceId, cell, rotation, piece.cellId)) {
                    actions.push({
                        type: 'move',
                        player,
                        pieceId: piece.pieceId,
                        fromCellId: piece.cellId,
                        cellId: cell,
                        rotation,
                    });
                }
            }
        }
    }

    return actions;
}

export function legalCellsFor(state, pieceId, rotation, movingFrom = null) {
    const piece = state.pieces[pieceKey(state.turn, pieceId)];
    if (!piece) return [];
    return emptyCells(state, movingFrom).filter((cell) => {
        if (movingFrom && cell === movingFrom) return false;
        return isPlacementLegal(state, pieceId, cell, rotation, movingFrom);
    });
}

function enemyNeighborCount(state, cellId, player, skipCell = null) {
    let count = 0;
    for (const n of neighborsOf(cellId)) {
        if (!n.onBoard || n.id === skipCell) continue;
        const other = pieceAt(state, n.id);
        if (other && other.player !== player) count += 1;
    }
    return count;
}

export function invasionCount(state, cellId) {
    const piece = pieceAt(state, cellId);
    if (!piece) return 0;
    return enemyNeighborCount(state, cellId, piece.player);
}

function resolveCaptures(state) {
    const doomed = [];
    for (const piece of Object.values(state.pieces)) {
        if (!piece.cellId) continue;
        if (enemyNeighborCount(state, piece.cellId, piece.player) >= 2) {
            doomed.push(pieceKey(piece.player, piece.pieceId));
        }
    }
    const captured = [];
    for (const key of doomed) {
        const piece = state.pieces[key];
        captured.push({
            player: piece.player,
            pieceId: piece.pieceId,
            name: getDef(piece.pieceId).name,
            cellId: piece.cellId,
        });
        delete state.cells[piece.cellId];
        piece.cellId = null;
        piece.rotation = 0;
    }
    return captured;
}

export function flowerProgress(state, player) {
    let best = 0;
    for (const piece of piecesOnBoard(state, player)) {
        let own = 1;
        for (const n of neighborsOf(piece.cellId)) {
            if (!n.onBoard) continue;
            const other = pieceAt(state, n.id);
            if (other && other.player === player) own += 1;
        }
        if (own > best) best = own;
    }
    return Math.min(best, 7);
}

export function hasGranKanFlower(state, player) {
    for (const piece of piecesOnBoard(state, player)) {
        const neigh = neighborsOf(piece.cellId);
        if (neigh.some((n) => !n.onBoard)) continue;
        const allOwn = neigh.every((n) => {
            const other = pieceAt(state, n.id);
            return other && other.player === player;
        });
        if (allOwn) return true;
    }
    return false;
}

function winnerAfter(state, actor, captured, action) {
    const capturedQudak = captured.filter((c) => c.pieceId === QUDAK_ID);
    const ownQudak = capturedQudak.find((c) => c.player === actor);
    const foeQudak = capturedQudak.find((c) => c.player !== actor);
    if (ownQudak) {
        return { player: opponentOf(actor), reason: WIN_REASONS.QUDAK };
    }
    if (foeQudak) {
        return { player: actor, reason: WIN_REASONS.QUDAK };
    }
    if (hasGranKanFlower(state, actor)) {
        return { player: actor, reason: WIN_REASONS.FLOWER };
    }
    if ((action.type === 'place' || action.type === 'move')
        && piecesInHand(state, actor).length === 0
        && piecesOnBoard(state, actor).length === 11) {
        const placed = pieceAt(state, action.cellId);
        if (placed && enemyNeighborCount(state, action.cellId, actor) === 0) {
            return { player: actor, reason: WIN_REASONS.HAND };
        }
    }
    return null;
}

export function isActionLegal(state, action) {
    return legalActions(state).some((a) => actionsEqual(a, action));
}

export function actionsEqual(a, b) {
    return a.type === b.type
        && a.player === b.player
        && a.pieceId === b.pieceId
        && (a.cellId || null) === (b.cellId || null)
        && (a.fromCellId || null) === (b.fromCellId || null)
        && (a.rotation ?? null) === (b.rotation ?? null);
}

export function apply(state, action) {
    if (state.winner) {
        throw new Error('La partida ya terminó.');
    }
    const next = cloneState(state);
    const player = next.turn;
    if (action.player && action.player !== player) {
        throw new Error('No es el turno de esa bando.');
    }

    const key = pieceKey(player, action.pieceId);
    const piece = next.pieces[key];
    if (!piece) throw new Error('Ficha inexistente.');

    if (action.type === 'place') {
        if (piece.cellId != null) throw new Error('La ficha ya está en el tablero.');
        if (isFirstTurn(next, player) && action.pieceId !== QUDAK_ID) {
            throw new Error('El primer turno debe ser el Qudak.');
        }
        if (!isPlacementLegal(next, action.pieceId, action.cellId, action.rotation)) {
            throw new Error('Encastre ilegal.');
        }
        piece.cellId = action.cellId;
        piece.rotation = action.rotation;
        next.cells[action.cellId] = key;
    } else if (action.type === 'move') {
        if (isFirstTurn(next, player)) throw new Error('En el primer turno solo se coloca el Qudak.');
        if (piece.cellId == null) throw new Error('La ficha no está en el tablero.');
        const from = piece.cellId;
        if (!isPlacementLegal(next, action.pieceId, action.cellId, action.rotation, from)) {
            throw new Error('Reubicación ilegal.');
        }
        delete next.cells[from];
        piece.cellId = action.cellId;
        piece.rotation = action.rotation;
        next.cells[action.cellId] = key;
    } else if (action.type === 'remove') {
        if (isFirstTurn(next, player)) throw new Error('En el primer turno solo se coloca el Qudak.');
        if (piece.cellId == null) throw new Error('La ficha no está en el tablero.');
        delete next.cells[piece.cellId];
        piece.cellId = null;
        piece.rotation = 0;
    } else {
        throw new Error(`Acción desconocida: ${action.type}`);
    }

    const captured = resolveCaptures(next);
    next.captured = captured;
    next.lastAction = { ...action, player };
    next.firstTurn[player] = false;
    next.winner = winnerAfter(next, player, captured, { ...action, player });
    if (!next.winner) {
        next.turn = opponentOf(player);
    }
    return next;
}

export function applyIfLegal(state, action) {
    try {
        return apply(state, action);
    } catch {
        return null;
    }
}

export function threatMap(state) {
    const map = {};
    for (const piece of Object.values(state.pieces)) {
        if (!piece.cellId) continue;
        map[piece.cellId] = invasionCount(state, piece.cellId);
    }
    return map;
}

export function qudakThreat(state, player) {
    const qudak = state.pieces[pieceKey(player, QUDAK_ID)];
    if (!qudak.cellId) return 0;
    return invasionCount(state, qudak.cellId);
}

export function serializeState(state) {
    return JSON.stringify(state);
}

export function deserializeState(raw) {
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
}

export function winMessage(winner) {
    if (!winner) return '';
    const name = winner.player === PLAYERS.WHITE ? 'Blancas' : 'Negras';
    if (winner.reason === WIN_REASONS.FLOWER) {
        return `${name} ganan al armar la Flor del Gran Kan.`;
    }
    if (winner.reason === WIN_REASONS.HAND) {
        return `${name} ganan al ubicar todas las fichas sin tocar al adversario.`;
    }
    if (winner.reason === WIN_REASONS.QUDAK) {
        const loser = winner.player === PLAYERS.WHITE ? 'Negras' : 'Blancas';
        return `El Qudak de ${loser} fue eliminado. ${name} ganan.`;
    }
    return `${name} ganan.`;
}
