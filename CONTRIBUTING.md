# Contributing to OpenSnap

Thanks for helping make OpenSnap better. This guide covers how to report problems, suggest ideas and send changes.

By taking part you agree to follow the [code of conduct](CODE_OF_CONDUCT.md).

## Report a bug

Open a [bug report](https://github.com/nirmalbrj7/opensnap/issues/new?template=bug_report.yml). Include:

- your browser and version, and your operating system
- the capture mode you used (visible, full page or area)
- the page, if it's public, or a short description of it
- what you expected and what happened

Please don't attach screenshots that show private information. The blur tool helps.

Security problems go through [SECURITY.md](SECURITY.md), not public issues.

## Suggest a feature

Open a [feature request](https://github.com/nirmalbrj7/opensnap/issues/new?template=feature_request.yml) and describe the problem it solves. OpenSnap stays free, private and small, so ideas that need a server, an account or broad page access are unlikely to be accepted.

## Set up the project

You need Node.js 22.13+ (22.x) or 24+.

```bash
git clone https://github.com/nirmalbrj7/opensnap.git
cd opensnap
npm install
npm run build
```

Load `dist/opensnap` at `chrome://extensions` with Developer mode on (**Load unpacked**). After changing code, run `npm run build` again and click the reload icon on the extension's card.

## Before you open a pull request

Run the same checks as CI:

```bash
npm run ci          # lint, manifest check, unit tests and build
npm run test:e2e    # browser tests in Chrome for Testing
```

Then:

1. Keep each pull request to one change.
2. Add or update tests for logic you change. Pure helpers live in `src/lib/` and are tested in `test/`.
3. Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).
4. Don't add permissions. If a change truly needs one, explain why in the pull request; `npm run check:manifest` will flag it.
5. Don't add runtime dependencies or code that contacts a server.

## Code style

- Plain JavaScript modules, no build step for the extension itself.
- ESLint enforces the basics. Use 2-space indentation (see `.editorconfig`).
- Write interface text in sentence case and plain words. Buttons say what they do ("Apply crop", not "OK").
- Keep the editor usable by keyboard and screen reader: label every control and keep focus visible.

## Commit messages

Write a short summary in the imperative ("Add WebP export"), then a blank line and any detail. Reference issues with `Fixes #123`.

## Releases

Maintainers release by updating the version in `package.json` and `src/manifest.json`, moving the changelog entries under a new version heading, and pushing a `vX.Y.Z` tag. The release workflow builds the zip and attaches it to the GitHub release.
