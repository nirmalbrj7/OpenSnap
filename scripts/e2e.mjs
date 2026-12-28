/**
 * End-to-end check in a real Chrome (Chrome for Testing, through Puppeteer).
 *
 * It loads the built extension, captures local test pages in all three modes,
 * draws annotations in the editor, exports every format and fails on any
 * console error. Run `npm run build` first.
 *
 * Automation can't click the toolbar button, so the test copy of the extension
 * gets host access to the local test server instead of relying on activeTab.
 * The shipped manifest is not changed.
 *
 *   node scripts/e2e.mjs                 run the checks
 *   node scripts/e2e.mjs --screenshots   also save README screenshots to docs/
 */
import { createServer } from 'node:http';
import { readFile, cp, writeFile, mkdir, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixtures = join(root, 'test', 'fixtures');
const extDir = join(root, 'artifacts', 'e2e-extension');
const shots = process.argv.includes('--screenshots');
const DPR = 2;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
let passed = 0;

async function step(name, fn) {
  process.stdout.write(`• ${name} … `);
  await fn();
  passed++;
  console.log('ok');
}

// --- Local server for the fixtures ---
const server = createServer(async (req, res) => {
  try {
    const name = new URL(req.url, 'http://x').pathname.replace(/^\//, '') || 'long-page.html';
    if (name === 'favicon.ico') return res.writeHead(204).end();
    if (!/^[\w-]+\.html$/.test(name)) throw new Error('not found');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(await readFile(join(fixtures, name)));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

// --- Test copy of the extension ---
await rm(extDir, { recursive: true, force: true });
await cp(join(root, 'dist', 'opensnap'), extDir, { recursive: true });
const manifest = JSON.parse(await readFile(join(extDir, 'manifest.json'), 'utf8'));
manifest.host_permissions = ['<all_urls>'];
await writeFile(join(extDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

const browser = await puppeteer.launch({
  headless: process.env.HEADFUL ? false : true,
  pipe: true,
  enableExtensions: [extDir],
  defaultViewport: null,
  args: [`--window-size=1280,860`, `--force-device-scale-factor=${DPR}`, '--no-first-run', '--no-sandbox'],
});

function watch(page, label) {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${label}: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
}

try {
  const swTarget = await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().endsWith('background.js'));
  const worker = await swTarget.worker();
  const extId = new URL(swTarget.url()).host;

  async function openFixture(name) {
    const page = await browser.newPage();
    watch(page, name);
    await page.goto(`${origin}/${name}`, { waitUntil: 'load' });
    await page.bringToFront();
    return page;
  }

  async function run(mode, urlPart) {
    return worker.evaluate(
      async (m, u) => {
        const [tab] = await chrome.tabs.query({ url: `${u}*` });
        return globalThis.opensnap.runCapture(m, tab);
      },
      mode,
      urlPart,
    );
  }

  async function waitEditor() {
    const t = await browser.waitForTarget((x) => x.url().includes('/editor/editor.html?id='), { timeout: 30000 });
    const page = await t.page();
    watch(page, 'editor');
    await page.waitForFunction(() => window.__opensnapEditor?.state.doc, { timeout: 15000 });
    return page;
  }

  /** RGB of image pixels in the editor's loaded capture. */
  async function pixels(editor, points) {
    return editor.evaluate((pts) => {
      const { image } = window.__opensnapEditor.state;
      const c = new OffscreenCanvas(image.width, image.height);
      const ctx = c.getContext('2d');
      ctx.drawImage(image, 0, 0);
      return pts.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)]);
    }, points);
  }

  // The overlay lives in the extension's isolated world, so look for its host element.
  const overlayCount = (p) =>
    p.evaluate(() => [...document.documentElement.children].filter((el) => el.style.zIndex === '2147483647').length);

  const near = (a, b, tol = 40) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

  await step('service worker starts and exposes the capture API', async () => {
    assert.equal(await worker.evaluate(() => typeof globalThis.opensnap?.runCapture), 'function');
  });

  await step('refuses browser pages it is not allowed to capture', async () => {
    const res = await worker.evaluate(() => globalThis.opensnap.runCapture('visible', { id: 1, url: 'chrome://settings/' }));
    assert.equal(res.ok, false);
    assert.match(res.error, /doesn't let extensions capture/);
  });

  // Visible
  let page = await openFixture('long-page.html');
  const view = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio }));
  await step('captures the visible part of the page', async () => {
    const res = await run('visible', `${origin}/long-page`);
    assert.deepEqual(res, { ok: true });
    const editor = await waitEditor();
    const doc = await editor.evaluate(() => window.__opensnapEditor.state.doc);
    assert.equal(doc.width, view.w * view.dpr);
    assert.equal(doc.height, view.h * view.dpr);
    assert.equal(doc.scale, view.dpr);
    await editor.close();
  });

  // Full page
  await step('stitches a full page and shows the sticky header once', async () => {
    await page.evaluate(() => scrollTo(0, 700));
    const res = await run('full', `${origin}/long-page`);
    assert.deepEqual(res, { ok: true });
    const editor = await waitEditor();
    const doc = await editor.evaluate(() => window.__opensnapEditor.state.doc);
    const cssH = 60 + 6 * 500;
    assert.equal(doc.width, view.w * DPR);
    assert.equal(doc.height, cssH * DPR);
    const bands = [[200, 0, 0], [0, 160, 0], [0, 0, 200], [200, 200, 0], [120, 0, 120], [0, 120, 120]];
    const pts = bands.map((_, i) => [40 * DPR, (60 + i * 500 + 250) * DPR]);
    const got = await pixels(editor, pts);
    got.forEach((rgb, i) => assert.ok(near(rgb, bands[i]), `band ${i + 1}: got ${rgb}`));
    // Sample the header at its right edge, clear of its text, whose width depends on the system font.
    const [head] = await pixels(editor, [[(view.w - 8) * DPR, 30 * DPR]]);
    assert.ok(near(head, [255, 0, 255]), `header at top: ${head}`);
    // Lower down, where a repeated sticky header would land, the band colour must show instead.
    const repeat = await pixels(editor, [[(view.w - 8) * DPR, (60 + view.h + 20) * DPR]]);
    assert.ok(!near(repeat[0], [255, 0, 255]), 'sticky header repeated');
    const scroll = await page.evaluate(() => scrollY);
    assert.equal(scroll, 700, 'scroll position restored');
    await editor.close();
  });

  // Area
  await step('captures a dragged area', async () => {
    await page.bringToFront();
    await page.evaluate(() => scrollTo(0, 0));
    const res = await run('area', `${origin}/long-page`);
    assert.deepEqual(res, { ok: true });
    await sleep(200);
    await page.mouse.move(100, 120);
    await page.mouse.down();
    await page.mouse.move(200, 200, { steps: 5 });
    await page.mouse.move(340, 270, { steps: 5 });
    await page.mouse.up();
    const editor = await waitEditor();
    const doc = await editor.evaluate(() => window.__opensnapEditor.state.doc);
    assert.equal(doc.width, 240 * DPR);
    assert.equal(doc.height, 150 * DPR);
    const [px] = await pixels(editor, [[20, 20]]);
    assert.ok(near(px, [200, 0, 0]), `area colour ${px}`);
    assert.equal(await overlayCount(page), 0, 'overlay removed');
    await editor.close();
  });

  await step('Esc cancels area selection without capturing', async () => {
    await page.bringToFront();
    await run('area', `${origin}/long-page`);
    await sleep(150);
    assert.equal(await overlayCount(page), 1, 'overlay shown');
    await page.keyboard.press('Escape');
    await sleep(150);
    assert.equal(await overlayCount(page), 0);
  });
  await page.close();

  // Editor on a realistic page
  page = await openFixture('demo.html');
  // Positions of things to annotate, as fractions of the window.
  const spots = await page.evaluate(() => {
    const W = innerWidth;
    const H = innerHeight;
    const f = (el, pad = 0) => {
      const r = el.getBoundingClientRect();
      return { l: (r.left - pad) / W, t: (r.top - pad) / H, r: (r.right + pad) / W, b: (r.bottom + pad) / H, cy: (r.top + r.height / 2) / H };
    };
    const fields = document.querySelectorAll('.field');
    const trip = document.querySelector('.trip');
    const t = trip.getBoundingClientRect();
    return {
      email: f(fields[1], -3),
      card: f(fields[2], -3),
      button: f(document.querySelector('button'), 6),
      trip: { l: (t.left - 4) / W, t: (t.top + 10) / H, r: (t.left + 168) / W, b: (t.top + 37) / H },
      step: { x: (t.left + 182) / W, y: (t.top + 24) / H },
      px: { x: 1 / W, y: 1 / H },
    };
  });
  await run('visible', `${origin}/demo`);
  const editor = await waitEditor();

  async function canvasPoint(xFrac, yFrac) {
    return editor.evaluate(
      (fx, fy) => {
        const r = document.getElementById('overlay').getBoundingClientRect();
        return { x: r.left + r.width * fx, y: r.top + r.height * fy };
      },
      xFrac,
      yFrac,
    );
  }

  async function drag(tool, from, to) {
    await editor.keyboard.press(tool);
    const a = await canvasPoint(...from);
    const b = await canvasPoint(...to);
    await editor.mouse.move(a.x, a.y);
    await editor.mouse.down();
    await editor.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
    await editor.mouse.move(b.x, b.y, { steps: 4 });
    await editor.mouse.up();
  }

  const shapes = () => editor.evaluate(() => window.__opensnapEditor.state.doc.shapes.map((s) => s.type));

  await step('draws arrows, shapes, highlight, blur, steps and text', async () => {
    const { email, card, button, trip, step: st, px } = spots;
    await drag('b', [email.l, email.t], [email.r, email.b]);
    await drag('b', [card.l, card.t], [card.r, card.b]);
    await drag('r', [button.l, button.t], [button.r, button.b]);
    await drag('a', [button.r + 150 * px.x, button.cy + 40 * px.y], [button.r + 10 * px.x, button.cy]);
    await drag('h', [trip.l, trip.t], [trip.r, trip.b]);
    await editor.keyboard.press('n');
    const s = await canvasPoint(st.x, st.y);
    await editor.mouse.click(s.x, s.y);
    await editor.keyboard.press('t');
    const t = await canvasPoint(button.r + 158 * px.x, button.cy + 28 * px.y);
    await editor.mouse.click(t.x, t.y);
    await sleep(100);
    await editor.keyboard.type('Saves for every future trip');
    await editor.keyboard.press('Enter');
    await sleep(100);
    assert.deepEqual(await shapes(), ['blur', 'blur', 'rect', 'arrow', 'highlight', 'step', 'text']);
  });

  await step('blur really replaces the pixels', async () => {
    const changed = await editor.evaluate(() => {
      const { state } = window.__opensnapEditor;
      const blur = state.doc.shapes.find((s) => s.type === 'blur');
      const base = document.getElementById('base');
      const ctx = base.getContext('2d');
      const x = Math.round(blur.x1 + 20);
      const y = Math.round((blur.y1 + blur.y2) / 2);
      const row = ctx.getImageData(x, y, 24, 1).data;
      // Inside one pixel block every pixel has the same colour.
      const first = row.slice(0, 4).join();
      const sameBlock = [...Array(4).keys()].every((i) => row.slice(i * 4, i * 4 + 4).join() === first);
      return sameBlock;
    });
    assert.ok(changed);
  });

  await step('Ichimatsu appearance does not alter image exports', async () => {
    const before = await editor.evaluate(async () => {
      const blob = await window.__opensnapEditor.exportBlob('png');
      return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))];
    });
    for (const mode of ['night', 'evening', 'bright', 'day']) {
      await worker.evaluate((value) => chrome.storage.local.set({ opensnapAppearance: value }), mode);
      await editor.waitForFunction((value) => document.documentElement.dataset.theme === value, {}, mode);
      const after = await editor.evaluate(async () => {
        const blob = await window.__opensnapEditor.exportBlob('png');
        return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))];
      });
      assert.deepEqual(after, before);
    }
    await editor.focus('.tool[aria-checked="true"]');
    await editor.keyboard.press('ArrowDown');
    const selected = await editor.$eval('.tool[aria-checked="true"]', (el) => el === document.activeElement && el.tabIndex === 0);
    assert.ok(selected, 'radio group arrow keys move the selected tool and focus');
    await editor.keyboard.press('Escape');
    await editor.click('#zoom-fit');
  });

  await step('undo and redo', async () => {
    await editor.keyboard.down('Control');
    await editor.keyboard.press('z');
    await editor.keyboard.up('Control');
    assert.equal((await shapes()).length, 6);
    await editor.keyboard.down('Control');
    await editor.keyboard.down('Shift');
    await editor.keyboard.press('z');
    await editor.keyboard.up('Shift');
    await editor.keyboard.up('Control');
    assert.equal((await shapes()).length, 7);
  });

  await step('select, move and delete a shape', async () => {
    await editor.keyboard.press('v');
    const p = await canvasPoint(spots.step.x, spots.step.y);
    await editor.mouse.click(p.x, p.y);
    const sel = await editor.evaluate(() => window.__opensnapEditor.state.selectedId);
    assert.ok(sel);
    await editor.keyboard.press('ArrowRight');
    await editor.keyboard.press('Delete');
    assert.equal((await shapes()).length, 6);
    await editor.keyboard.down('Control');
    await editor.keyboard.press('z');
    await editor.keyboard.up('Control');
    assert.equal((await shapes()).length, 7);
    await editor.keyboard.press('Escape');
  });

  if (shots) {
    await mkdir(join(root, 'docs', 'screenshots'), { recursive: true });
    await editor.keyboard.press('a');
    await sleep(200);
    await editor.screenshot({ path: join(root, 'docs', 'screenshots', 'editor.png') });
  }

  await step('crops the image', async () => {
    const before = await editor.evaluate(() => window.__opensnapEditor.state.doc.width);
    await drag('c', [0.1, 0.05], [0.95, 0.8]);
    await editor.click('#crop-apply');
    const crop = await editor.evaluate(() => window.__opensnapEditor.state.doc.crop);
    assert.ok(crop && crop.w < before && crop.w > before * 0.8);
  });

  await step('exports PNG, JPEG, WebP and PDF', async () => {
    const out = await editor.evaluate(async () => {
      const res = {};
      for (const f of ['png', 'jpeg', 'webp', 'pdf']) {
        const b = await window.__opensnapEditor.exportBlob(f);
        const head = new Uint8Array(await b.slice(0, 8).arrayBuffer());
        res[f] = { type: b.type, size: b.size, head: [...head] };
      }
      return res;
    });
    assert.equal(out.png.type, 'image/png');
    assert.deepEqual(out.png.head.slice(0, 4), [0x89, 0x50, 0x4e, 0x47]);
    assert.equal(out.jpeg.type, 'image/jpeg');
    assert.deepEqual(out.jpeg.head.slice(0, 2), [0xff, 0xd8]);
    assert.equal(out.webp.type, 'image/webp');
    assert.equal(out.pdf.type, 'application/pdf');
    assert.equal(String.fromCharCode(...out.pdf.head.slice(0, 5)), '%PDF-');
    for (const f of Object.values(out)) assert.ok(f.size > 1000);
  });

  await step('downloads a file through the downloads API', async () => {
    await editor.select('#format', 'png');
    await editor.click('#download');
    await editor.waitForFunction(() => /Saved opensnap_127\.0\.0\.1_.*\.png/.test(document.getElementById('notice').textContent), { timeout: 10000 });
  });

  await step('annotations survive a reload', async () => {
    const before = await editor.evaluate(() => window.__opensnapEditor.state.doc.shapes.length);
    await editor.reload({ waitUntil: 'load' });
    try {
      await editor.waitForFunction((n) => window.__opensnapEditor?.state.doc?.shapes.length === n, { timeout: 10000 }, before);
    } catch (err) {
      const after = await editor.evaluate(() => window.__opensnapEditor?.state.doc?.shapes.length ?? null);
      throw new Error(`expected ${before} annotations after reload, got ${after}`, { cause: err });
    }
    assert.equal(before, 7);
  });
  await editor.close();
  await page.close();

  await step('popup, options and empty editor load without errors', async () => {
    const popup = await browser.newPage();
    watch(popup, 'popup');
    await popup.setViewport({ width: 280, height: 330, deviceScaleFactor: 2 });
    await popup.goto(`chrome-extension://${extId}/popup/popup.html`);
    await popup.waitForSelector('#btn-full');
    if (shots) await popup.screenshot({ path: join(root, 'docs', 'screenshots', 'popup.png'), clip: { x: 0, y: 0, width: 280, height: await popup.evaluate(() => document.body.scrollHeight) } });
    await popup.close();

    const options = await browser.newPage();
    watch(options, 'options');
    await options.goto(`chrome-extension://${extId}/options/options.html`);
    await options.waitForFunction(() => document.querySelectorAll('#shortcuts li').length === 3);
    for (const mode of ['night', 'evening', 'bright', 'day']) {
      await options.select('#appearance', mode);
      await options.waitForFunction((value) => document.documentElement.dataset.theme === value, {}, mode);
      await options.waitForFunction(async (value) => (await chrome.storage.local.get('opensnapAppearance')).opensnapAppearance === value, {}, mode);
    }
    await options.select('select[name="format"]', 'jpeg');
    await options.waitForFunction(() => document.getElementById('saved').textContent === 'Saved.');
    const stored = await worker.evaluate(() => chrome.storage.local.get('format'));
    assert.equal(stored.format, 'jpeg');
    await options.close();

    const empty = await browser.newPage();
    watch(empty, 'empty editor');
    await empty.goto(`chrome-extension://${extId}/editor/editor.html`);
    await empty.waitForSelector('#empty:not([hidden])');
    assert.equal(await empty.$eval('#format', (el) => el.value), 'jpeg', 'editor uses the saved default format');
    await empty.close();
  });

  const realErrors = errors.filter((e) => !/favicon/.test(e));
  if (realErrors.length) {
    console.error('\nConsole errors:\n' + realErrors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`\nAll ${passed} browser checks passed.`);
  }
} catch (err) {
  console.log('FAILED');
  console.error(err);
  if (errors.length) console.error('Console errors:\n' + errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
