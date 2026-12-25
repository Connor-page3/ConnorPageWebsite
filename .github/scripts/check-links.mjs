// From the repo root: node .github/scripts/check-links.mjs (no network requests).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const site = new URL('https://connor-page3.github.io/ConnorPageWebsite/');
const files = new Set();
const pages = new Map();
const references = [];

function indexFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) indexFiles(path);
    if (entry.isFile()) files.add(path);
  }
}

function fail(location, message) {
  console.error(location + ': ' + message);
  process.exitCode = 1;
}

// This site's static tags only; the HTML validator handles general syntax.
function checkPage(file, html) {
  const ids = new Set();
  pages.set(file, ids);
  let hasLanguage = false;
  if (!/<title\b[^>]*>\s*[^<\s]/i.test(html)) fail(file, 'Missing page title');
  const tags = /<([a-z][\w-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
  for (const match of html.matchAll(tags)) {
    const tag = match[1].toLowerCase();
    const where = file + ':' + html.slice(0, match.index).split('\n').length;
    const attrs = new Map();
    const attributes = /\s+([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
    for (const [, name, double, single, bare] of match[0].matchAll(attributes)) {
      attrs.set(name.toLowerCase(), (double ?? single ?? bare).replaceAll('&amp;', '&'));
    }
    if (tag === 'html') hasLanguage = Boolean(attrs.get('lang')?.trim());
    if (tag === 'img' && !attrs.has('alt')) fail(where, 'Missing image alt attribute');
    if (attrs.get('target')?.toLowerCase() === '_blank' &&
        !/(?:^|\s)(?:noopener|noreferrer)(?:\s|$)/i.test(attrs.get('rel') ?? '')) {
      fail(where, 'New tab needs rel="noopener" or rel="noreferrer"');
    }
    if (attrs.has('id')) {
      const id = attrs.get('id');
      if (ids.has(id)) fail(where, 'Duplicate id');
      ids.add(id);
    }
    for (const attr of ['href', 'src']) {
      if (attrs.has(attr)) references.push({ file, where, value: attrs.get(attr) });
    }
    if (['og:url', 'og:image'].includes(attrs.get('property'))) {
      references.push({ file, where, value: attrs.get('content') ?? '' });
    }
    const candidates = /(?:^|,)\s*(data:[^\s]+|[^\s,]+)(?:\s+[^,]*)?/gi;
    for (const [, value] of (attrs.get('srcset') ?? '').matchAll(candidates)) {
      references.push({ file, where, value });
    }
  }
  if (!hasLanguage) fail(file, 'Missing page language');
}

function checkReference({ file, where, value }) {
  if (!value.trim()) return fail(where, 'Empty URL');
  let path, fragment;
  try {
    const url = new URL(value, new URL(file, site));
    if (url.origin !== site.origin) return;
    if (!url.pathname.startsWith(site.pathname)) return fail(where, 'URL outside Pages project');
    path = decodeURIComponent(url.pathname.slice(site.pathname.length));
    fragment = decodeURIComponent(url.hash.slice(1));
  } catch {
    return fail(where, 'Invalid URL or encoding');
  }
  if (!path || path.endsWith('/')) path += 'index.html';
  // Match case even on case-insensitive filesystems. Never open a URL-supplied path.
  if (!files.has(path)) return fail(where, 'Missing local file');
  if (fragment && pages.has(path) && !pages.get(path).has(fragment)) {
    fail(where, 'Missing target id');
  }
}

indexFiles('.');
for (const [, value] of readFileSync('sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)) {
  references.push({ file: 'sitemap.xml', where: 'sitemap.xml', value });
}
for (const file of files) {
  if (/\.html?$/i.test(file)) {
    checkPage(file, readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, s => s.replace(/[^\n]/g, '')));
  } else if (/\.css$/i.test(file)) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, s => s.replace(/[^\n]/g, ''));
    for (const match of css.matchAll(/\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]*))\s*\)/gi)) {
      const where = file + ':' + css.slice(0, match.index).split('\n').length;
      references.push({ file, where, value: match[1] ?? match[2] ?? match[3] });
    }
  }
}
if (!pages.size) throw new Error('No HTML pages found');
for (const reference of references) checkReference(reference);
if (!process.exitCode) console.log('Link checks passed for ' + pages.size + ' HTML pages and their assets.');
