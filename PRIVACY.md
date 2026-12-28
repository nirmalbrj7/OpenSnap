# OpenSnap privacy policy

_Last updated: December 28, 2026_

OpenSnap is a browser extension for taking and annotating screenshots. It is built so that your screenshots never leave your device.

## What OpenSnap collects

Nothing. OpenSnap has no server, no analytics, no crash reporting, no advertising and no account. It makes no network requests.

## What stays on your device

- **Screenshots** are kept in the browser's local storage (IndexedDB) for up to 24 hours, so the editor can reopen them if you reload the tab. Older captures are deleted automatically the next time you take a screenshot.
- **Annotations** you draw are saved alongside the screenshot for the same period. If you close or reload the editor right after a change, that last change is also kept briefly in the extension's own local storage, so it isn't lost; it is removed when the screenshot is opened again, or after a day.
- **Settings** such as your default file format and interface appearance are stored with `chrome.storage.local`, which is not synced to your browser account.
- **Files you download** are saved where you choose. OpenSnap does not keep a copy.

Removing the extension deletes everything it stored.

## Page access

OpenSnap uses the `activeTab` permission. It can only see the tab you are on, and only after you click its toolbar button or use one of its keyboard shortcuts. It does not run on pages in the background and has no host permissions.

## Changes

Any change to this policy will be published in this file in the project's repository, with the date at the top updated.

## Contact

Questions about privacy can be asked in a [GitHub issue](https://github.com/nirmalbrj7/opensnap/issues).
