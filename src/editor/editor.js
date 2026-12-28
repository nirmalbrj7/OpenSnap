import { initAppearance } from '../design/appearance.js';
import { renderDoc, drawShape, measureText, FONT_STACK } from './render.js';
import {
  normalizeRect,
  clampRect,
  hitTest,
  shapeBounds,
  translateShape,
  hasEndHandles,
  pixelBlock,
} from '../lib/geometry.js';
import { History } from '../lib/history.js';
import { buildFilename } from '../lib/filename.js';
import { jpegToPdf } from '../lib/pdf.js';
import { getCapture, updateCapture } from '../lib/store.js';
import { loadSettings, FORMATS } from '../lib/settings.js';

void initAppearance();

/* ---------- Tool and palette definitions ---------- */

const ICONS = {
  select: '<path d="M5 3l14 8-6 1.5L10 19z"/>',
  arrow: '<path d="M5 19 19 5"/><path d="M10 5h9v9"/>',
  line: '<path d="M5 19 19 5"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>',
  pen: '<path d="M4 18c3-6 5 2 8-4s5-4 8-8"/>',
  highlight: '<path d="M4 20h7"/><path d="m8 15 9-9 3 3-9 9H8z"/><path d="m14 9 3 3"/>',
  text: '<path d="M5 6V4h14v2"/><path d="M12 4v16"/><path d="M9 20h6"/>',
  step: '<circle cx="12" cy="12" r="8.5"/><path d="M10.5 9.5 12.5 8v8"/>',
  blur: '<path d="M4 4h4v4H4zM12 4h4v4h-4zM8 8h4v4H8zM16 8h4v4h-4zM4 12h4v4H4zM12 12h4v4h-4zM8 16h4v4H8zM16 16h4v4h-4z"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
};

const TOOLS = [
  { id: 'select', label: 'Select and move', key: 'V' },
  { id: 'arrow', label: 'Arrow', key: 'A' },
  { id: 'line', label: 'Line', key: 'L' },
  { id: 'rect', label: 'Rectangle', key: 'R' },
  { id: 'ellipse', label: 'Ellipse', key: 'O' },
  { id: 'pen', label: 'Pen', key: 'P' },
  { id: 'highlight', label: 'Highlighter', key: 'H' },
  { id: 'text', label: 'Text', key: 'T' },
  { id: 'step', label: 'Numbered step', key: 'N' },
  { id: 'blur', label: 'Blur (pixelate)', key: 'B' },
  { id: 'crop', label: 'Crop', key: 'C' },
];

const COLORS = [
  { value: '#d93a2b', name: 'Red' },
  { value: '#ffcc33', name: 'Yellow' },
  { value: '#2f6fd6', name: 'Blue' },
  { value: '#2c9f6a', name: 'Green' },
  { value: '#1b2421', name: 'Black' },
  { value: '#ffffff', name: 'White' },
];

// Stroke width and text size presets, in CSS pixels before scaling to the image.
const SIZES = [
  { stroke: 2, font: 14, label: 'Small' },
  { stroke: 4, font: 18, label: 'Medium' },
  { stroke: 7, font: 26, label: 'Large' },
  { stroke: 11, font: 38, label: 'Extra large' },
];

/* ---------- State ---------- */

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const topbar = document.querySelector('.topbar');
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--actual-top-h', topbar.offsetHeight + 'px');
  if (state.fitMode && state.doc) { layout(); renderOverlay(); }
}).observe(topbar);
const sheet = $('sheet');
const base = $('base');
const overlay = $('overlay');
const bctx = base.getContext('2d');
const octx = overlay.getContext('2d');

const state = {
  captureId: null,
  meta: { url: '', title: '' },
  image: null, // ImageBitmap
  doc: null, // { width, height, scale, crop, shapes }
  tool: 'arrow',
  color: COLORS[0].value,
  sizeIndex: 1,
  fill: false,
  zoom: 1,
  fitMode: true,
  selectedId: null,
  settings: null,
  cropDraft: null,
};

const history = new History();
let gesture = null;
let textEditor = null;
let nextId = 1;
let saveTimer = null;

/* ---------- Helpers ---------- */

function view() {
  const d = state.doc;
  if (state.tool === 'crop') return { x: 0, y: 0, w: d.width, h: d.height };
  return d.crop || { x: 0, y: 0, w: d.width, h: d.height };
}

function cssPerPx() {
  return state.zoom / state.doc.scale;
}

function toImage(e) {
  const r = overlay.getBoundingClientRect();
  const v = view();
  return {
    x: ((e.clientX - r.left) / r.width) * v.w + v.x,
    y: ((e.clientY - r.top) / r.height) * v.h + v.y,
  };
}

function strokeFor(i = state.sizeIndex) {
  return Math.max(1, Math.round(SIZES[i].stroke * state.doc.scale));
}

