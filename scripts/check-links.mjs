// Check every internal link in the built site (dist/), for the base path it was built with.
// Usage: BASE_PATH=/Learnable node scripts/check-links.mjs   (BASE_PATH defaults to "/").
// Fails if a root-absolute href/src/poster/srcset/content URL misses the base path or points to
// nothing in dist/. Run after `npm run build` with the same BASE_PATH (CI does this before deploying).
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const dist = 'dist';
const base = (process.env.BASE_PATH || '/').replace(/\/$/, '');
const siteUrl = (process.env.SITE_URL || '').replace(/\/$/, '');

const files = [];
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n.endsWith('.html')) files.push(p);
  }
};
walk(dist);

const exists = (path) => {
  const clean = decodeURIComponent(path.split('#')[0].split('?')[0]);
  if (!clean.startsWith(base + '/') && clean !== base && clean !== base + '/') return false;
  const rel = clean.slice(base.length) || '/';
  const target = join(dist, rel);
  if (rel.endsWith('/')) return existsSync(join(target, 'index.html'));
  return existsSync(target) || existsSync(join(target, 'index.html'));
};

const problems = new Map();
const note = (file, url, why) => {
  const key = `${url}  (${why})`;
  if (!problems.has(key)) problems.set(key, relative(dist, file));
};

const ATTR = /\s(href|src|poster|srcset|content)\s*=\s*"([^"]*)"/g;
for (const file of files) {
  // Ignore inline scripts and MathML annotations: they are not links.
  const html = readFileSync(file, 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<annotation[\s\S]*?<\/annotation>/g, '');
  for (const m of html.matchAll(ATTR)) {
    const [, attr, raw] = m;
    const urls = attr === 'srcset' ? raw.split(',').map((s) => s.trim().split(/\s+/)[0]) : [raw.replace(/&amp;/g, '&')];
    for (let url of urls) {
      if (attr === 'content') {
        // meta og:image, og:url and the like: absolute URLs on our own site must carry the base too.
        if (!siteUrl || !url.startsWith(siteUrl + '/')) continue;
        url = url.slice(siteUrl.length);
      }
      if (!url.startsWith('/') || url.startsWith('//')) continue;
      if (!exists(url)) note(file, url, url.startsWith(base + '/') || !base ? 'not found in dist' : `missing the base path ${base}`);
    }
  }
}

if (problems.size) {
  console.error(`✗ ${problems.size} broken internal link(s) for base "${base || '/'}":`);
  for (const [k, f] of [...problems].slice(0, 40)) console.error(`  ${k}  first seen in ${f}`);
  process.exit(1);
}
console.log(`✓ links: ${files.length} pages checked, every internal link resolves under "${base || '/'}"`);
