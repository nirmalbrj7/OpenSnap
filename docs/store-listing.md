# Store listing notes

Notes for submitting OpenSnap to the Chrome Web Store and Microsoft Edge Add-ons. Upload `dist/opensnap-<version>.zip` from `npm run build` (or the zip attached to a GitHub release).

## Listing

- **Name:** OpenSnap: Screenshot & Annotate
- **Category:** Productivity (Chrome) / Productivity (Edge)
- **Short description:** the `description` in `src/manifest.json`
- **Icon:** `src/icons/icon-128.png`
- **Screenshots:** 1280×800 captures of the editor and popup (see `docs/screenshots/`)

### Detailed description

OpenSnap takes full-page, selected-area and visible screenshots and lets you annotate them, all for free and all on your device.

Capture
• Full page: scrolls and stitches the whole page, hiding sticky headers after the first screen
• Select area: drag a rectangle
• Visible part: what's on screen now

Annotate
• Arrows, lines, rectangles, ellipses and freehand pen
• Text, highlighter and numbered steps
• Blur that pixelates sensitive details in the saved file
• Crop, undo and redo, zoom

Export
• PNG, JPEG, WebP or PDF, or copy to the clipboard

No account, no watermark, no subscription and no upload. OpenSnap is open source under the MIT license.

## Single purpose

Take screenshots of the current tab and annotate them.

## Permission justifications

- **activeTab:** captures the current tab only after the user clicks the toolbar button or presses an OpenSnap shortcut.
- **scripting:** scrolls the current page for full-page captures and shows the area-selection overlay, only after the user starts a capture.
- **downloads:** saves the annotated image the user exports.
- **storage:** stores the user's settings (file format, quality, full-page timing) on the device.
- **Remote code:** none. All code ships in the package.

## Data use disclosures

OpenSnap does not collect or transmit any user data. Tick "I do not collect" for every category. Privacy policy URL: `https://nirmalbrj7.github.io/OpenSnap/privacy.html` (built from `PRIVACY.md`).
