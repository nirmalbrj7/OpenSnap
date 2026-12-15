/**
 * Build the extension package.
 *   dist/opensnap/                 unpacked extension (load this in chrome://extensions)
 *   dist/opensnap-<version>.zip    upload-ready package for the Chrome Web Store and Edge Add-ons
 */
import { readdir, readFile, rm, mkdir, writeFile, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createZip } from './zip.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
const dist = join(root, 'dist');
const out = join(dist, 'opensnap');

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) files.push(...(await walk(p)));
    else files.push(p);
  }
  return files;
}

const manifest = JSON.parse(await readFile(join(src, 'manifest.json'), 'utf8'));
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
if (manifest.version !== pkg.version) {
  throw new Error(`Version mismatch: manifest ${manifest.version}, package.json ${pkg.version}`);
}

await rm(dist, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const files = [];
for (const file of await walk(src)) {
  const rel = relative(src, file);
  const target = join(out, rel);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(file, target);
  files.push({ name: rel.split('\\').join('/'), data: await readFile(file) });
}
for (const extra of ['LICENSE']) {
  await copyFile(join(root, extra), join(out, extra));
  files.push({ name: extra, data: await readFile(join(root, extra)) });
}

const zip = createZip(files);
const zipName = `opensnap-${manifest.version}.zip`;
await writeFile(join(dist, zipName), zip);
const sha = createHash('sha256').update(zip).digest('hex');
await writeFile(join(dist, `${zipName}.sha256`), `${sha}  ${zipName}\n`);

console.log(`Built ${files.length} files into dist/opensnap`);
console.log(`Package: dist/${zipName} (${(zip.length / 1024).toFixed(1)} KB)`);
console.log(`SHA-256: ${sha}`);
