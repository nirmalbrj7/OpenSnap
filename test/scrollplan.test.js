import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planScroll, maxStitchHeight, MAX_CANVAS_SIDE, MAX_CANVAS_AREA } from '../src/lib/scrollplan.js';

test('a page shorter than the window needs one frame', () => {
  const p = planScroll({ contentWidth: 1200, contentHeight: 600, viewWidth: 1200, viewHeight: 800 });
  assert.deepEqual(p.positions, [{ x: 0, y: 0 }]);
  assert.equal(p.height, 800);
  assert.equal(p.truncated, false);
});

test('the last frame is pulled back so it never scrolls past the end', () => {
  const p = planScroll({ contentWidth: 1000, contentHeight: 2500, viewWidth: 1000, viewHeight: 1000 });
  assert.deepEqual(p.positions.map((q) => q.y), [0, 1000, 1500]);
});

test('exact multiples do not add an empty frame', () => {
  const p = planScroll({ contentWidth: 1000, contentHeight: 3000, viewWidth: 1000, viewHeight: 1000 });
  assert.deepEqual(p.positions.map((q) => q.y), [0, 1000, 2000]);
});

test('wide pages are captured in a grid, row by row', () => {
  const p = planScroll({ contentWidth: 1500, contentHeight: 1500, viewWidth: 1000, viewHeight: 1000 });
  assert.deepEqual(p.positions, [
    { x: 0, y: 0 },
    { x: 500, y: 0 },
    { x: 0, y: 500 },
    { x: 500, y: 500 },
  ]);
});

test('very long pages are cut at the limit and flagged', () => {
  const p = planScroll({ contentWidth: 1000, contentHeight: 50000, viewWidth: 1000, viewHeight: 1000, maxHeight: 4200 });
  assert.equal(p.height, 4200);
  assert.equal(p.truncated, true);
  assert.equal(p.positions.at(-1).y, 3200);
});

test('rejects an empty viewport', () => {
  assert.throws(() => planScroll({ contentWidth: 10, contentHeight: 10, viewWidth: 0, viewHeight: 10 }));
});

test('maxStitchHeight stays inside browser canvas limits', () => {
  for (const [w, s] of [[1280, 1], [1440, 2], [3840, 2], [800, 3]]) {
    const h = maxStitchHeight(w, s);
    assert.ok(h * s <= MAX_CANVAS_SIDE, `side for ${w}@${s}`);
    assert.ok(Math.ceil(w * s) * h * s <= MAX_CANVAS_AREA, `area for ${w}@${s}`);
  }
});