function fontFor(i = state.sizeIndex) {
  return Math.round(SIZES[i].font * state.doc.scale);
}

function selected() {
  return state.doc?.shapes.find((s) => s.id === state.selectedId) || null;
}

let noticeTimer = null;
function notify(text, { error = false, ms = 3200 } = {}) {
  const n = $('notice');
  n.textContent = text;
  n.classList.toggle('error', error);
  n.hidden = false;
  clearTimeout(noticeTimer);
  if (ms) noticeTimer = setTimeout(() => (n.hidden = true), ms);
}

function snapshot() {
  return { crop: state.doc.crop, shapes: state.doc.shapes };
}

function commit(mutator) {
  history.push(snapshot());
  mutator();
  afterChange();
}

function afterChange() {
  $('undo').disabled = !history.canUndo;
  $('redo').disabled = !history.canRedo;
  renderBase();
  renderOverlay();
  scheduleSave();
}

function scheduleSave() {
  if (!state.captureId) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
}

function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (state.captureId && state.doc) updateCapture(state.captureId, { doc: snapshot() }).catch(() => {});
}

/*
 * A database write can't finish while the tab is closing or reloading, so a change made
 * in the last moment is also kept in localStorage, which writes at once. The next time
 * this capture opens, that copy is used and removed. It stays on this device like the
 * capture itself, and copies older than a day are deleted.
 */
const PENDING = 'opensnap-pending:';
const PENDING_KEEP_MS = 24 * 60 * 60 * 1000;

window.addEventListener('pagehide', () => {
  if (!saveTimer || !state.captureId || !state.doc) return;
  try {
    localStorage.setItem(PENDING + state.captureId, JSON.stringify({ t: Date.now(), doc: snapshot() }));
  } catch {
    // Storage full or unavailable: the database save below is the fallback.
  }
  saveNow();
});

function takePendingDoc(id) {
  let doc = null;
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(PENDING)) continue;
      let item = null;
      try {
        item = JSON.parse(localStorage.getItem(key) || 'null');
      } catch {
        // A damaged copy is removed below.
      }
      if (key === PENDING + id && item?.doc) doc = item.doc;
      if (key === PENDING + id || !item || Date.now() - item.t > PENDING_KEEP_MS) localStorage.removeItem(key);
    }
  } catch {
    return null;
  }
  return doc;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && saveTimer) saveNow();
});

function newId() {
  return `s${nextId++}`;
}

/* ---------- Rendering ---------- */

function layout() {
  if (!state.doc) return;
  const v = view();
  if (base.width !== v.w || base.height !== v.h) {
    base.width = overlay.width = v.w;
    base.height = overlay.height = v.h;
  }
  if (state.fitMode) state.zoom = fitZoom();
  const f = cssPerPx();
  sheet.style.width = `${Math.round(v.w * f)}px`;
  sheet.style.height = `${Math.round(v.h * f)}px`;
  $('zoom-fit').textContent = `${Math.round(state.zoom * 100)}%`;
  positionTextEditor();
}

function fitZoom() {
  const v = view();
  const s = state.doc.scale;
  const stageStyle = getComputedStyle(stage);
  const availW = stage.clientWidth - parseFloat(stageStyle.paddingLeft) - parseFloat(stageStyle.paddingRight);
  const availH = stage.clientHeight - parseFloat(stageStyle.paddingTop) - parseFloat(stageStyle.paddingBottom);
  const cssW = v.w / s;
  const cssH = v.h / s;
  const byWidth = availW / cssW;
  // Tall full-page captures fit by width and scroll; everything else fits both ways.
  const byHeight = cssH > availH * 2.5 ? Infinity : availH / cssH;
  return Math.max(0.05, Math.min(1, byWidth, byHeight));
}

function renderBase() {
  if (!state.doc) return;
  layout();
  const skip = gesture?.type === 'move' || gesture?.type === 'handle' ? state.selectedId : null;
  renderDoc(bctx, state.image, state.doc.shapes, view(), { skipId: skip });
}

function renderOverlay() {
  if (!state.doc) return;
  const v = view();
  octx.setTransform(1, 0, 0, 1, 0, 0);
  octx.clearRect(0, 0, overlay.width, overlay.height);
  octx.translate(-v.x, -v.y);
  const px = 1 / cssPerPx(); // one CSS pixel in image pixels

  if (state.tool === 'crop') {
    drawCropOverlay(px);
    return;
  }

  if (gesture?.draft) drawShape(octx, gesture.draft, state.image);

  const s = selected();
  if (s && state.tool === 'select') {
    if (gesture?.type === 'move' || gesture?.type === 'handle') drawShape(octx, s, state.image);
    const b = shapeBounds(s);
    octx.save();
    octx.lineWidth = px * 1.5;
    octx.setLineDash([px * 5, px * 4]);
    octx.strokeStyle = '#1b2421';
    const pad = px * 5;
    octx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
    octx.strokeStyle = '#ffffff';
    octx.lineDashOffset = px * 4.5;
    octx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
    octx.restore();
    if (hasEndHandles(s)) {
      drawHandle(s.x1, s.y1, px);
      drawHandle(s.x2, s.y2, px);
    }
  }
}

