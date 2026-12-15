import { pagePrepare, pageScrollTo, pageRestore } from './lib/pagefns.js';
import { planScroll, maxStitchHeight } from './lib/scrollplan.js';
import { scaleRect, clampRect } from './lib/geometry.js';
import { putCapture, pruneCaptures } from './lib/store.js';
import { loadSettings } from './lib/settings.js';
import { isRestrictedUrl } from './lib/restricted.js';

// Chrome allows about two captureVisibleTab calls per second.
const CAPTURE_GAP_MS = 520;
let lastCaptureAt = 0;
let busy = false;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CaptureError extends Error {}

async function captureTab(windowId) {
  const wait = lastCaptureAt + CAPTURE_GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastCaptureAt = Date.now();
  try {
    return await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
  } catch (err) {
    if (/MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND/.test(String(err))) {
      await sleep(CAPTURE_GAP_MS);
      lastCaptureAt = Date.now();
      return chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
    }
    throw err;
  }
}

async function toBitmap(dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  return createImageBitmap(blob);
}

async function exec(tabId, func, args = []) {
  const [res] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
  return res?.result;
}

function checkTab(tab) {
  if (!tab || isRestrictedUrl(tab.url || tab.pendingUrl || '')) {
    throw new CaptureError("The browser doesn't let extensions capture this page. Try a regular web page.");
  }
}

async function setProgress(tabId, text) {
  try {
    await chrome.action.setBadgeBackgroundColor({ color: '#2F5D50', tabId });
    await chrome.action.setBadgeText({ text, tabId });
  } catch {
    /* the tab may have closed */
  }
}

async function openEditor(tab, blob, meta) {
  await pruneCaptures().catch(() => {});
  const id = await putCapture({ blob, url: tab.url, title: meta.title || tab.title || '', scale: meta.scale, truncated: !!meta.truncated, kind: meta.kind });
  await chrome.tabs.create({ url: chrome.runtime.getURL(`editor/editor.html?id=${encodeURIComponent(id)}`), index: tab.index + 1, openerTabId: tab.id });
  return id;
}

/** Capture what is on screen now. */
export async function captureVisible(tab) {
  checkTab(tab);
  const dataUrl = await captureTab(tab.windowId);
  const bitmap = await toBitmap(dataUrl);
  let scale = 1;
  let title = tab.title;
  try {
    const info = await exec(tab.id, () => ({ w: window.innerWidth, t: document.title }));
    scale = bitmap.width / info.w;
    title = info.t || title;
  } catch {
    /* scripting can fail on some pages; the image is still fine */
  }
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return openEditor(tab, blob, { title, scale, kind: 'visible' });
}

/** Scroll through the page, capture each part and stitch them into one image. */
export async function captureFull(tab) {
  checkTab(tab);
  const settings = await loadSettings();
  const m = await exec(tab.id, pagePrepare);
  if (!m) throw new CaptureError('OpenSnap could not read the page size.');
  const frames = [];
  try {
    // A first frame tells us how many device pixels make one CSS pixel.
    const probe = await toBitmap(await captureTab(tab.windowId));
    const scale = probe.width / m.viewWidth;
    probe.close();
    const plan = planScroll({
      contentWidth: m.contentWidth,
      contentHeight: m.contentHeight,
      viewWidth: m.clip.width,
      viewHeight: m.clip.height,
      maxHeight: maxStitchHeight(Math.min(m.contentWidth, 16000), scale),
      maxWidth: 16000,
    });

    for (let i = 0; i < plan.positions.length; i++) {
      const pos = plan.positions[i];
      await setProgress(tab.id, `${Math.round((i / plan.positions.length) * 100)}%`);
      const actual = await exec(tab.id, pageScrollTo, [pos.x, pos.y, settings.hideFixed && i > 0, settings.frameDelay]);
      const bitmap = await toBitmap(await captureTab(tab.windowId));
      frames.push({ x: actual.x, y: actual.y, bitmap });
    }

    const width = Math.round(plan.width * scale);
    const height = Math.round(plan.height * scale);
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    const c = m.clip;
    for (const f of frames) {
      ctx.drawImage(
        f.bitmap,
        Math.round(c.left * scale),
        Math.round(c.top * scale),
        Math.round(c.width * scale),
        Math.round(c.height * scale),
        Math.round(f.x * scale),
        Math.round(f.y * scale),
        Math.round(c.width * scale),
        Math.round(c.height * scale),
      );
      f.bitmap.close();
    }
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    return await openEditor(tab, blob, { title: m.title, scale, truncated: plan.truncated, kind: 'full' });
  } finally {
    for (const f of frames) f.bitmap.close?.();
    await exec(tab.id, pageRestore).catch(() => {});
    await setProgress(tab.id, '');
  }
}

