// Run from the repository root: node .github/scripts/check-site.mjs
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

function* pages(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory() && !['.git', 'node_modules'].includes(entry.name)) yield* pages(path);
    if (entry.isFile() && /\.html?$/i.test(entry.name)) yield path;
  }
}

// Guard the site's static markup against regressions; never log matched values.
function attribute(tag, name) {
  return tag.match(new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, 'is'))?.[2] ?? '';
}

function validPolicy(head, hasScripts) {
  const earlyHead = head.split(/<(?:link|style|script|base)\b/i)[0];
  const tags = earlyHead.match(/<meta\b[^>]*>/gi) ?? [];
  if (!tags.some(tag => attribute(tag, 'name') === 'referrer' &&
      attribute(tag, 'content') === 'no-referrer')) return false;
  const meta = tags.find(tag =>
    attribute(tag, 'http-equiv').toLowerCase() === 'content-security-policy');
  if (!meta) return false;
  const rules = new Map();
  for (const directive of attribute(meta, 'content').toLowerCase().split(';')) {
    const [name, ...values] = directive.trim().split(/\s+/);
    if (!name) continue;
    if (rules.has(name) || /^(script|style)-src-/.test(name)) return false;
    rules.set(name, values.join(' '));
  }
  return rules.get('default-src') === "'self'" && rules.get('style-src') === "'self'" &&
    rules.get('script-src') === (hasScripts ? "'self'" : "'none'") &&
    ["'none'", "'self'", "'self' data:"].includes(rules.get('img-src')) &&
    ["'none'", "'self'"].includes(rules.get('font-src')) &&
    ['base-uri', 'object-src', 'frame-src', 'connect-src', 'worker-src', 'form-action']
      .every(name => rules.get(name) === "'none'");
}

function localScript(page, tag) {
  const src = attribute(tag, 'src');
  if (!/^[\w.-]+(?:\/[\w.-]+)*\.m?js(?:\?v=[\d.]+)?$/i.test(src) || src.split('/').includes('..')) return false;
  const file = src.split('?')[0];
  const integrity = attribute(tag, 'integrity');
  if (file === 'assets/js/navigation.js' && !integrity) return false;
  try {
    const bytes = readFileSync(join(dirname(page), file));
    return !integrity || integrity === 'sha256-' + createHash('sha256').update(bytes).digest('base64');
  } catch {
    return false;
  }
}

let count = 0;
for (const path of pages('.')) {
  count++;
  const raw = readFileSync(path, 'utf8');
  const html = raw.replace(/<!--[\s\S]*?-->/g, '');
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
  const scripts = html.match(/<script\b[^>]*>/gi) ?? [];
  const errors = [];
  const credential = /\bCOMP[\s-]*\d{4,}|\bcode\s*[:=]\s*["']?[A-Z0-9]{16}\b/i;
  if (credential.test(raw) || credential.test(raw.replace(/<[^>]*>/g, ''))) {
    errors.push('possible certificate identifier or verification code');
  }
  if (path === 'Security_Plus.html' && /<(?:img|picture|script|iframe|object|embed|svg)\b|base64,|\.pdf\b/i.test(raw)) {
    errors.push('keep the certification page text-only');
  }
  if (!validPolicy(head, scripts.length > 0)) errors.push('missing, late or unsafe CSP or referrer policy');
  if (scripts.some(tag => !localScript(path, tag))) {
    errors.push('missing, nonlocal or integrity-mismatched script');
  }
  if (/\son[a-z]+\s*=|\b(?:href|src)\s*=\s*["']?\s*javascript:/i.test(html)) {
    errors.push('inline script handler or URL');
  }
  if (errors.length) {
    console.error(`${path}: ${errors.join('; ')}`);
    process.exitCode = 1;
  }
}
if (!count) throw new Error('No HTML pages found');
if (!process.exitCode) console.log(`Site checks passed for ${count} HTML pages.`);
