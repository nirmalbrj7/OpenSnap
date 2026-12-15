import { arrowHead, arrowHeadSize, normalizeRect, pixelBlock, stepRadius } from '../lib/geometry.js';

export const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Light or dark outline so text stays readable on any background. */
export function haloFor(color) {
  const hex = color.replace('#', '');
  const n = parseInt(hex.length === 3 ? hex.replace(/./g, '$&$&') : hex, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? 'rgba(20,28,26,.85)' : 'rgba(255,255,255,.92)';
}

let scratch = null;
function scratchCanvas(w, h) {
  if (!scratch) scratch = document.createElement('canvas');
  scratch.width = w;
  scratch.height = h;
  return scratch;
}

/** Pixelate a region of the source image onto ctx. The original pixels are not kept. */
function drawPixelate(ctx, s, image) {
  const r = normalizeRect(s.x1, s.y1, s.x2, s.y2);
  const x = Math.max(0, Math.floor(r.x));
  const y = Math.max(0, Math.floor(r.y));
  const w = Math.min(image.width - x, Math.ceil(r.w + (r.x - x)));
  const h = Math.min(image.height - y, Math.ceil(r.h + (r.y - y)));
  if (w < 1 || h < 1) return;
  const block = s.block || pixelBlock(4);
  const tw = Math.max(1, Math.ceil(w / block));
  const th = Math.max(1, Math.ceil(h / block));
  const tmp = scratchCanvas(tw, th);
  const tctx = tmp.getContext('2d');
  tctx.imageSmoothingEnabled = true;
  tctx.imageSmoothingQuality = 'high';
  tctx.drawImage(image, x, y, w, h, 0, 0, tw, th);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, 0, 0, tw, th, x, y, tw * block, th * block);
  ctx.restore();
}

function smoothPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) {
    ctx.lineTo(pts[0].x + 0.01, pts[0].y);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

/** Measure a text shape and return its width in image pixels. */
export function measureText(ctx, s) {
  ctx.save();
  ctx.font = `600 ${s.fontSize}px ${FONT_STACK}`;
  const w = Math.max(...s.text.split('\n').map((line) => ctx.measureText(line).width), s.fontSize * 0.5);
  ctx.restore();
  return w;
}

export function drawShape(ctx, s, image) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.size;

  switch (s.type) {
    case 'arrow': {
      const head = arrowHeadSize(s.size);
      const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
      const [tip, left, right] = arrowHead(s.x1, s.y1, s.x2, s.y2, head);
      const back = len > 0 ? Math.min(len, head * 0.8) / len : 0;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2 - (s.x2 - s.x1) * back, s.y2 - (s.y2 - s.y1) * back);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(left.x, left.y);
      ctx.lineTo(right.x, right.y);
      ctx.closePath();
      ctx.lineWidth = Math.max(1, s.size / 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'line':
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      break;
    case 'rect': {
      const r = normalizeRect(s.x1, s.y1, s.x2, s.y2);
      if (s.fill) ctx.fillRect(r.x, r.y, r.w, r.h);
      else ctx.strokeRect(r.x, r.y, r.w, r.h);
      break;
    }
    case 'ellipse': {
      const r = normalizeRect(s.x1, s.y1, s.x2, s.y2);
      ctx.beginPath();
      ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, Math.max(0.5, r.w / 2), Math.max(0.5, r.h / 2), 0, 0, Math.PI * 2);
      if (s.fill) ctx.fill();
      else ctx.stroke();
      break;
    }
    case 'highlight': {
      const r = normalizeRect(s.x1, s.y1, s.x2, s.y2);
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.55;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      break;
    }
    case 'pen':
      smoothPath(ctx, s.points);
      ctx.stroke();
      break;
    case 'text': {
      ctx.font = `600 ${s.fontSize}px ${FONT_STACK}`;
      ctx.textBaseline = 'top';
      ctx.lineWidth = Math.max(2, s.fontSize / 5);
      ctx.strokeStyle = haloFor(s.color);
      const lines = s.text.split('\n');
      lines.forEach((line, i) => {
        const y = s.y1 + i * s.fontSize * 1.25;
        ctx.strokeText(line, s.x1, y);
        ctx.fillText(line, s.x1, y);
      });
      break;
    }
    case 'step': {
      const r = stepRadius(s);
      ctx.beginPath();
      ctx.arc(s.x1, s.y1, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = Math.max(2, r / 6);
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      ctx.fillStyle = haloFor(s.color) === 'rgba(20,28,26,.85)' ? '#1b2421' : '#fff';
      ctx.font = `700 ${Math.round(r * 1.1)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(s.n), s.x1, s.y1 + r * 0.06);
      break;
    }
    case 'blur':
      drawPixelate(ctx, s, image);
      break;
    default:
      break;
  }
  ctx.restore();
}

/**
 * Draw the image and all annotations. `view` is the visible part of the image
 * ({x, y, w, h}); the canvas must already be that size.
 */
export function renderDoc(ctx, image, shapes, view, { skipId = null } = {}) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.translate(-view.x, -view.y);
  ctx.drawImage(image, 0, 0);
  for (const s of shapes) if (s.id !== skipId) drawShape(ctx, s, image);
  ctx.restore();
}
