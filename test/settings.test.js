import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSettings, DEFAULTS, FORMATS } from '../src/lib/settings.js';
import { isRestrictedUrl } from '../src/lib/restricted.js';

test('cleanSettings falls back to defaults for missing or bad values', () => {
  assert.deepEqual(cleanSettings(), DEFAULTS);
  assert.deepEqual(cleanSettings({ format: 'gif', quality: 3, saveAs: 'yes', frameDelay: -5 }), DEFAULTS);
});

test('cleanSettings keeps valid values', () => {
  const s = cleanSettings({ format: 'pdf', quality: 0.8, saveAs: true, hideFixed: false, frameDelay: 300.4 });
  assert.deepEqual(s, { format: 'pdf', quality: 0.8, saveAs: true, hideFixed: false, frameDelay: 300 });
});

test('every format has a MIME type and extension', () => {
  for (const f of Object.values(FORMATS)) assert.ok(f.mime && f.ext && f.label);
});

test('browser pages that cannot be captured are recognised', () => {
  for (const url of ['chrome://settings', 'edge://extensions', 'https://chromewebstore.google.com/detail/x', 'about:blank', '']) {
    assert.ok(isRestrictedUrl(url), url);
  }
  for (const url of ['https://example.com', 'http://localhost:3000', 'file:///tmp/a.html']) {
    assert.ok(!isRestrictedUrl(url), url);
  }
});
