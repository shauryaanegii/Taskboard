import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyChanges, findListId, moveCard, planSave } from '../src/lib/board.js';
import { positionBetween } from '../src/lib/positions.js';

const make = () => [
  { id: 'a', cards: [{ id: '1', list_id: 'a', position: 1024 }, { id: '2', list_id: 'a', position: 2048 }] },
  { id: 'b', cards: [] },
];

test('positions fall between neighbours', () => {
  assert.equal(positionBetween(undefined, undefined), 1024);
  assert.equal(positionBetween(undefined, 1024), 0);
  assert.equal(positionBetween(1024, undefined), 2048);
  assert.equal(positionBetween(1024, 2048), 1536);
});

test('moving to an empty list saves one row', () => {
  const next = moveCard(make(), '1', 'b', 0);
  assert.equal(findListId(next, '1'), 'b');
  assert.equal(findListId(next, 'list:a'), 'a');
  assert.deepEqual(planSave(next, '1'), [{ id: '1', list_id: 'b', position: 1024 }]);
});

test('reordering within a list', () => {
  const next = moveCard(make(), '2', 'a', 0);
  const changes = planSave(next, '2');
  assert.deepEqual(changes, [{ id: '2', list_id: 'a', position: 0 }]);
  assert.deepEqual(applyChanges(next, changes)[0].cards.map((c) => c.id), ['2', '1']);
});

test('renumbers a list when positions get too close', () => {
  const lists = [{ id: 'a', cards: [{ id: '1', position: 1 }, { id: '3', position: 5 }, { id: '2', position: 1 + 1e-9 }] }];
  assert.deepEqual(planSave(lists, '3').map((c) => c.position), [1024, 2048, 3072]);
});

test('an unknown destination changes nothing', () => {
  const lists = make();
  assert.equal(moveCard(lists, '1', 'zzz', 0), lists);
});
