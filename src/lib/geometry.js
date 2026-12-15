/**
 * Pure geometry helpers shared by the editor and the capture pipeline.
 * Every function here is side-effect free so it can be unit tested in Node.
 */

/** Turn two corner points into a rectangle with a positive width and height. */
export function normalizeRect(x1, y1, x2, y2) {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}

/** Clamp a rectangle so it stays inside `bounds` ({x, y, w, h}). */
export function clampRect(rect, bounds) {
  const x = Math.max(bounds.x, Math.min(rect.x, bounds.x + bounds.w));
  const y = Math.max(bounds.y, Math.min(rect.y, bounds.y + bounds.h));
  const right = Math.max(x, Math.min(rect.x + rect.w, bounds.x + bounds.w));
  const bottom = Math.max(y, Math.min(rect.y + rect.h, bounds.y + bounds.h));
  return { x, y, w: right - x, h: bottom - y };
}

/** Scale a CSS-pixel rectangle into device pixels and round it to whole pixels. */
export function scaleRect(rect, scale) {
  const x = Math.round(rect.x * scale);
  const y = Math.round(rect.y * scale);
  return {
    x,
    y,
    w: Math.max(1, Math.round((rect.x + rect.w) * scale) - x),
    h: Math.max(1, Math.round((rect.y + rect.h) * scale) - y),
  };
}

/** Shortest distance from point p to the segment a-b. */
export function distToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = a.x + t * dx;
  const cy = a.y + t * dy;
  return Math.hypot(p.x - cx, p.y - cy);
}

/**
 * The three points of an arrow head that ends at (x2, y2).
 * Returns [tip, left, right].
 */
export function arrowHead(x1, y1, x2, y2, size) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const spread = Math.PI / 7;
  return [
    { x: x2, y: y2 },
    { x: x2 - size * Math.cos(angle - spread), y: y2 - size * Math.sin(angle - spread) },
    { x: x2 - size * Math.cos(angle + spread), y: y2 - size * Math.sin(angle + spread) },
  ];
}

/** Arrow head length for a given stroke width, never shorter than 12px. */
export function arrowHeadSize(strokeWidth) {
  return Math.max(12, strokeWidth * 4.2);
}

/** Axis-aligned bounding box of a shape, in image pixels. */
export function shapeBounds(shape) {
  switch (shape.type) {
    case 'pen': {
      const xs = shape.points.map((p) => p.x);
      const ys = shape.points.map((p) => p.y);
      const pad = shape.size / 2;
      const x = Math.min(...xs) - pad;
      const y = Math.min(...ys) - pad;
      return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
    }
    case 'text': {
      const w = shape.width ?? shape.fontSize * Math.max(1, (shape.text || '').length) * 0.6;
      const lines = (shape.text || '').split('\n').length;
      return { x: shape.x1, y: shape.y1, w, h: lines * shape.fontSize * 1.25 };
    }
    case 'step': {
      const r = stepRadius(shape);
      return { x: shape.x1 - r, y: shape.y1 - r, w: r * 2, h: r * 2 };
    }
    default:
      return normalizeRect(shape.x1, shape.y1, shape.x2, shape.y2);
  }
}

/** Radius of a numbered step badge. */
export function stepRadius(shape) {
  return Math.max(12, shape.fontSize * 0.75);
}

function inRect(p, r, tol) {
  return p.x >= r.x - tol && p.x <= r.x + r.w + tol && p.y >= r.y - tol && p.y <= r.y + r.h + tol;
}

/** True when point p hits the shape, allowing `tol` image pixels of slack. */
export function hitTest(shape, p, tol = 6) {
  const t = tol + (shape.size || 0) / 2;
  switch (shape.type) {
    case 'arrow':
    case 'line':
      return distToSegment(p, { x: shape.x1, y: shape.y1 }, { x: shape.x2, y: shape.y2 }) <= t;
    case 'pen':
      for (let i = 1; i < shape.points.length; i++) {
        if (distToSegment(p, shape.points[i - 1], shape.points[i]) <= t) return true;
      }
      return shape.points.length === 1 && Math.hypot(p.x - shape.points[0].x, p.y - shape.points[0].y) <= t;
    case 'rect': {
      const r = shapeBounds(shape);
      if (shape.fill) return inRect(p, r, tol);
      const inner = { x: r.x + t, y: r.y + t, w: r.w - 2 * t, h: r.h - 2 * t };
      return inRect(p, r, t) && !(inner.w > 0 && inner.h > 0 && inRect(p, inner, 0));
    }
    case 'ellipse': {
      const r = shapeBounds(shape);
      const rx = r.w / 2;
      const ry = r.h / 2;
      if (rx < 1 || ry < 1) return inRect(p, r, t);
      const nx = (p.x - (r.x + rx)) / rx;
      const ny = (p.y - (r.y + ry)) / ry;
      const d = Math.sqrt(nx * nx + ny * ny);
      if (shape.fill) return d <= 1 + t / Math.min(rx, ry);
      return Math.abs(d - 1) * Math.min(rx, ry) <= t;
    }
    case 'step': {
      const r = stepRadius(shape);
      return Math.hypot(p.x - shape.x1, p.y - shape.y1) <= r + tol;
    }
    default:
      return inRect(p, shapeBounds(shape), tol);
  }
}

/** A copy of the shape moved by dx, dy. */
export function translateShape(shape, dx, dy) {
  const s = { ...shape };
  if (s.type === 'pen') {
    s.points = s.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    return s;
  }
  s.x1 += dx;
  s.y1 += dy;
  if (typeof s.x2 === 'number') {
    s.x2 += dx;
    s.y2 += dy;
  }
  return s;
}

/** Shapes defined by two points can be reshaped with end handles. */
export function hasEndHandles(shape) {
  return ['arrow', 'line', 'rect', 'ellipse', 'highlight', 'blur'].includes(shape.type);
}

/** Pixel block size used to pixelate a region. Larger stroke sizes give coarser blocks. */
export function pixelBlock(size, scale = 1) {
  return Math.max(8, Math.round((6 + size * 2) * scale));
}
