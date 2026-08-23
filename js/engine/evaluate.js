import { neighborsOf } from './hex.js';
import { QUDAK_ID, opponentOf } from './pieces.js';
import {
    flowerProgress,
    hasGranKanFlower,
    invasionCount,
    piecesInHand,
    piecesOnBoard,
    pieceAt,
    qudakThreat,
    WIN_REASONS,
} from './rules.js';

const WEIGHTS = {
    explorer: {
        qudakKill: 20000,
        qudakDeath: -20000,
        flowerWin: 18000,
        handWin: 16000,
        qudakThreatOwn: -420,
        qudakThreatFoe: 380,
        flowerOwn: 90,
        flowerFoe: -110,
        capture: 140,
        pressure: 45,
        hand: 28,
        center: 8,
        mobility: 0.15,
    },
    kan: {
        qudakKill: 22000,
        qudakDeath: -24000,
        flowerWin: 19000,
        handWin: 17000,
        qudakThreatOwn: -520,
        qudakThreatFoe: 480,
        flowerOwn: 110,
        flowerFoe: -140,
        capture: 160,
        pressure: 55,
        hand: 32,
        center: 10,
        mobility: 0.12,
    },
    gengis: {
        qudakKill: 26000,
        qudakDeath: -28000,
        flowerWin: 20000,
        handWin: 16500,
        qudakThreatOwn: -640,
        qudakThreatFoe: 620,
        flowerOwn: 130,
        flowerFoe: -200,
        capture: 190,
        pressure: 70,
        hand: 26,
        center: 14,
        mobility: 0.1,
    },
};

function centerScore(cellId) {
    if (!cellId) return 0;
    const [q, r] = cellId.split(',').map(Number);
    return 3 - Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
}

function pressureScore(state, player) {
    let score = 0;
    for (const piece of piecesOnBoard(state, opponentOf(player))) {
        const n = invasionCount(state, piece.cellId);
        if (n >= 2) score += 3;
        else if (n === 1) score += 1;
        if (piece.pieceId === QUDAK_ID) score += n * 2;
    }
    return score;
}

export function evaluate(state, perspective, intensity = 'kan') {
    const w = WEIGHTS[intensity] || WEIGHTS.kan;
    const me = perspective;
    const foe = opponentOf(me);

    if (state.winner) {
        if (state.winner.player === me) {
            if (state.winner.reason === WIN_REASONS.QUDAK) return w.qudakKill;
            if (state.winner.reason === WIN_REASONS.FLOWER) return w.flowerWin;
            return w.handWin;
        }
        if (state.winner.reason === WIN_REASONS.QUDAK) return w.qudakDeath;
        return -Math.abs(w.flowerWin);
    }

    let score = 0;
    score += qudakThreat(state, foe) * w.qudakThreatFoe;
    score += qudakThreat(state, me) * w.qudakThreatOwn;
    score += flowerProgress(state, me) * w.flowerOwn;
    score += flowerProgress(state, foe) * w.flowerFoe;
    if (hasGranKanFlower(state, me)) score += w.flowerWin;
    score += (11 - piecesInHand(state, me).length) * w.hand;
    score -= (11 - piecesInHand(state, foe).length) * (w.hand * 0.85);
    score += pressureScore(state, me) * w.pressure;
    score -= pressureScore(state, foe) * (w.pressure * 0.7);

    for (const piece of piecesOnBoard(state, me)) {
        score += centerScore(piece.cellId) * w.center;
    }
    for (const piece of piecesOnBoard(state, foe)) {
        score -= centerScore(piece.cellId) * (w.center * 0.6);
    }

    if (state.captured?.length) {
        for (const cap of state.captured) {
            const value = cap.pieceId === QUDAK_ID ? w.qudakKill : w.capture;
            score += cap.player === foe ? value : -value;
        }
    }

    return score;
}

export function isAdjacentToOccupied(state, cellId, except = null) {
    return neighborsOf(cellId).some((n) => {
        if (!n.onBoard || n.id === except) return false;
        return Boolean(pieceAt(state, n.id));
    });
}

export { WEIGHTS };
