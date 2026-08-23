import test from 'node:test';
import assert from 'node:assert/strict';
import {
    BOARD_CELLS,
    BOARD_IDS,
    BOARD_RADIUS,
    cellId,
    cellLabel,
    inBoard,
    neighborsOf,
    oppositeDir,
} from './hex.js';

test('el tablero de radio 3 tiene 37 casillas', () => {
    assert.equal(BOARD_CELLS.length, 37);
    assert.equal(BOARD_IDS.length, 37);
    assert.equal(BOARD_RADIUS, 3);
});

test('el centro y los anillos respetan la geometría cúbica', () => {
    assert.equal(inBoard(0, 0), true);
    assert.equal(inBoard(3, 0), true);
    assert.equal(inBoard(3, 1), false);
    assert.equal(new Set(BOARD_IDS).size, 37);
});

test('cada casilla interior tiene 6 vecinos en el tablero', () => {
    const inner = neighborsOf(cellId(0, 0));
    assert.equal(inner.length, 6);
    assert.ok(inner.every((n) => n.onBoard));
    const edge = neighborsOf(cellId(3, 0));
    assert.ok(edge.some((n) => !n.onBoard));
});

test('las direcciones opuestas quedan a 3 pasos', () => {
    assert.equal(oppositeDir(0), 3);
    assert.equal(oppositeDir(1), 4);
    assert.equal(oppositeDir(2), 5);
});

test('las etiquetas cubren columnas A-G', () => {
    const labels = BOARD_IDS.map(cellLabel);
    assert.ok(labels.includes('D4'));
    assert.ok(labels.some((l) => l.startsWith('A')));
    assert.ok(labels.some((l) => l.startsWith('G')));
});
