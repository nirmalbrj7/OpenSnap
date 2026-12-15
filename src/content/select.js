/*
 * Area selection overlay. Injected into the page when the user picks "Select area".
 * Drag to select, then release. Esc cancels. Nothing is sent anywhere except the
 * rectangle, which goes to OpenSnap's own background worker.
 */
(() => {
  if (window.__opensnapSelecting) return;
  window.__opensnapSelecting = true;

  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'closed' });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .layer { position: fixed; inset: 0; cursor: crosshair; user-select: none;
        font: 13px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; }
      .shade { position: fixed; background: rgba(20, 38, 33, 0.45); pointer-events: none; }
      .box { position: fixed; outline: 2px solid #ffcc33; box-shadow: 0 0 0 1px rgba(0,0,0,.5);
        pointer-events: none; display: none; }
      .size { position: fixed; background: #1b2421; color: #fff; padding: 3px 7px; border-radius: 4px;
        pointer-events: none; display: none; font-variant-numeric: tabular-nums; }
      .hint { position: fixed; left: 50%; top: 18px; transform: translateX(-50%); background: #1b2421;
        color: #f3f5f2; padding: 8px 14px; border-radius: 999px; pointer-events: none;
        box-shadow: 0 4px 16px rgba(0,0,0,.25); }
      .hint kbd { font: inherit; background: #3a4a45; border-radius: 4px; padding: 1px 6px; }
    </style>
    <div class="layer" tabindex="-1">
      <div class="shade" data-s="t"></div><div class="shade" data-s="b"></div>
      <div class="shade" data-s="l"></div><div class="shade" data-s="r"></div>
      <div class="box"></div><div class="size"></div>
      <div class="hint">Drag to select an area. <kbd>Esc</kbd> cancels.</div>
    </div>`;

  const layer = shadow.querySelector('.layer');
  const box = shadow.querySelector('.box');
  const size = shadow.querySelector('.size');
  const hint = shadow.querySelector('.hint');
  const shades = Object.fromEntries([...shadow.querySelectorAll('.shade')].map((el) => [el.dataset.s, el]));
  let start = null;
  let rect = null;

  function paint() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (!rect) {
      Object.assign(shades.t.style, { left: '0', top: '0', width: `${W}px`, height: `${H}px` });
      for (const k of ['b', 'l', 'r']) shades[k].style.display = 'none';
      return;
    }
    const { x, y, w, h } = rect;
    for (const k of ['b', 'l', 'r']) shades[k].style.display = 'block';
    Object.assign(shades.t.style, { left: '0', top: '0', width: `${W}px`, height: `${y}px` });
    Object.assign(shades.b.style, { left: '0', top: `${y + h}px`, width: `${W}px`, height: `${Math.max(0, H - y - h)}px` });
    Object.assign(shades.l.style, { left: '0', top: `${y}px`, width: `${x}px`, height: `${h}px` });
    Object.assign(shades.r.style, { left: `${x + w}px`, top: `${y}px`, width: `${Math.max(0, W - x - w)}px`, height: `${h}px` });
    Object.assign(box.style, { display: 'block', left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    size.textContent = `${Math.round(w)} × ${Math.round(h)}`;
    const below = y + h + 28 < H;
    Object.assign(size.style, { display: 'block', left: `${x}px`, top: `${below ? y + h + 6 : Math.max(4, y - 26)}px` });
  }

  function cleanup() {
    window.removeEventListener('keydown', onKey, true);
    host.remove();
    window.__opensnapSelecting = false;
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cleanup();
    }
  }

  layer.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    layer.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY };
    rect = { x: start.x, y: start.y, w: 0, h: 0 };
    hint.style.display = 'none';
    paint();
  });

  layer.addEventListener('pointermove', (e) => {
    if (!start) return;
    const x = Math.max(0, Math.min(e.clientX, window.innerWidth));
    const y = Math.max(0, Math.min(e.clientY, window.innerHeight));
    rect = { x: Math.min(start.x, x), y: Math.min(start.y, y), w: Math.abs(x - start.x), h: Math.abs(y - start.y) };
    paint();
  });

  layer.addEventListener('pointerup', async () => {
    if (!start) return;
    start = null;
    const chosen = rect;
    if (!chosen || chosen.w < 4 || chosen.h < 4) {
      rect = null;
      hint.style.display = 'block';
      box.style.display = 'none';
      size.style.display = 'none';
      paint();
      return;
    }
    cleanup();
    // Let the page repaint without the overlay before the screenshot is taken.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await new Promise((r) => setTimeout(r, 60));
    chrome.runtime.sendMessage({ type: 'opensnap:area', rect: chosen, viewWidth: window.innerWidth });
  });

  window.addEventListener('keydown', onKey, true);
  document.documentElement.appendChild(host);
  paint();
  layer.focus();
})();