function drawHandle(x, y, px) {
  const r = px * 6;
  octx.save();
  octx.fillStyle = '#ffffff';
  octx.strokeStyle = '#2f5d50';
  octx.lineWidth = px * 2;
  octx.beginPath();
  octx.rect(x - r, y - r, r * 2, r * 2);
  octx.fill();
  octx.stroke();
  octx.restore();
}

function drawCropOverlay(px) {
  const d = state.doc;
  const c = state.cropDraft;
  octx.save();
  octx.fillStyle = 'rgba(15, 30, 26, 0.55)';
  if (!c) {
    octx.restore();
    return;
  }
  octx.beginPath();
  octx.rect(0, 0, d.width, d.height);
  octx.rect(c.x, c.y, c.w, c.h);
  octx.fill('evenodd');
  octx.strokeStyle = '#ffcc33';
  octx.lineWidth = px * 2;
  octx.strokeRect(c.x, c.y, c.w, c.h);
  // Rule-of-thirds guides help line up the crop.
  octx.strokeStyle = 'rgba(255,255,255,.45)';
  octx.lineWidth = px;
  octx.beginPath();
  for (const t of [1 / 3, 2 / 3]) {
    octx.moveTo(c.x + c.w * t, c.y);
    octx.lineTo(c.x + c.w * t, c.y + c.h);
    octx.moveTo(c.x, c.y + c.h * t);
    octx.lineTo(c.x + c.w, c.y + c.h * t);
  }
  octx.stroke();
  for (const [x, y] of cropCorners(c)) drawHandle(x, y, px);
  // Size label
  const label = `${Math.round(c.w / d.scale)} × ${Math.round(c.h / d.scale)}`;
  octx.font = `600 ${px * 12}px ${FONT_STACK}`;
  const tw = octx.measureText(label).width + px * 12;
  const ly = c.y > px * 26 ? c.y - px * 24 : c.y + px * 6;
  octx.fillStyle = '#1b2421';
  octx.fillRect(c.x, ly, tw, px * 20);
  octx.fillStyle = '#ffffff';
  octx.textBaseline = 'middle';
  octx.fillText(label, c.x + px * 6, ly + px * 10);
  octx.restore();
}

function cropCorners(c) {
  return [
    [c.x, c.y],
    [c.x + c.w, c.y],
    [c.x, c.y + c.h],
    [c.x + c.w, c.y + c.h],
  ];
}

/* ---------- Toolbar UI ---------- */

