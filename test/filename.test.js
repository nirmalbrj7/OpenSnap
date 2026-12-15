import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFilename, sanitize, hostOf, timestamp } from '../src/lib/filename.js';

const date = new Date(2026, 11, 14, 9, 5, 7);

test('timestamp is sortable local time', () => {
  assert.equal(timestamp(date), '2026-12-14_09-05-07');
});

test('file names include the site and time', () => {
  assert.equal(buildFilename({ url: 'https://www.example.com/a?b=1', date, ext: 'png' }), 'opensnap_example.com_2026-12-14_09-05-07.png');
  assert.equal(buildFilename({ url: '', date, ext: '.jpg' }), 'opensnap_2026-12-14_09-05-07.jpg');
});

test('hostOf tolerates bad URLs', () => {
  assert.equal(hostOf('not a url'), '');
  assert.equal(hostOf('file:///C:/x.html'), '');
});

test('sanitize removes characters that break file systems', () => {
  assert.equal(sanitize('a<b>:c/d\\e|f?g*h"'), 'a b c d e f g h');
  assert.equal(sanitize('name. . '), 'name');
  assert.equal(sanitize('x'.repeat(100)).length, 60);
});
