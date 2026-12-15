/**
 * Plan the scroll positions needed to capture a scrollable area frame by frame.
 *
 * @param {object} o
 * @param {number} o.contentWidth  Full scrollable width in CSS pixels.
 * @param {number} o.contentHeight Full scrollable height in CSS pixels.
 * @param {number} o.viewWidth     Width of the visible part in CSS pixels.
 * @param {number} o.viewHeight    Height of the visible part in CSS pixels.
 * @param {number} [o.maxHeight]   Stop after this many CSS pixels.
 * @param {number} [o.maxWidth]    Stop after this many CSS pixels.
 * @returns {{positions: {x:number,y:number}[], width:number, height:number, truncated:boolean}}
 */
export function planScroll({ contentWidth, contentHeight, viewWidth, viewHeight, maxHeight = Infinity, maxWidth = Infinity }) {
  if (!(viewWidth > 0 && viewHeight > 0)) throw new Error('viewport must be larger than zero');
  const width = Math.max(viewWidth, Math.min(Math.ceil(contentWidth), Math.floor(maxWidth)));
  const height = Math.max(viewHeight, Math.min(Math.ceil(contentHeight), Math.floor(maxHeight)));
  const truncated = contentHeight > height + 1 || contentWidth > width + 1;

  const steps = (total, view) => {
    const out = [];
    for (let p = 0; p < total; p += view) {
      out.push(Math.min(p, Math.max(0, total - view)));
      if (p + view >= total) break;
    }
    return [...new Set(out)];
  };

  const ys = steps(height, viewHeight);
  const xs = steps(width, viewWidth);
  const positions = [];
  for (const y of ys) for (const x of xs) positions.push({ x, y });
  return { positions, width, height, truncated };
}

/** Largest canvas Chrome will reliably allocate. */
export const MAX_CANVAS_SIDE = 32767;
export const MAX_CANVAS_AREA = 268_000_000;

/**
 * The CSS-pixel height limit for a stitched image of `cssWidth` at `scale` device pixels per CSS pixel.
 */
export function maxStitchHeight(cssWidth, scale) {
  const devW = Math.max(1, Math.ceil(cssWidth * scale));
  const byArea = Math.floor(MAX_CANVAS_AREA / devW);
  return Math.floor(Math.min(MAX_CANVAS_SIDE, byArea) / scale);
}
