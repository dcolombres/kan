import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseGengisAction, INTENSITIES } from './gengis.js';
import { apply, createGame } from '../engine/rules.js';

test('Gengis abre con el Qudak', () => {
    const action = chooseGengisAction(createGame(), 'explorer');
    assert.ok(action);
    assert.equal(action.type, 'place');
    assert.equal(action.pieceId, 5);
    assert.equal(action.cellId, '0,0');
    const next = apply(createGame(), action);
    assert.equal(next.turn, 'black');
});

test('las tres intensidades están definidas', () => {
    assert.deepEqual(Object.keys(INTENSITIES), ['explorer', 'kan', 'gengis']);
});

test('tras el Qudak blanco, Gengis no apoya el suyo contra el rival', () => {
    const opened = apply(createGame(), {
        type: 'place', player: 'white', pieceId: 5, cellId: '0,0', rotation: 0,
    });
    const action = chooseGengisAction(opened, 'explorer');
    assert.equal(action.pieceId, 5);
    assert.notEqual(action.cellId, '1,0');
    assert.notEqual(action.cellId, '-1,0');
    assert.notEqual(action.cellId, '0,1');
    assert.notEqual(action.cellId, '0,-1');
    assert.notEqual(action.cellId, '1,-1');
    assert.notEqual(action.cellId, '-1,1');
});
