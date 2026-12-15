/**
 * Functions injected into the captured page with chrome.scripting.executeScript({func}).
 * Chrome serializes each function on its own, so none of them may use anything
 * from the surrounding module. They share state through window.__opensnap.
 */

/** Measure the page and get it ready for a full-page capture. */
export function pagePrepare() {
  const state = (window.__opensnap = {
    hidden: [],
    style: null,
    scroller: null,
    startX: window.scrollX,
    startY: window.scrollY,
  });

  const style = document.createElement('style');
  style.textContent =
    'html::-webkit-scrollbar,body::-webkit-scrollbar{display:none!important}' +
    'html,body{scrollbar-width:none!important}' +
    '*{scroll-behavior:auto!important}';
  document.documentElement.appendChild(style);
  state.style = style;

  const root = document.scrollingElement || document.documentElement;
  const viewW = window.innerWidth;
  const viewH = window.innerHeight;
  let scroller = root;
  let clip = { left: 0, top: 0, width: viewW, height: viewH };

  // Many web apps scroll an inner panel instead of the page. Use the largest one.
  if (root.scrollHeight <= viewH + 1) {
    let best = null;
    let bestArea = 0;
    for (const el of document.querySelectorAll('body *')) {
      if (el.scrollHeight <= el.clientHeight + 40 || el.clientHeight < 100) continue;
      const oy = getComputedStyle(el).overflowY;
      if (oy !== 'auto' && oy !== 'scroll' && oy !== 'overlay') continue;
      const area = el.clientWidth * el.clientHeight;
      if (area > bestArea) {
        best = el;
        bestArea = area;
      }
    }
    if (best && bestArea > viewW * viewH * 0.3) {
      const r = best.getBoundingClientRect();
      scroller = best;
      clip = {
        left: Math.max(0, r.left + best.clientLeft),
        top: Math.max(0, r.top + best.clientTop),
        width: Math.min(best.clientWidth, viewW),
        height: Math.min(best.clientHeight, viewH),
      };
      state.startX = best.scrollLeft;
      state.startY = best.scrollTop;
    }
  }
  state.scroller = scroller;
  const isRoot = scroller === root;

  let contentWidth = isRoot ? Math.max(root.scrollWidth, document.body?.scrollWidth || 0, viewW) : scroller.scrollWidth;
  if (isRoot) {
    const ox = [document.documentElement, document.body].filter(Boolean).map((el) => getComputedStyle(el).overflowX);
    if (ox.includes('hidden') || ox.includes('clip') || contentWidth - viewW <= 2) contentWidth = viewW;
  }

  return {
    isRoot,
    viewWidth: viewW,
    viewHeight: viewH,
    clip,
    contentWidth,
    contentHeight: isRoot ? Math.max(root.scrollHeight, document.body?.scrollHeight || 0, viewH) : scroller.scrollHeight,
    dpr: window.devicePixelRatio || 1,
    title: document.title,
  };
}

/** Scroll to (x, y), optionally hide fixed and sticky elements, and wait for paint. */
export async function pageScrollTo(x, y, hideFixed, delay) {
  const state = window.__opensnap;
  const scroller = state.scroller;
  const root = document.scrollingElement || document.documentElement;
  if (scroller === root) window.scrollTo(x, y);
  else {
    scroller.scrollLeft = x;
    scroller.scrollTop = y;
  }

  if (hideFixed && !state.fixedDone) {
    state.fixedDone = true;
    for (const el of document.querySelectorAll('body *')) {
      const pos = getComputedStyle(el).position;
      if (pos === 'fixed' || pos === 'sticky') {
        state.hidden.push([el, el.style.getPropertyValue('visibility'), el.style.getPropertyPriority('visibility')]);
        el.style.setProperty('visibility', 'hidden', 'important');
      }
    }
  }

  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await new Promise((r) => setTimeout(r, delay));
  return scroller === root
    ? { x: window.scrollX, y: window.scrollY }
    : { x: scroller.scrollLeft, y: scroller.scrollTop };
}

/** Put the page back the way it was. */
export function pageRestore() {
  const state = window.__opensnap;
  if (!state) return true;
  for (const [el, value, priority] of state.hidden) {
    if (value) el.style.setProperty('visibility', value, priority);
    else el.style.removeProperty('visibility');
  }
  state.style?.remove();
  const root = document.scrollingElement || document.documentElement;
  if (!state.scroller || state.scroller === root) window.scrollTo(state.startX, state.startY);
  else {
    state.scroller.scrollLeft = state.startX;
    state.scroller.scrollTop = state.startY;
  }
  delete window.__opensnap;
  return true;
}

/** Page title and viewport width, for visible-area captures. */
export function pageInfo() {
  return { viewWidth: window.innerWidth, dpr: window.devicePixelRatio || 1, title: document.title };
}
