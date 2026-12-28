import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Ichimatsu styles are shipped locally without external CSS or font imports', () => {
  const css = read('src/design/ichimatsu.css');
  assert.match(css, /Nirmal Ichimatsu/);
  assert.doesNotMatch(css, /@import\s|url\(\s*["']?https?:/i);
  for (const mode of ['day', 'night', 'evening', 'bright']) {
    assert.ok(css.includes('[data-theme="' + mode + '"]'));
  }
  for (const page of ['popup', 'editor', 'options']) {
    assert.match(read('src/' + page + '/' + page + '.html'), /href="\.\.\/design\/ichimatsu\.css"/);
  }
  for (const page of ['index', 'privacy']) assert.match(read('site/' + page + '.html'), /href="ichimatsu\.css"/);
  assert.match(read('src/design/NDS-LICENSE'), /Apache License/);
  assert.match(read('src/design/NDS-NOTICE'), /Nirmal Design System/);
});
