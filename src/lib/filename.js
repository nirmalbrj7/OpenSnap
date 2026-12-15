const pad = (n) => String(n).padStart(2, '0');

/** Local date and time as 2026-12-14_20-30-05. */
export function timestamp(date = new Date()) {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`
  );
}

/** Host name of a page, or "" when it has none. */
export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Make a string safe for a file name on Windows, macOS and Linux. */
export function sanitize(part) {
  return String(part)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 60);
}

/**
 * Build a download file name such as "opensnap_example.com_2026-12-14_20-30-05.png".
 */
export function buildFilename({ url = '', date = new Date(), ext = 'png' } = {}) {
  const host = sanitize(hostOf(url));
  const parts = ['opensnap', host, timestamp(date)].filter(Boolean);
  return `${parts.join('_')}.${ext.replace(/^\./, '')}`;
}
