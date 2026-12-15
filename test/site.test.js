import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markdownToHtml } from '../scripts/site.mjs';

test('converts headings, paragraphs and lists', () => {
  const html = markdownToHtml('# Title\n\nOne line\nand more.\n\n- **Bold** item\n- `code` item\n');
  assert.equal(html, '<h1>Title</h1>\n<p>One line and more.</p>\n<ul>\n  <li><strong>Bold</strong> item</li>\n  <li><code>code</code> item</li>\n</ul>');
});

test('escapes HTML and keeps code literal', () => {
  const html = markdownToHtml('A <script> and `**not bold**`');
  assert.equal(html, '<p>A &lt;script&gt; and <code>**not bold**</code></p>');
});

test('points relative links at the repository and keeps absolute ones', () => {
  const html = markdownToHtml('[policy](PRIVACY.md) and [issue](https://example.com/x)', { repo: 'https://github.com/o/r' });
  assert.equal(html, '<p><a href="https://github.com/o/r/blob/main/PRIVACY.md">policy</a> and <a href="https://example.com/x">issue</a></p>');
});

test('italic underscores but not inside words', () => {
  assert.equal(markdownToHtml('_Last updated: today_'), '<p><em>Last updated: today</em></p>');
  assert.equal(markdownToHtml('chrome.storage_local stays'), '<p>chrome.storage_local stays</p>');
});
