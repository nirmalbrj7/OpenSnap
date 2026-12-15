import { test } from 'node:test';
import assert from 'node:assert/strict';
import { History } from '../src/lib/history.js';

test('undo and redo walk back and forth through states', () => {
  const h = new History();
  let state = { shapes: [] };
  h.push(state);
  state = { shapes: [1] };
  h.push(state);
  state = { shapes: [1, 2] };

  state = h.undo(state);
  assert.deepEqual(state, { shapes: [1] });
  state = h.undo(state);
  assert.deepEqual(state, { shapes: [] });
  assert.equal(h.undo(state), null);

  state = h.redo(state);
  assert.deepEqual(state, { shapes: [1] });
  state = h.redo(state);
  assert.deepEqual(state, { shapes: [1, 2] });
  assert.equal(h.redo(state), null);
});

test('a new change clears the redo stack', () => {
  const h = new History();
  h.push({ n: 0 });
  h.undo({ n: 1 });
  assert.ok(h.canRedo);
  h.push({ n: 0 });
  assert.ok(!h.canRedo);
});

test('stored states cannot be changed afterwards', () => {
  const h = new History();
  const s = { list: [1] };
  h.push(s);
  s.list.push(2);
  assert.deepEqual(h.undo({}), { list: [1] });
});

test('history is capped', () => {
  const h = new History(3);
  for (let i = 0; i < 10; i++) h.push({ i });
  assert.equal(h.past.length, 3);
});
