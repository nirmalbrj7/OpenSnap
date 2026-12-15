/**
 * Wrap a JPEG image in a single-page PDF, with no dependencies.
 * The page is sized at 96 CSS pixels per inch (1 CSS pixel = 0.75pt), so a
 * high-density screenshot keeps all of its pixels and prints at its on-screen size.
 *
 * @param {Uint8Array} jpeg            Bytes of a baseline JPEG.
 * @param {number} width               Image width in pixels.
 * @param {number} height              Image height in pixels.
 * @param {object} [opts]
 * @param {string} [opts.title]        Document title.
 * @param {number} [opts.pageWidth]    Page width in CSS pixels (defaults to width).
 * @param {number} [opts.pageHeight]   Page height in CSS pixels (defaults to height).
 * @returns {Uint8Array}
 */
export const MAX_PAGE_PT = 14400;

export function jpegToPdf(jpeg, width, height, opts = {}) {
  const enc = new TextEncoder();
  let ptW = (opts.pageWidth || width) * 0.75;
  let ptH = (opts.pageHeight || height) * 0.75;
  // PDF readers cap pages at 14,400pt (200in) per side, so shrink very tall pages to fit.
  const fit = Math.min(1, MAX_PAGE_PT / ptW, MAX_PAGE_PT / ptH);
  ptW = round2(ptW * fit);
  ptH = round2(ptH * fit);
  const title = pdfString(opts.title || 'OpenSnap screenshot');
  const content = `q ${ptW} 0 0 ${ptH} 0 0 cm /Im0 Do Q`;

  const chunks = [];
  const offsets = [];
  let length = 0;
  const add = (data) => {
    const bytes = typeof data === 'string' ? enc.encode(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const obj = (n, body) => {
    offsets[n] = length;
    add(`${n} 0 obj\n`);
    for (const part of body) add(part);
    add('\nendobj\n');
  };

  add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  obj(2, ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>']);
  obj(3, [
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] ` +
      '/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>',
  ]);
  obj(4, [
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    jpeg,
    '\nendstream',
  ]);
  obj(5, [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`]);
  obj(6, [`<< /Title ${title} /Producer (OpenSnap) >>`]);

  const xref = length;
  let table = `xref\n0 7\n0000000000 65535 f \n`;
  for (let i = 1; i <= 6; i++) table += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  add(table);
  add(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/** Encode text as a PDF literal string, keeping only printable ASCII. */
export function pdfString(text) {
  const safe = String(text)
    .replace(/[^\x20-\x7e]/g, '?')
    .replace(/([\\()])/g, '\\$1');
  return `(${safe})`;
}
