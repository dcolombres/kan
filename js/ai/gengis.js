import { isAdjacentToOccupied, evaluate } from '../engine/evaluate.js';
import {
    apply,
    isFirstTurn,
    legalActions,
    piecesOnBoard,
    qudakThreat,
    WIN_REASONS,
} from '../engine/rules.js';
import { QUDAK_ID, opponentOf } from '../engine/pieces.js';

export const INTENSITIES = {
    explorer: { id: 'explorer', label: 'Explorador', depth: 1, cap: 36 },
    kan: { id: 'kan', label: 'Kan', depth: 2, cap: 24 },
    gengis: { id: 'gengis', label: 'Gengis', depth: 3, cap: 16 },
};

function hexDistance(cellId) {
    const [q, r] = cellId.split(',').map(Number);
    return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
}

function actionKey(action) {
    return [
        action.type,
        action.pieceId,
        action.cellId || '',
        action.fromCellId || '',
        action.rotation ?? '',
    ].join(':');
}

function cheapPriority(state, action, aiPlayer) {
    const next = apply(state, action);
    if (next.winner?.player === aiPlayer) return 100000 + evaluate(next, aiPlayer, 'gengis');
    if (next.winner && next.winner.player !== aiPlayer) return -100000;
    let p = 0;
    if (next.captured.length) p += 400 + next.captured.length * 120;
    if (next.captured.some((c) => c.pieceId === QUDAK_ID && c.player !== aiPlayer)) p += 5000;
    p += qudakThreat(next, opponentOf(aiPlayer)) * 80;
    p -= qudakThreat(next, aiPlayer) * 90;
    if (action.type === 'place') p += 8;
    if (action.cellId === '0,0') p += 12;
    return p;
}

export function candidateActions(state, intensity = 'kan') {
    const all = legalActions(state);
    const spec = INTENSITIES[intensity] || INTENSITIES.kan;
    if (all.length <= spec.cap) return all;

    if (isFirstTurn(state)) {
        const isolated = all.filter((a) => !isAdjacentToOccupied(state, a.cellId));
        const pool = (isolated.length ? isolated : all)
            .slice()
            .sort((a, b) => hexDistance(a.cellId) - hexDistance(b.cellId));
        return pool.slice(0, spec.cap);
    }

    const occupied = Object.keys(state.cells);
    let pool = all.filter((action) => {
        if (action.type === 'place') {
            return occupied.length === 0 || isAdjacentToOccupied(state, action.cellId);
        }
        if (action.type === 'move') {
            const piece = state.pieces[`${action.player}:${action.pieceId}`];
            const saves = piece && qudakThreat(state, action.player) > 0 && action.pieceId === QUDAK_ID;
            const hunts = isAdjacentToOccupied(state, action.cellId);
            return saves || hunts;
        }
        if (action.type === 'remove') {
            const piece = piecesOnBoard(state, action.player).find((p) => p.pieceId === action.pieceId);
            if (!piece) return false;
            const threats = qudakThreat(state, action.player);
            return threats > 0 || action.pieceId === QUDAK_ID;
        }
        return false;
    });

    if (pool.length === 0) pool = all.filter((a) => a.type === 'place');
    if (pool.length === 0) pool = all;

    pool.sort((a, b) => {
        const score = (action) => (action.type === 'place' ? 3 : 0)
            + (action.pieceId === QUDAK_ID ? 1 : 0)
            + (action.cellId === '0,0' ? 2 : 0);
        return score(b) - score(a);
    });
    pool = pool.slice(0, Math.min(pool.length, spec.cap * 3));

    const ranked = pool
        .map((action) => ({ action, p: cheapPriority(state, action, state.turn) }))
        .sort((a, b) => b.p - a.p);

    const seen = new Set();
    const unique = [];
    for (const row of ranked) {
        const key = actionKey(row.action);
        if (seen.has(key)) continue;
        seen.add(key);
        unique.push(row.action);
        if (unique.length >= spec.cap) break;
    }
    return unique;
}

function minimax(state, depth, alpha, beta, aiPlayer, intensity) {
    if (depth === 0 || state.winner) {
        return evaluate(state, aiPlayer, intensity);
    }
    const maximizing = state.turn === aiPlayer;
    const actions = candidateActions(state, intensity);
    if (actions.length === 0) {
        return evaluate(state, aiPlayer, intensity);
    }
    if (maximizing) {
        let value = -Infinity;
        for (const action of actions) {
            const next = apply(state, action);
            value = Math.max(value, minimax(next, depth - 1, alpha, beta, aiPlayer, intensity));
            alpha = Math.max(alpha, value);
            if (alpha >= beta) break;
        }
        return value;
    }
    let value = Infinity;
    for (const action of actions) {
        const next = apply(state, action);
        value = Math.min(value, minimax(next, depth - 1, alpha, beta, aiPlayer, intensity));
        beta = Math.min(beta, value);
        if (alpha >= beta) break;
    }
    return value;
}

export function chooseGengisAction(state, intensity = 'kan') {
    const spec = INTENSITIES[intensity] || INTENSITIES.kan;
    const aiPlayer = state.turn;
    const actions = candidateActions(state, intensity);
    if (actions.length === 0) return null;
    if (actions.length === 1) return actions[0];

    let best = actions[0];
    let bestScore = -Infinity;
    for (const action of actions) {
        const next = apply(state, action);
        const restDepth = Math.max(0, spec.depth - 1);
        const score = restDepth === 0
            ? evaluate(next, aiPlayer, intensity)
            : minimax(next, restDepth, -Infinity, Infinity, aiPlayer, intensity);
        const jitter = (Math.random() - 0.5) * 0.2;
        if (score + jitter > bestScore) {
            bestScore = score + jitter;
            best = action;
        }
    }
    return best;
}

export function gengisLine(prev, next, aiPlayer) {
    if (next.winner) {
        if (next.winner.player === aiPlayer && next.winner.reason === WIN_REASONS.QUDAK) {
            return 'El Qudak cae. Así se cierra una cacería.';
        }
        if (next.winner.player === aiPlayer && next.winner.reason === WIN_REASONS.FLOWER) {
            return 'La estepa se cierra en Flor. El imperio avanza.';
        }
        if (next.winner.player === aiPlayer && next.winner.reason === WIN_REASONS.HAND) {
            return 'Última ficha, sin roce enemigo. El tablero es mío.';
        }
        if (next.winner.player !== aiPlayer) {
            return 'Ogodei también perdió una vez. No se acostumbra.';
        }
    }
    if (next.captured?.length) {
        const qudak = next.captured.find((c) => c.pieceId === QUDAK_ID);
        if (qudak) return 'Dos lados sobre el Qudak. No hay perdón.';
        if (next.captured.length > 1) return 'Dos frentes. Las fichas vuelven a la reserva.';
        return `Dos lados. ${next.captured[0].name} cae.`;
    }
    const foe = opponentOf(aiPlayer);
    if (qudakThreat(next, foe) >= 1 && qudakThreat(prev, foe) < qudakThreat(next, foe)) {
        return 'Tu Qudak ya siente la horda.';
    }
    if (next.lastAction?.type === 'remove') {
        return 'Mejor un repliegue que un Qudak expuesto.';
    }
    if (next.lastAction?.type === 'move') {
        return 'Muevo el campamento. El cerco sigue.';
    }
    return 'Coloco. El cerco se estrecha.';
}
