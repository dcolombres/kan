import test from 'node:test';
import assert from 'node:assert/strict';
import {
    apply,
    createGame,
    hasGranKanFlower,
    invasionCount,
    isFirstTurn,
    isPlacementLegal,
    legalActions,
    legalCellsFor,
    piecesInHand,
    piecesOnBoard,
    pieceKey,
    PLAYERS,
    QUDAK_ID,
    WIN_REASONS,
} from './rules.js';
import { cellId } from './hex.js';

function plant(state, player, pieceId, cell, rotation = 0) {
    const key = pieceKey(player, pieceId);
    state.pieces[key].cellId = cell;
    state.pieces[key].rotation = rotation;
    state.cells[cell] = key;
}

test('empiezan las blancas y el primer turno es solo Qudak', () => {
    const game = createGame();
    assert.equal(game.turn, PLAYERS.WHITE);
    assert.equal(isFirstTurn(game), true);
    const actions = legalActions(game);
    assert.ok(actions.length > 0);
    assert.ok(actions.every((a) => a.type === 'place' && a.pieceId === QUDAK_ID));
    assert.throws(() => apply(game, {
        type: 'place', player: 'white', pieceId: 1, cellId: '0,0', rotation: 0,
    }));
});

test('una ficha aislada se puede colocar; el encastre exige color opuesto', () => {
    const game = createGame();
    const afterWhite = apply(game, {
        type: 'place', player: 'white', pieceId: QUDAK_ID, cellId: '0,0', rotation: 0,
    });
    assert.equal(afterWhite.turn, PLAYERS.BLACK);
    assert.equal(afterWhite.cells['0,0'], 'white:5');

    const matching = [];
    for (let rot = 0; rot < 6; rot++) {
        if (isPlacementLegal(afterWhite, QUDAK_ID, '1,0', rot)) matching.push(rot);
    }
    assert.ok(matching.length > 0, 'Qudak negro debe poder encastrar al menos en una rotación');

    const illegalRot = [0, 1, 2, 3, 4, 5].find((rot) => !matching.includes(rot));
    if (illegalRot !== undefined) {
        assert.equal(isPlacementLegal(afterWhite, QUDAK_ID, '1,0', illegalRot), false);
    }

    const next = apply(afterWhite, {
        type: 'place',
        player: 'black',
        pieceId: QUDAK_ID,
        cellId: '1,0',
        rotation: matching[0],
    });
    assert.equal(next.cells['1,0'], 'black:5');
});

test('mover y quitar están permitidos después del Qudak inicial', () => {
    let state = createGame();
    state = apply(state, { type: 'place', player: 'white', pieceId: 5, cellId: '0,0', rotation: 0 });
    state = apply(state, { type: 'place', player: 'black', pieceId: 5, cellId: '-3,3', rotation: 0 });

    const moved = apply(state, {
        type: 'move', player: 'white', pieceId: 5, fromCellId: '0,0', cellId: '0,1', rotation: 1,
    });
    assert.equal(moved.cells['0,0'], undefined);
    assert.equal(moved.cells['0,1'], 'white:5');
    assert.equal(moved.pieces['white:5'].rotation, 1);

    const removed = apply(moved, { type: 'remove', player: 'black', pieceId: 5, cellId: '-3,3' });
    assert.equal(removed.pieces['black:5'].cellId, null);
    assert.equal(removed.cells['-3,3'], undefined);
});

test('invadir por dos lados captura; capturar el Qudak gana', () => {
    const state = createGame();
    state.firstTurn.white = false;
    state.firstTurn.black = false;
    state.turn = PLAYERS.WHITE;
    plant(state, PLAYERS.BLACK, QUDAK_ID, cellId(0, 0));
    plant(state, PLAYERS.WHITE, QUDAK_ID, cellId(1, 0));
    plant(state, PLAYERS.WHITE, 1, cellId(0, -1));
    assert.equal(invasionCount(state, cellId(0, 0)), 2);

    const next = apply(state, {
        type: 'place', player: 'white', pieceId: 2, cellId: cellId(3, -3), rotation: 0,
    });
    assert.equal(next.pieces['black:5'].cellId, null);
    assert.equal(next.winner?.reason, WIN_REASONS.QUDAK);
    assert.equal(next.winner?.player, PLAYERS.WHITE);
    assert.ok(next.captured.some((c) => c.pieceId === QUDAK_ID && c.player === 'black'));
});

