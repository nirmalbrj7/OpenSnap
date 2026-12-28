# Changelog

All notable changes to OpenSnap are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-28

First release.

### Design

- Nirmal Design System Ichimatsu across popup, editor, settings and project site. Day, Night, Evening and Bright sun extension appearance; local-only styles with no network requests. Annotation and export colors remain independent.

### Added

- Capture the visible part of a page, a selected area, or the full page.
- Full-page capture stitches scrolled screens into one image, hides sticky headers and floating buttons after the first screen, handles pages that scroll an inner panel, and puts the page back where it was.
- Annotation editor with arrow, line, rectangle, ellipse, pen, highlighter, text, numbered steps, blur (pixelate) and crop.
- Select, move, resize, recolor, nudge and delete annotations; unlimited undo and redo; zoom and fit.
- Annotations are saved as you work and are still there after a reload, including a change made just before closing or reloading the editor.
- Export to PNG, JPEG, WebP and PDF, and copy to the clipboard.
- Open, drop or paste any image to annotate it.
- Keyboard shortcuts for every capture mode and every tool.
- Settings for default format, image quality, asking where to save, and full-page timing.
- Works in Chrome and Microsoft Edge (Manifest V3), with only the `activeTab`, `scripting`, `downloads` and `storage` permissions.
- Project website with install steps and the privacy policy, published with GitHub Pages.

[Unreleased]: https://github.com/nirmalbrj7/opensnap/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/nirmalbrj7/opensnap/releases/tag/v1.0.0
