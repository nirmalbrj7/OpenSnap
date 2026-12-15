/** User settings, kept in chrome.storage.local (never synced). */
export const DEFAULTS = Object.freeze({
  format: 'png', // png | jpeg | webp | pdf
  quality: 0.92, // JPEG and WebP quality
  saveAs: false, // ask where to save each file
  hideFixed: true, // hide sticky headers after the first frame of a full-page capture
  frameDelay: 150, // extra wait in ms before each full-page frame
});

export const FORMATS = {
  png: { mime: 'image/png', ext: 'png', label: 'PNG' },
  jpeg: { mime: 'image/jpeg', ext: 'jpg', label: 'JPEG' },
  webp: { mime: 'image/webp', ext: 'webp', label: 'WebP' },
  pdf: { mime: 'application/pdf', ext: 'pdf', label: 'PDF' },
};

/** Merge stored values over the defaults, dropping anything unknown or invalid. */
export function cleanSettings(raw = {}) {
  const s = { ...DEFAULTS };
  if (raw.format in FORMATS) s.format = raw.format;
  const q = Number(raw.quality);
  if (q >= 0.5 && q <= 1) s.quality = q;
  if (typeof raw.saveAs === 'boolean') s.saveAs = raw.saveAs;
  if (typeof raw.hideFixed === 'boolean') s.hideFixed = raw.hideFixed;
  const d = Number(raw.frameDelay);
  if (Number.isFinite(d) && d >= 0 && d <= 2000) s.frameDelay = Math.round(d);
  return s;
}

export async function loadSettings() {
  const raw = await chrome.storage.local.get(Object.keys(DEFAULTS));
  return cleanSettings(raw);
}

export function saveSettings(values) {
  return chrome.storage.local.set(cleanSettings(values));
}