test('una sola acción puede capturar varias fichas', () => {
    const state = createGame();
    state.firstTurn.white = false;
    state.firstTurn.black = false;
    state.turn = PLAYERS.WHITE;
    plant(state, PLAYERS.WHITE, QUDAK_ID, cellId(0, 3));
    plant(state, PLAYERS.BLACK, 1, cellId(2, 0));
    plant(state, PLAYERS.WHITE, 1, cellId(3, 0));
    plant(state, PLAYERS.WHITE, 2, cellId(1, 0));
    plant(state, PLAYERS.BLACK, 2, cellId(-2, 0));
    plant(state, PLAYERS.WHITE, 3, cellId(-1, 0));
    plant(state, PLAYERS.WHITE, 4, cellId(-3, 0));
    assert.equal(invasionCount(state, cellId(2, 0)), 2);
    assert.equal(invasionCount(state, cellId(-2, 0)), 2);

    const next = apply(state, {
        type: 'place', player: 'white', pieceId: 6, cellId: cellId(0, -3), rotation: 0,
    });
    assert.equal(next.captured.length, 2);
    assert.equal(next.pieces['black:1'].cellId, null);
    assert.equal(next.pieces['black:2'].cellId, null);
});

test('la Flor del Gran Kan es un racimo de 7 fichas propias', () => {
    const state = createGame();
    const center = cellId(0, 0);
    plant(state, PLAYERS.WHITE, QUDAK_ID, center);
    const ring = ['1,0', '1,-1', '0,-1', '-1,0', '-1,1', '0,1'];
    const ringIds = [1, 2, 3, 4, 6, 7];
    ring.forEach((id, i) => plant(state, PLAYERS.WHITE, ringIds[i], id));
    assert.equal(hasGranKanFlower(state, PLAYERS.WHITE), true);
    assert.equal(hasGranKanFlower(state, PLAYERS.BLACK), false);

    state.firstTurn.white = false;
    state.firstTurn.black = false;
    state.turn = PLAYERS.WHITE;
    const next = apply(state, {
        type: 'place', player: 'white', pieceId: 8, cellId: cellId(3, -3), rotation: 0,
    });
    assert.equal(next.winner?.reason, WIN_REASONS.FLOWER);
    assert.equal(next.winner?.player, PLAYERS.WHITE);
});

test('ubicar las 11 fichas gana solo si la última no toca al rival', () => {
    const isolated = [
        '3,0', '3,-1', '3,-2', '3,-3', '2,-3', '1,-3', '0,-3',
        '-1,-2', '-2,-1', '-3,0',
    ];
    const ready = createGame();
    ready.firstTurn.white = false;
    ready.firstTurn.black = false;
    ready.turn = PLAYERS.WHITE;
    isolated.forEach((id, i) => plant(ready, PLAYERS.WHITE, i + 1, id));
    plant(ready, PLAYERS.BLACK, QUDAK_ID, cellId(0, 3));

    const win = apply(ready, {
        type: 'place', player: 'white', pieceId: 11, cellId: cellId(0, 1), rotation: 0,
    });
    assert.equal(piecesOnBoard(win, PLAYERS.WHITE).length, 11);
    assert.equal(piecesInHand(win, PLAYERS.WHITE).length, 0);
    assert.equal(win.winner?.reason, WIN_REASONS.HAND);

    const blocked = createGame();
    blocked.firstTurn.white = false;
    blocked.firstTurn.black = false;
    blocked.turn = PLAYERS.WHITE;
    isolated.forEach((id, i) => plant(blocked, PLAYERS.WHITE, i + 1, id));
    plant(blocked, PLAYERS.BLACK, QUDAK_ID, cellId(0, 0));

    const noWin = apply(blocked, {
        type: 'place', player: 'white', pieceId: 11, cellId: cellId(1, 0), rotation: 2,
    });
    assert.equal(noWin.winner, null);
    assert.equal(piecesOnBoard(noWin, PLAYERS.WHITE).length, 11);
});

test('legalCellsFor solo devuelve encastres válidos de la ficha seleccionada', () => {
    const game = createGame();
    const cells = legalCellsFor(game, QUDAK_ID, 0);
    assert.equal(cells.length, 37);
    const after = apply(game, {
        type: 'place', player: 'white', pieceId: 5, cellId: '0,0', rotation: 0,
    });
    const blackCells = legalCellsFor(after, QUDAK_ID, 0);
    assert.ok(blackCells.includes('-3,3') || blackCells.length < 36);
    assert.ok(!blackCells.includes('0,0'));
});
