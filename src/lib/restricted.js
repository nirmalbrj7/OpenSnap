const BLOCKED_PREFIXES = [
  'chrome://',
  'chrome-extension://',
  'chrome-untrusted://',
  'edge://',
  'extension://',
  'about:',
  'devtools://',
  'view-source:',
  'https://chrome.google.com/webstore',
  'https://chromewebstore.google.com',
  'https://microsoftedge.microsoft.com/addons',
];

/** Browsers do not let extensions capture or script these pages. */
export function isRestrictedUrl(url) {
  if (!url) return true;
  return BLOCKED_PREFIXES.some((p) => url.startsWith(p));
}