/** Show the selection overlay in the page. The page reports back with "opensnap:area". */
export async function startArea(tab) {
  checkTab(tab);
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content/select.js'] });
}

/** Capture the visible tab and crop it to the rectangle the user drew. */
export async function captureArea(tab, rect, viewWidth) {
  const bitmap = await toBitmap(await captureTab(tab.windowId));
  const scale = bitmap.width / viewWidth;
  const r = clampRect(scaleRect(rect, scale), { x: 0, y: 0, w: bitmap.width, h: bitmap.height });
  if (r.w < 2 || r.h < 2) throw new CaptureError('The selected area is too small.');
  const canvas = new OffscreenCanvas(r.w, r.h);
  canvas.getContext('2d').drawImage(bitmap, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  bitmap.close();
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return openEditor(tab, blob, { title: tab.title, scale, kind: 'area' });
}

const MODES = { visible: captureVisible, full: captureFull, area: startArea };

/** Run a capture, making sure only one runs at a time. Returns {ok, error?}. */
export async function runCapture(mode, tab) {
  if (busy) return { ok: false, error: 'A capture is already running.' };
  busy = true;
  try {
    await MODES[mode](tab);
    return { ok: true };
  } catch (err) {
    const msg = err instanceof CaptureError ? err.message : friendlyError(err);
    console.warn('OpenSnap capture failed:', err);
    await flagError(tab?.id, msg);
    return { ok: false, error: msg };
  } finally {
    busy = false;
  }
}

function friendlyError(err) {
  const text = String(err?.message || err);
  if (/activeTab|permission|Cannot access/i.test(text)) {
    return 'OpenSnap needs you to click its toolbar button or use its shortcut on this page first.';
  }
  return `Capture failed: ${text}`;
}

async function flagError(tabId, message) {
  if (tabId == null) return;
  try {
    await chrome.action.setBadgeBackgroundColor({ color: '#C2362B', tabId });
    await chrome.action.setBadgeText({ text: '!', tabId });
    await chrome.action.setTitle({ title: `OpenSnap: ${message}`, tabId });
    setTimeout(() => {
      chrome.action.setBadgeText({ text: '', tabId }).catch(() => {});
      chrome.action.setTitle({ title: 'OpenSnap', tabId }).catch(() => {});
    }, 8000);
  } catch {
    /* ignore */
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'opensnap:capture' && MODES[msg.mode]) {
    chrome.tabs.get(msg.tabId).then((tab) => runCapture(msg.mode, tab)).then(sendResponse);
    return true;
  }
  if (msg?.type === 'opensnap:area' && sender.tab) {
    if (busy) return false;
    busy = true;
    captureArea(sender.tab, msg.rect, msg.viewWidth)
      .then(() => sendResponse({ ok: true }))
      .catch(async (err) => {
        const m = err instanceof CaptureError ? err.message : friendlyError(err);
        await flagError(sender.tab.id, m);
        sendResponse({ ok: false, error: m });
      })
      .finally(() => {
        busy = false;
      });
    return true;
  }
  return false;
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  const mode = { 'capture-visible': 'visible', 'capture-full': 'full', 'capture-area': 'area' }[command];
  if (!mode) return;
  const target = tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  await runCapture(mode, target);
});

// Exposed for the automated browser tests.
globalThis.opensnap = { captureVisible, captureFull, startArea, captureArea, runCapture };
