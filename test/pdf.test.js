import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jpegToPdf, pdfString, MAX_PAGE_PT } from '../src/lib/pdf.js';

const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const latin1 = (bytes) => Buffer.from(bytes).toString('latin1');

test('produces a PDF with the image stream and a valid cross-reference table', () => {
  const pdf = latin1(jpegToPdf(fakeJpeg, 200, 100, { title: 'Hi (there)' }));
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.ok(pdf.trimEnd().endsWith('%%EOF'));
  assert.match(pdf, /\/Filter \/DCTDecode \/Length 10/);
  assert.match(pdf, /\/Width 200 \/Height 100/);
  assert.match(pdf, /\/MediaBox \[0 0 150 75\]/);
  assert.match(pdf, /\/Title \(Hi \\\(there\\\)\)/);

  const startxref = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.ok(pdf.slice(startxref).startsWith('xref'));
  const offsets = [...pdf.slice(startxref).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
  assert.equal(offsets.length, 6);
  offsets.forEach((off, i) => assert.ok(pdf.slice(off).startsWith(`${i + 1} 0 obj`), `object ${i + 1} offset`));
});

test('keeps the JPEG bytes intact', () => {
  const pdf = jpegToPdf(fakeJpeg, 1, 1);
  const s = latin1(pdf);
  const at = s.indexOf('stream\n') + 'stream\n'.length;
  assert.deepEqual([...pdf.slice(at, at + fakeJpeg.length)], [...fakeJpeg]);
});

test('page size follows CSS pixels and shrinks very tall pages', () => {
  const hiDpi = latin1(jpegToPdf(fakeJpeg, 2000, 1000, { pageWidth: 1000, pageHeight: 500 }));
  assert.match(hiDpi, /\/MediaBox \[0 0 750 375\]/);
  const tall = latin1(jpegToPdf(fakeJpeg, 1000, 40000));
  const [, w, h] = tall.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/).map(Number);
  assert.equal(h, MAX_PAGE_PT);
  assert.ok(Math.abs(w / h - 1000 / 40000) < 0.001);
});

test('pdfString escapes and strips unsafe characters', () => {
  assert.equal(pdfString('a\\b(c)'), '(a\\\\b\\(c\\))');
  assert.equal(pdfString('café'), '(caf?)');
});
