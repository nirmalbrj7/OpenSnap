import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRect,
  clampRect,
  scaleRect,
  distToSegment,
  arrowHead,
  shapeBounds,
  hitTest,
  translateShape,
  hasEndHandles,
  pixelBlock,
} from '../src/lib/geometry.js';

test('normalizeRect works for any drag direction', () => {
  assert.deepEqual(normalizeRect(10, 20, 4, 2), { x: 4, y: 2, w: 6, h: 18 });
  assert.deepEqual(normalizeRect(0, 0, 5, 5), { x: 0, y: 0, w: 5, h: 5 });
});

test('clampRect keeps a rectangle inside its bounds', () => {
  const b = { x: 0, y: 0, w: 100, h: 50 };
  assert.deepEqual(clampRect({ x: -10, y: 40, w: 50, h: 30 }, b), { x: 0, y: 40, w: 40, h: 10 });
  assert.deepEqual(clampRect({ x: 200, y: 200, w: 10, h: 10 }, b), { x: 100, y: 50, w: 0, h: 0 });
});

test('scaleRect converts CSS pixels to whole device pixels without gaps', () => {
  assert.deepEqual(scaleRect({ x: 10.3, y: 5, w: 20.4, h: 10 }, 2), { x: 21, y: 10, w: 40, h: 20 });
  assert.deepEqual(scaleRect({ x: 0, y: 0, w: 0.1, h: 0.1 }, 1), { x: 0, y: 0, w: 1, h: 1 });
});

test('distToSegment measures to the nearest point on the segment', () => {
  const a = { x: 0, y: 0 };
  const b = { x: 10, y: 0 };
  assert.equal(distToSegment({ x: 5, y: 3 }, a, b), 3);
  assert.equal(distToSegment({ x: -4, y: 3 }, a, b), 5);
  assert.equal(distToSegment({ x: 1, y: 1 }, a, a), Math.SQRT2);
});

test('arrowHead puts the tip at the end point and the wings behind it', () => {
  const [tip, left, right] = arrowHead(0, 0, 100, 0, 20);
  assert.deepEqual(tip, { x: 100, y: 0 });
  assert.ok(left.x < 100 && right.x < 100);
  assert.ok(Math.abs(left.y + right.y) < 1e-9, 'wings are symmetric');
});

test('shapeBounds covers each kind of shape', () => {
  assert.deepEqual(shapeBounds({ type: 'rect', x1: 10, y1: 10, x2: 0, y2: 30 }), { x: 0, y: 10, w: 10, h: 20 });
  const pen = shapeBounds({ type: 'pen', size: 4, points: [{ x: 0, y: 0 }, { x: 10, y: 5 }] });
  assert.deepEqual(pen, { x: -2, y: -2, w: 14, h: 9 });
  const text = shapeBounds({ type: 'text', x1: 5, y1: 6, text: 'a\nb', fontSize: 20, width: 30 });
  assert.deepEqual(text, { x: 5, y: 6, w: 30, h: 50 });
  const step = shapeBounds({ type: 'step', x1: 50, y1: 50, fontSize: 20 });
  assert.equal(step.w, 30);
});

test('hitTest finds strokes and ignores the inside of outlined shapes', () => {
  const line = { type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 0, size: 4 };
  assert.ok(hitTest(line, { x: 50, y: 5 }));
  assert.ok(!hitTest(line, { x: 50, y: 20 }));

  const rect = { type: 'rect', x1: 0, y1: 0, x2: 100, y2: 100, size: 4 };
  assert.ok(hitTest(rect, { x: 1, y: 50 }));
  assert.ok(!hitTest(rect, { x: 50, y: 50 }));
  assert.ok(hitTest({ ...rect, fill: true }, { x: 50, y: 50 }));

  const ellipse = { type: 'ellipse', x1: 0, y1: 0, x2: 100, y2: 50, size: 2 };
  assert.ok(hitTest(ellipse, { x: 50, y: 0 }));
  assert.ok(!hitTest(ellipse, { x: 50, y: 25 }));

  const blur = { type: 'blur', x1: 0, y1: 0, x2: 40, y2: 40, size: 4 };
  assert.ok(hitTest(blur, { x: 20, y: 20 }), 'regions are hit anywhere inside');
});

test('translateShape moves every point and leaves the original alone', () => {
  const pen = { type: 'pen', points: [{ x: 1, y: 1 }] };
  const moved = translateShape(pen, 2, 3);
  assert.deepEqual(moved.points, [{ x: 3, y: 4 }]);
  assert.deepEqual(pen.points, [{ x: 1, y: 1 }]);
  const text = translateShape({ type: 'text', x1: 0, y1: 0 }, 5, 5);
  assert.equal(text.x1, 5);
  assert.equal(text.x2, undefined);
});

test('hasEndHandles and pixelBlock', () => {
  assert.ok(hasEndHandles({ type: 'arrow' }));
  assert.ok(!hasEndHandles({ type: 'text' }));
  assert.ok(pixelBlock(2) >= 8, 'blocks are never fine enough to read through');
  assert.ok(pixelBlock(11, 2) > pixelBlock(2, 2));
});
