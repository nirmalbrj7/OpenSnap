#!/usr/bin/env node
/**
 * Builds the project website into dist/site for GitHub Pages.
 * The privacy page is generated from PRIVACY.md, so the policy has one source.
 *
 *   node scripts/site.mjs
 */
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist', 'site');

export const REPO = 'https://github.com/nirmalbrj7/OpenSnap';
export const SITE_URL = 'https://nirmalbrj7.github.io/OpenSnap/';

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Inline Markdown: code, links, bold and italics. Text is escaped first. */
function inline(text, links) {
  const codes = [];
  let html = escapeHtml(text).replace(/`([^`]+)`/g, (_, c) => {
    codes.push(`<code>${c}</code>`);
    return `\uE000${codes.length - 1}\uE000`;
  });
  html = html
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => `<a href="${links(href)}">${label}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])_([^_]+)_(?=[\s).,;:]|$)/g, '$1<em>$2</em>');
  return html.replace(/\uE000(\d+)\uE000/g, (_, i) => codes[Number(i)]);
}

/**
 * A small Markdown converter for the privacy policy: headings, paragraphs,
 * bullet lists and inline formatting. Relative links point back to the repository.
 */
export function markdownToHtml(md, { repo = REPO } = {}) {
  const links = (href) => {
    if (/^(https?:|mailto:|#)/.test(href)) return href;
    return `${repo}/blob/main/${href.replace(/^\.\//, '')}`;
  };
  const blocks = [];
  let para = [];
  let list = null;
  const flushPara = () => {
    if (para.length) blocks.push(`<p>${inline(para.join(' '), links)}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push(`<ul>\n${list.map((li) => `  <li>${inline(li, links)}</li>`).join('\n')}\n</ul>`);
    list = null;
  };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flushPara();
      flushList();
      const level = heading[1].length;
      blocks.push(`<h${level}>${inline(heading[2], links)}</h${level}>`);
    } else if (/^[-*]\s+/.test(line)) {
      flushPara();
      list ??= [];
      list.push(line.replace(/^[-*]\s+/, ''));
    } else if (/^\s+\S/.test(line) && list) {
      list[list.length - 1] += ` ${line.trim()}`;
    } else if (!line.trim()) {
      flushPara();
      flushList();
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();
  return blocks.join('\n');
}

function fill(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    if (!(key in values)) throw new Error(`No value for ${match}`);
    return values[key];
  });
}

async function main() {
  const manifest = JSON.parse(await readFile(join(root, 'src', 'manifest.json'), 'utf8'));
  const version = manifest.version;
  const privacyMd = await readFile(join(root, 'PRIVACY.md'), 'utf8');
  const privacy = markdownToHtml(privacyMd)
    .replace(/^<p><em>(Last updated:[^<]*)<\/em><\/p>$/m, '<p class="updated">$1</p>')
    .split('\n')
    .map((l) => `    ${l}`)
    .join('\n');

  const values = {
    version,
    repo: REPO,
    siteUrl: SITE_URL,
    zipUrl: `${REPO}/releases/download/v${version}/opensnap-${version}.zip`,
    privacy,
  };

  await rm(out, { recursive: true, force: true });
  await mkdir(join(out, 'images'), { recursive: true });
  for (const page of ['index.html', 'privacy.html']) {
    const template = await readFile(join(root, 'site', page), 'utf8');
    await writeFile(join(out, page), fill(template, values));
  }
  await copyFile(join(root, 'site', 'style.css'), join(out, 'style.css'));
  for (const name of ['ichimatsu.css', 'NDS-LICENSE', 'NDS-NOTICE']) {
    await copyFile(join(root, 'src', 'design', name), join(out, name));
  }
  await copyFile(join(root, 'docs', 'screenshots', 'editor.png'), join(out, 'images', 'editor.png'));
  await copyFile(join(root, 'docs', 'screenshots', 'popup.png'), join(out, 'images', 'popup.png'));
  await copyFile(join(root, 'docs', 'icon-512.png'), join(out, 'images', 'icon-512.png'));
  await copyFile(join(root, 'src', 'icons', 'icon-32.png'), join(out, 'images', 'icon-32.png'));
  await writeFile(join(out, '.nojekyll'), '');
  console.log(`Site for OpenSnap ${version} written to dist/site`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