function buildRail() {
  const tools = $('tools');
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.className = 'tool nds-icon-btn';
    b.dataset.tool = t.id;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', `${t.label} (${t.key})`);
    b.title = `${t.label} (${t.key})`;
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[t.id]}</svg><span class="key" aria-hidden="true">${t.key}</span>`;
    b.addEventListener('click', () => setTool(t.id));
    tools.appendChild(b);
  }

  const sw = $('swatch-set');
  for (const c of COLORS) {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.style.backgroundColor = c.value;
    b.dataset.color = c.value;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', c.name);
    b.title = c.name;
    b.addEventListener('click', () => setColor(c.value));
    sw.appendChild(b);
  }
  $('color-input').addEventListener('input', (e) => setColor(e.target.value));

  const sizes = $('sizes');
  SIZES.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'size nds-icon-btn';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', `${s.label} size`);
    b.title = `${s.label} size (${i + 1})`;
    b.innerHTML = `<i style="height:${Math.max(2, s.stroke * 0.8)}px"></i>`;
    b.addEventListener('click', () => setSize(i));
    sizes.appendChild(b);
  });

  $('fill').addEventListener('click', () => setFill(!state.fill));
  for (const group of [tools, sw, sizes]) {
    group.addEventListener('keydown', (event) => {
      const radios = [...group.querySelectorAll('[role=radio]')];
      const index = radios.indexOf(event.target);
      const direction = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
      if (index < 0 || (direction === undefined && !['Home', 'End'].includes(event.key))) return;
      event.preventDefault();
      event.stopPropagation();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? radios.length - 1
        : (index + direction + radios.length) % radios.length;
      radios[next].click();
      radios[next].focus();
    });
  }
  syncRail();
}

function syncRail() {
  for (const b of document.querySelectorAll('.tool')) b.setAttribute('aria-checked', String(b.dataset.tool === state.tool));
  for (const b of document.querySelectorAll('.swatch')) b.setAttribute('aria-checked', String(b.dataset.color === state.color));
  document.querySelectorAll('.size').forEach((b, i) => b.setAttribute('aria-checked', String(i === state.sizeIndex)));
  for (const group of ['tools', 'swatch-set', 'sizes']) {
    const radios = [...$(group).querySelectorAll('[role=radio]')];
    const selected = radios.find((b) => b.getAttribute('aria-checked') === 'true') || radios[0];
    radios.forEach((b) => { b.tabIndex = b === selected ? 0 : -1; });
  }
  $('fill').setAttribute('aria-pressed', String(state.fill));
  sheet.dataset.tool = state.tool;
}

function setTool(id) {
  if (!state.doc && id !== state.tool) {
    state.tool = id;
    syncRail();
    return;
  }
  closeTextEditor(true);
  const wasCrop = state.tool === 'crop';
  state.tool = id;
  if (id !== 'select') state.selectedId = null;
  // A red highlighter is rarely wanted; start it in yellow unless a color was picked.
  if (id === 'highlight' && !state.colorTouched) state.color = COLORS[1].value;
  else if (id !== 'highlight' && !state.colorTouched) state.color = COLORS[0].value;
  if (id === 'crop') {
    state.cropDraft = state.doc.crop ? { ...state.doc.crop } : null;
    $('cropbar').hidden = false;
  } else if (wasCrop) {
    state.cropDraft = null;
    $('cropbar').hidden = true;
  }
  syncRail();
  if (state.doc) {
    renderBase();
    renderOverlay();
  }
}

function applyToSelection(change) {
  const s = selected();
  if (!s || state.tool !== 'select') return;
  commit(() => {
    state.doc.shapes = state.doc.shapes.map((x) => {
      if (x.id !== s.id) return x;
      const next = { ...x, ...change(x) };
      if (next.type === 'text') next.width = measureText(bctx, next);
      return next;
    });
  });
}

function setColor(value) {
  state.color = value;
  state.colorTouched = true;
  syncRail();
  applyToSelection(() => ({ color: value }));
}

function setSize(i) {
  state.sizeIndex = i;
  syncRail();
  applyToSelection((x) => {
    if (x.type === 'text' || x.type === 'step') return { fontSize: fontFor(i) };
    if (x.type === 'blur') return { block: pixelBlock(SIZES[i].stroke, state.doc.scale), size: strokeFor(i) };
    if (x.type === 'highlight') return {};
    return { size: strokeFor(i) };
  });
}

function setFill(on) {
  state.fill = on;
  syncRail();
  applyToSelection((x) => (x.type === 'rect' || x.type === 'ellipse' ? { fill: on } : {}));
}

/* ---------- Pointer gestures ---------- */

function handleAt(p, s) {
  if (!s || !hasEndHandles(s)) return null;
  const tol = 9 / cssPerPx();
  if (Math.abs(p.x - s.x1) <= tol && Math.abs(p.y - s.y1) <= tol) return 1;
  if (Math.abs(p.x - s.x2) <= tol && Math.abs(p.y - s.y2) <= tol) return 2;
  return null;
}

function shapeAt(p) {
  const tol = 6 / cssPerPx();
  for (let i = state.doc.shapes.length - 1; i >= 0; i--) {
    if (hitTest(state.doc.shapes[i], p, tol)) return state.doc.shapes[i];
  }
  return null;
}

function constrain(start, p, type, shift) {
  if (!shift) return p;
  const dx = p.x - start.x;
  const dy = p.y - start.y;
  if (type === 'arrow' || type === 'line') {
    const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
    const len = Math.hypot(dx, dy);
    return { x: start.x + Math.cos(angle) * len, y: start.y + Math.sin(angle) * len };
  }
  const m = Math.max(Math.abs(dx), Math.abs(dy));
  return { x: start.x + Math.sign(dx || 1) * m, y: start.y + Math.sign(dy || 1) * m };
}

function newShape(type, p) {
  const s = { id: newId(), type, color: state.color, size: strokeFor() };
  if (type === 'pen') s.points = [p];
  else Object.assign(s, { x1: p.x, y1: p.y, x2: p.x, y2: p.y });
  if (type === 'rect' || type === 'ellipse') s.fill = state.fill;
  if (type === 'blur') s.block = pixelBlock(SIZES[state.sizeIndex].stroke, state.doc.scale);
  return s;
}

overlay.addEventListener('pointerdown', (e) => {
  if (!state.doc || e.button !== 0) return;
  if (textEditor) {
    closeTextEditor(true);
    return;
  }
  overlay.setPointerCapture(e.pointerId);
  const p = toImage(e);
  const tool = state.tool;

  if (tool === 'crop') {
    const c = state.cropDraft;
    const tol = 10 / cssPerPx();
    const corner = c ? cropCorners(c).findIndex(([x, y]) => Math.abs(p.x - x) <= tol && Math.abs(p.y - y) <= tol) : -1;
    if (corner >= 0) {
      const [ox, oy] = cropCorners(c)[3 - corner];
      gesture = { type: 'crop-new', start: { x: ox, y: oy } };
    } else if (c && p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h) {
      gesture = { type: 'crop-move', start: p, orig: { ...c } };
    } else {
      gesture = { type: 'crop-new', start: p };
      state.cropDraft = { x: p.x, y: p.y, w: 0, h: 0 };
    }
    return;
  }

  if (tool === 'select') {
    const sel = selected();
    const h = handleAt(p, sel);
    if (h) {
      gesture = { type: 'handle', which: h, orig: { ...sel } };
      history.push(snapshot());
      renderBase();
      renderOverlay();
      return;
    }
    const hit = shapeAt(p);
    state.selectedId = hit?.id || null;
    if (hit) {
      gesture = { type: 'move', start: p, orig: hit, moved: false };
      renderBase();
    }
    renderOverlay();
    return;
  }

  if (tool === 'text') {
    e.preventDefault();
    openTextEditor({ x: p.x, y: p.y });
    return;
  }

  if (tool === 'step') {
    const n = Math.max(0, ...state.doc.shapes.filter((s) => s.type === 'step').map((s) => s.n)) + 1;
    commit(() => {
      state.doc.shapes = [...state.doc.shapes, { id: newId(), type: 'step', x1: p.x, y1: p.y, n, color: state.color, fontSize: fontFor(), size: 0 }];
    });
    return;
  }

  gesture = { type: 'draw', start: p, draft: newShape(tool, p) };
  renderOverlay();
});

overlay.addEventListener('pointermove', (e) => {
  if (!state.doc) return;
  const p = toImage(e);

  if (!gesture) {
    if (state.tool === 'select') {
      const onHandle = handleAt(p, selected());
      overlay.style.cursor = onHandle ? 'grab' : shapeAt(p) ? 'move' : 'default';
    } else overlay.style.cursor = '';
    return;
  }

  const d = state.doc;
  switch (gesture.type) {
    case 'draw': {
      const s = gesture.draft;
      if (s.type === 'pen') {
        const last = s.points[s.points.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) >= 1.5) s.points.push(p);
      } else {
        const q = constrain(gesture.start, p, s.type, e.shiftKey);
        s.x2 = q.x;
        s.y2 = q.y;
      }
      break;
    }
    case 'move': {
      const dx = p.x - gesture.start.x;
      const dy = p.y - gesture.start.y;
      if (!gesture.moved && Math.hypot(dx, dy) < 2 / cssPerPx()) return;
      if (!gesture.moved) {
        history.push(snapshot());
        gesture.moved = true;
        renderBase();
      }
      const moved = translateShape(gesture.orig, dx, dy);
      d.shapes = d.shapes.map((s) => (s.id === moved.id ? moved : s));
      break;
    }
    case 'handle': {
      const o = gesture.orig;
      const anchor = gesture.which === 1 ? { x: o.x2, y: o.y2 } : { x: o.x1, y: o.y1 };
      const q = constrain(anchor, p, o.type, e.shiftKey);
      const next = gesture.which === 1 ? { ...o, x1: q.x, y1: q.y } : { ...o, x2: q.x, y2: q.y };
      d.shapes = d.shapes.map((s) => (s.id === o.id ? next : s));
      break;
    }
    case 'crop-new': {
      const q = { x: Math.max(0, Math.min(d.width, p.x)), y: Math.max(0, Math.min(d.height, p.y)) };
      const c = constrain(gesture.start, q, 'rect', e.shiftKey);
      state.cropDraft = clampRect(normalizeRect(gesture.start.x, gesture.start.y, c.x, c.y), { x: 0, y: 0, w: d.width, h: d.height });
      break;
    }
    case 'crop-move': {
      const o = gesture.orig;
      const x = Math.max(0, Math.min(d.width - o.w, o.x + p.x - gesture.start.x));
      const y = Math.max(0, Math.min(d.height - o.h, o.y + p.y - gesture.start.y));
      state.cropDraft = { ...o, x, y };
      break;
    }
    default:
      break;
  }
  renderOverlay();
});

function endGesture() {
  if (!gesture) return;
  const g = gesture;
  gesture = null;

  if (g.type === 'draw') {
    const s = g.draft;
    const tiny =
      s.type === 'pen'
        ? s.points.length < 2
        : Math.hypot(s.x2 - s.x1, s.y2 - s.y1) < 4 / cssPerPx() ||
          (['rect', 'ellipse', 'highlight', 'blur'].includes(s.type) && (Math.abs(s.x2 - s.x1) < 3 || Math.abs(s.y2 - s.y1) < 3));
    if (!tiny) {
      commit(() => {
        state.doc.shapes = [...state.doc.shapes, s];
      });
      return;
    }
    renderOverlay();
    return;
  }

  if (g.type === 'move' || g.type === 'handle') {
    if (g.type === 'move' && !g.moved) {
      renderBase();
      renderOverlay();
      return;
    }
    afterChange();
    return;
  }

  if (g.type === 'crop-new' && state.cropDraft && (state.cropDraft.w < 4 || state.cropDraft.h < 4)) {
    state.cropDraft = null;
  }
  renderOverlay();
}

overlay.addEventListener('pointerup', endGesture);
overlay.addEventListener('pointercancel', endGesture);

overlay.addEventListener('dblclick', (e) => {
  if (!state.doc || state.tool !== 'select') return;
  const hit = shapeAt(toImage(e));
  if (hit?.type === 'text') openTextEditor({ x: hit.x1, y: hit.y1 }, hit);
});

/* ---------- Text editing ---------- */

function openTextEditor(at, existing = null) {
  closeTextEditor(true);
  const ta = document.createElement('textarea');
  ta.className = 'text-edit';
  ta.setAttribute('aria-label', 'Text annotation');
  ta.spellcheck = false;
  const fontSize = existing?.fontSize ?? fontFor();
  const color = existing?.color ?? state.color;
  ta.value = existing?.text ?? '';
  ta.style.color = color;
  textEditor = { el: ta, at, fontSize, color, existing };
  sheet.appendChild(ta);
  if (existing) {
    state.selectedId = existing.id;
    history.push(snapshot());
    state.doc.shapes = state.doc.shapes.filter((s) => s.id !== existing.id);
    textEditor.pushed = true;
    renderBase();
    renderOverlay();
  }
  positionTextEditor();
  ta.addEventListener('input', positionTextEditor);
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeTextEditor(Boolean(existing));
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      closeTextEditor(true);
    }
    e.stopPropagation();
  });
  ta.addEventListener('blur', () => closeTextEditor(true));
  requestAnimationFrame(() => ta.focus());
}

function positionTextEditor() {
  if (!textEditor || !state.doc) return;
  const { el, at, fontSize } = textEditor;
  const v = view();
  const f = cssPerPx();
  el.style.left = `${(at.x - v.x) * f}px`;
  el.style.top = `${(at.y - v.y) * f}px`;
  el.style.fontSize = `${fontSize * f}px`;
  el.style.height = 'auto';
  el.style.width = 'auto';
  el.style.height = `${el.scrollHeight + 2}px`;
  el.style.width = `${Math.max(fontSize * f * 2, el.scrollWidth + 4)}px`;
}

function closeTextEditor(save) {
  if (!textEditor) return;
  const t = textEditor;
  textEditor = null;
  t.el.remove();
  const text = t.el.value.replace(/\s+$/, '');
  if (save && text) {
    const shape = {
      id: t.existing?.id || newId(),
      type: 'text',
      x1: t.at.x,
      y1: t.at.y,
      text,
      color: t.color,
      fontSize: t.fontSize,
      size: 0,
    };
    shape.width = measureText(bctx, shape);
    if (t.pushed) {
      state.doc.shapes = [...state.doc.shapes, shape];
      afterChange();
    } else {
      commit(() => {
        state.doc.shapes = [...state.doc.shapes, shape];
      });
    }
    if (state.tool === 'select') state.selectedId = shape.id;
  } else if (t.pushed) {
    if (!save && t.existing) state.doc.shapes = [...state.doc.shapes, t.existing];
    afterChange();
  }
  renderOverlay();
}

/* ---------- Crop ---------- */

$('crop-apply').addEventListener('click', applyCrop);
$('crop-cancel').addEventListener('click', () => setTool('select'));
$('crop-reset').addEventListener('click', () => {
  if (state.doc.crop) commit(() => (state.doc.crop = null));
  state.cropDraft = null;
  setTool('select');
  notify('Showing the whole image.');
});

function applyCrop() {
  const c = state.cropDraft;
  if (!c) {
    setTool('select');
    return;
  }
  const r = { x: Math.round(c.x), y: Math.round(c.y), w: Math.round(c.w), h: Math.round(c.h) };
  const full = r.x === 0 && r.y === 0 && r.w === state.doc.width && r.h === state.doc.height;
  commit(() => (state.doc.crop = full ? null : r));
  state.fitMode = true;
  setTool('select');
}

/* ---------- Undo, zoom, keyboard ---------- */

function undo() {
  closeTextEditor(true);
  const prev = history.undo(snapshot());
  if (!prev) return;
  Object.assign(state.doc, prev);
  state.selectedId = null;
  afterChange();
}

function redo() {
  closeTextEditor(true);
  const next = history.redo(snapshot());
  if (!next) return;
  Object.assign(state.doc, next);
  state.selectedId = null;
  afterChange();
}

function deleteSelected() {
  const s = selected();
  if (!s) return;
  commit(() => {
    state.doc.shapes = state.doc.shapes.filter((x) => x.id !== s.id);
  });
  state.selectedId = null;
  renderOverlay();
}

function setZoom(z) {
  if (!state.doc) return;
  const cx = stage.scrollLeft + stage.clientWidth / 2;
  const cy = stage.scrollTop + stage.clientHeight / 2;
  const before = state.zoom;
  state.fitMode = false;
  state.zoom = Math.max(0.05, Math.min(8, z));
  layout();
  const k = state.zoom / before;
  stage.scrollLeft = cx * k - stage.clientWidth / 2;
  stage.scrollTop = cy * k - stage.clientHeight / 2;
  renderOverlay();
}

const ZOOM_STEPS = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8];
function zoomStep(dir) {
  const z = state.zoom;
  const next = dir > 0 ? ZOOM_STEPS.find((s) => s > z + 0.001) : [...ZOOM_STEPS].reverse().find((s) => s < z - 0.001);
  setZoom(next ?? z);
}

$('undo').addEventListener('click', undo);
$('redo').addEventListener('click', redo);
$('zoom-in').addEventListener('click', () => zoomStep(1));
$('zoom-out').addEventListener('click', () => zoomStep(-1));
$('zoom-fit').addEventListener('click', () => {
  if (!state.doc) return;
  state.fitMode = true;
  layout();
  renderOverlay();
});

stage.addEventListener(
  'wheel',
  (e) => {
    if (!(e.ctrlKey || e.metaKey) || !state.doc) return;
    e.preventDefault();
    setZoom(state.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
  },
  { passive: false },
);

window.addEventListener('resize', () => {
  if (state.fitMode && state.doc) {
    layout();
    renderOverlay();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
  if (e.target instanceof HTMLSelectElement) return;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();

  if (mod && k === 'z') {
    e.preventDefault();
    if (e.shiftKey) redo();
    else undo();
    return;
  }
  if (mod && k === 'y') {
    e.preventDefault();
    redo();
    return;
  }
  if (mod && k === 's') {
    e.preventDefault();
    download();
    return;
  }
  if (mod && k === 'c') {
    if (window.getSelection()?.toString()) return;
    e.preventDefault();
    copyImage();
    return;
  }
  if (mod && k === '0') {
    e.preventDefault();
    $('zoom-fit').click();
    return;
  }
  if (mod) return;

  if (state.tool === 'crop') {
    if (k === 'enter') applyCrop();
    else if (k === 'escape') setTool('select');
    return;
  }
  if (k === 'delete' || k === 'backspace') {
    e.preventDefault();
    deleteSelected();
    return;
  }
  if (k === 'escape') {
    state.selectedId = null;
    renderOverlay();
    return;
  }
  if (k.startsWith('arrow') && selected()) {
    e.preventDefault();
    const step = (e.shiftKey ? 10 : 1) * state.doc.scale;
    const d = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }[k];
    const s = selected();
    commit(() => {
      state.doc.shapes = state.doc.shapes.map((x) => (x.id === s.id ? translateShape(x, d[0], d[1]) : x));
    });
    return;
  }
  if (k === '+' || k === '=') return zoomStep(1);
  if (k === '-') return zoomStep(-1);
  if (k === 'f') return setFill(!state.fill);
  if (['1', '2', '3', '4'].includes(k)) return setSize(Number(k) - 1);
  const tool = TOOLS.find((t) => t.key.toLowerCase() === k);
  if (tool) setTool(tool.id);
});

/* ---------- Export ---------- */

function flatten() {
  const v = state.doc.crop || { x: 0, y: 0, w: state.doc.width, h: state.doc.height };
  const c = document.createElement('canvas');
  c.width = v.w;
  c.height = v.h;
  const ctx = c.getContext('2d');
  renderDoc(ctx, state.image, state.doc.shapes, v);
  return c;
}

function canvasBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The image is too large to export.'))), mime, quality),
  );
}

async function exportBlob(format) {
  closeTextEditor(true);
  const q = state.settings.quality;
  const canvas = flatten();
  if (format === 'png') return canvasBlob(canvas, 'image/png');
  if (format === 'webp') return canvasBlob(canvas, 'image/webp', q);
  // JPEG and PDF have no transparency, so put the image on white.
  const flat = document.createElement('canvas');
  flat.width = canvas.width;
  flat.height = canvas.height;
  const fctx = flat.getContext('2d');
  fctx.fillStyle = '#ffffff';
  fctx.fillRect(0, 0, flat.width, flat.height);
  fctx.drawImage(canvas, 0, 0);
  const jpeg = await canvasBlob(flat, 'image/jpeg', q);
  if (format === 'jpeg') return jpeg;
  const bytes = new Uint8Array(await jpeg.arrayBuffer());
  const pdf = jpegToPdf(bytes, flat.width, flat.height, {
    title: state.meta.title,
    pageWidth: flat.width / state.doc.scale,
    pageHeight: flat.height / state.doc.scale,
  });
  return new Blob([pdf], { type: 'application/pdf' });
}

async function download() {
  if (!state.doc) return;
  const format = $('format').value;
  try {
    const blob = await exportBlob(format);
    const filename = buildFilename({ url: state.meta.url, ext: FORMATS[format].ext });
    const url = URL.createObjectURL(blob);
    try {
      await chrome.downloads.download({ url, filename, saveAs: state.settings.saveAs });
      notify(`Saved ${filename}`);
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
  } catch (err) {
    if (/canceled/i.test(String(err))) return;
    notify(`Download failed: ${err.message || err}`, { error: true, ms: 6000 });
  }
}

async function copyImage() {
  if (!state.doc) return;
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': exportBlob('png') })]);
    notify('Copied the image to the clipboard.');
  } catch (err) {
    notify(`Copy failed: ${err.message || err}`, { error: true, ms: 6000 });
  }
}

$('download').addEventListener('click', download);
$('copy').addEventListener('click', copyImage);

/* ---------- Loading images ---------- */

async function loadImage(blob, meta = {}, savedDoc = null) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    notify("That file isn't an image OpenSnap can open.", { error: true, ms: 6000 });
    return;
  }
  state.image?.close?.();
  state.image = bitmap;
  state.meta = { url: meta.url || '', title: meta.title || '' };
  state.doc = {
    width: bitmap.width,
    height: bitmap.height,
    scale: meta.scale > 0 ? meta.scale : 1,
    crop: savedDoc?.crop || null,
    shapes: savedDoc?.shapes || [],
  };
  nextId = 1 + Math.max(0, ...state.doc.shapes.map((s) => Number(String(s.id).slice(1)) || 0));
  history.clear();
  state.selectedId = null;
  state.fitMode = true;
  $('empty').hidden = true;
  sheet.hidden = false;
  showTitle();
  if (state.tool === 'crop') setTool('select');
  afterChange();
  stage.scrollTo(0, 0);
}

function showTitle() {
  const el = $('doc-title');
  const { title, url } = state.meta;
  el.textContent = '';
  if (title) {
    const strong = document.createElement('strong');
    strong.textContent = title;
    el.append(strong);
  }
  if (url) el.append(document.createTextNode(`${title ? '  ' : ''}${url}`));
  el.title = [title, url].filter(Boolean).join('\n');
  document.title = title ? `${title} · OpenSnap` : 'OpenSnap editor';
}

function confirmReplace() {
  return !state.doc?.shapes.length || window.confirm('Open the new image? Your annotations on this one will be lost.');
}

async function openFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    notify('Choose an image file, such as PNG, JPEG or WebP.', { error: true });
    return;
  }
  if (!confirmReplace()) return;
  state.captureId = null;
  window.history.replaceState(null, '', location.pathname);
  await loadImage(file, { title: file.name, scale: 1 });
}

$('file').addEventListener('change', (e) => openFile(e.target.files[0]));

let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  if (![...e.dataTransfer.types].includes('Files')) return;
  dragDepth++;
  $('drop-hint').hidden = false;
});
window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) $('drop-hint').hidden = true;
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('drop-hint').hidden = true;
  openFile(e.dataTransfer.files[0]);
});
window.addEventListener('paste', (e) => {
  if (textEditor) return;
  const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
  if (item) {
    e.preventDefault();
    openFile(item.getAsFile());
  }
});

/* ---------- Start ---------- */

async function start() {
  buildRail();
  state.settings = await loadSettings();
  $('format').value = state.settings.format;

  const id = new URLSearchParams(location.search).get('id');
  if (id) {
    const rec = await getCapture(id).catch(() => null);
    if (rec?.blob) {
      state.captureId = id;
      await loadImage(rec.blob, rec, takePendingDoc(id) || rec.doc);
      if (rec.truncated) {
        notify('This page is taller than a browser image can be, so OpenSnap captured the top part.', { ms: 8000 });
      }
      return;
    }
    notify('This screenshot is no longer available. OpenSnap keeps captures for a day.', { error: true, ms: 8000 });
  }
  $('empty').hidden = false;
}

start();

// Exposed for automated tests.
window.__opensnapEditor = { state, setTool, setColor, setSize, exportBlob, undo, redo };
