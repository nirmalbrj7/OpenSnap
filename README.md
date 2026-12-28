<p align="center">
  <img src="docs/icon-512.png" alt="" width="96" height="96">
</p>

<h1 align="center">OpenSnap</h1>

<p align="center">
  Free, open-source screenshots and annotation for Chrome and Edge.<br>
  Full page, selected area or visible part. Arrows, shapes, text, highlight, blur and crop.<br>
  No account, no watermark, no subscription, no upload.
</p>

<p align="center">
  <a href="https://nirmalbrj7.github.io/OpenSnap/"><strong>Website</strong></a> ·
  <a href="https://nirmalbrj7.github.io/OpenSnap/privacy.html">Privacy policy</a> ·
  <a href="https://github.com/nirmalbrj7/opensnap/releases/latest">Download</a>
</p>

<p align="center">
  <a href="https://github.com/nirmalbrj7/opensnap/actions/workflows/ci.yml"><img src="https://github.com/nirmalbrj7/opensnap/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="https://github.com/nirmalbrj7/opensnap/releases/latest"><img src="https://img.shields.io/github/v/release/nirmalbrj7/opensnap" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2f5d50" alt="MIT license"></a>
</p>

![The OpenSnap editor with a blurred email and card number, a boxed button with an arrow and a note, and a highlighted trip with a numbered step](docs/screenshots/editor.png)

## Why OpenSnap

Most screenshot extensions capture for free and charge for editing and export. OpenSnap gives you every tool and every export format for free, and it works entirely in your browser. Screenshots are never sent to a server, because there isn't one.

## Appearance

OpenSnap uses the locally bundled [Nirmal Design System Ichimatsu](https://design-system.nirmalad.com.np/) theme. Choose Day, Night, Evening or Bright sun in Settings. This never changes the colors of your image or annotations. See [theme attribution](src/design/README.md).

## Features

**Capture**
- **Full page**: scrolls the page and stitches it into one image. Sticky headers and floating buttons are hidden after the first screen so they don't repeat. Pages that scroll an inner panel (many web apps) are handled too.
- **Select area**: drag a rectangle on the page. Esc cancels.
- **Visible part**: exactly what's on screen.
- Sharp on high-density displays: images keep every device pixel.

**Annotate**
- Arrow, line, rectangle, ellipse (outlined or filled) and freehand pen
- Text with an automatic outline so it reads on any background
- Highlighter that tints like a real marker
- Numbered steps for how-to guides
- Blur that pixelates the area in the saved file. Use an opaque cover for sensitive data rather than relying on blur.
- Crop, with rule-of-thirds guides
- Select, move, resize, recolor, nudge with arrow keys and delete any annotation
- Unlimited undo and redo, zoom, and annotations that survive a page reload

**Export**
- Download as PNG, JPEG, WebP or PDF
- Copy to the clipboard
- Open or paste any image to annotate it, not only screenshots

![The OpenSnap popup with buttons for visible part, full page and select area](docs/screenshots/popup.png)

## Install

### From a release (recommended until the store listings are live)

1. Download `opensnap-<version>.zip` from the [latest release](https://github.com/nirmalbrj7/opensnap/releases/latest) and unzip it.
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the unzipped folder.
5. Pin OpenSnap to the toolbar.

### From source

```bash
git clone https://github.com/nirmalbrj7/opensnap.git
cd opensnap
npm install
npm run build
```

Then load `dist/opensnap` as an unpacked extension, as above.

## Use

Click the OpenSnap button, or use a shortcut:

| Action | Windows and Linux | macOS |
| --- | --- | --- |
| Capture visible part | Alt+Shift+V | Option+Shift+V |
| Capture full page | Alt+Shift+F | Option+Shift+F |
| Select an area | Alt+Shift+S | Option+Shift+S |

You can change these at `chrome://extensions/shortcuts` or `edge://extensions/shortcuts`.

### Editor shortcuts

| Key | Tool or action |
| --- | --- |
| V | Select and move |
| A | Arrow |
| L | Line |
| R | Rectangle |
| O | Ellipse |
| P | Pen |
| H | Highlighter |
| T | Text (Enter to finish, Shift+Enter for a new line) |
| N | Numbered step |
| B | Blur |
| C | Crop (Enter to apply, Esc to cancel) |
| 1 to 4 | Stroke and text size |
| F | Filled shapes on or off |
| Shift while drawing | Straight 45° lines, squares and circles |
| Arrow keys | Nudge the selected annotation (Shift for 10px) |
| Delete | Remove the selected annotation |
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| Ctrl+S | Download |
| Ctrl+C | Copy image |
| + and -, Ctrl+0 | Zoom in and out, fit to window |

On macOS use Cmd instead of Ctrl.

### Things browsers don't allow

- Browser pages such as `chrome://` and `edge://`, and the extension stores, can't be captured by any extension.
- Local files (`file://`) work after you turn on **Allow access to file URLs** for OpenSnap on the extensions page.
- A page taller than a browser image can hold (about 32,000 pixels) is captured down to that limit, and the editor tells you.
- Pages that load content as you scroll may need a longer wait between screens. Raise it in Settings.

## Privacy

OpenSnap has no server, no analytics and no account. Screenshots stay in your browser's local storage for up to a day so the editor can reopen them, and then they are deleted. Read the full [privacy policy](PRIVACY.md), also published on the [website](https://nirmalbrj7.github.io/OpenSnap/privacy.html).

### Permissions

| Permission | Why OpenSnap needs it |
| --- | --- |
| `activeTab` | Capture the tab you're on, only after you click the button or press a shortcut. OpenSnap has no access to any site otherwise. |
| `scripting` | Scroll the page for full-page captures and show the area selector. |
| `downloads` | Save the image you export. |
| `storage` | Remember your settings on this device. |

There are no host permissions, so OpenSnap can't read pages in the background.

## Develop

Requirements: Node.js 22.13+ (22.x) or 24+.

```bash
npm install          # also downloads Chrome for Testing for the browser tests
npm run lint         # ESLint
npm test             # unit tests (node:test)
npm run build        # dist/opensnap and dist/opensnap-<version>.zip
npm run test:e2e     # loads the build in Chrome and checks every capture mode and export
npm run site         # builds the website into dist/site
```

The extension is plain JavaScript modules with no runtime dependencies and no bundler, so the code you read is the code that runs.

```
src/
  manifest.json
  background.js        capture pipeline (service worker)
  content/select.js    area selection overlay
  editor/              annotation editor
  popup/               toolbar popup
  options/             settings page
  lib/                 shared, unit-tested modules
site/                  website pages, published to GitHub Pages
test/                  unit tests and test pages
scripts/               build, zip, manifest check, website and browser tests
```

See [CONTRIBUTING.md](CONTRIBUTING.md) to get started, and [docs/store-listing.md](docs/store-listing.md) for store submission notes.

## Contributing

Bug reports, ideas and pull requests are welcome. Please read the [contributing guide](CONTRIBUTING.md) and follow the [code of conduct](CODE_OF_CONDUCT.md). Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 Nirmal Adhikari and OpenSnap contributors.
