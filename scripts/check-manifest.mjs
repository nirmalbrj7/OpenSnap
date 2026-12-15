/**
 * Guard rails for the manifest: keep permissions minimal and make sure every
 * file the manifest points at exists.
 */
import { readFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const m = JSON.parse(await readFile(join(src, 'manifest.json'), 'utf8'));
const errors = [];

const ALLOWED = new Set(['activeTab', 'scripting', 'downloads', 'storage']);
if (m.manifest_version !== 3) errors.push('manifest_version must be 3');
for (const p of m.permissions || []) if (!ALLOWED.has(p)) errors.push(`unexpected permission "${p}"`);
if (m.host_permissions?.length) errors.push('host_permissions must stay empty (OpenSnap relies on activeTab)');
if (m.optional_host_permissions?.length) errors.push('optional_host_permissions must stay empty');
if (!/^\d+\.\d+\.\d+$/.test(m.version)) errors.push(`version "${m.version}" must be MAJOR.MINOR.PATCH`);
if ((m.description || '').length > 132) errors.push('description must be 132 characters or fewer for the stores');

const paths = [
  m.background?.service_worker,
  m.action?.default_popup,
  m.options_ui?.page,
  ...Object.values(m.icons || {}),
  ...Object.values(m.action?.default_icon || {}),
].filter(Boolean);
for (const p of paths) {
  try {
    await access(join(src, p));
  } catch {
    errors.push(`missing file: ${p}`);
  }
}

if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join('\n'));
  process.exit(1);
}
console.log(`✓ manifest OK (${m.permissions.join(', ')})`);
