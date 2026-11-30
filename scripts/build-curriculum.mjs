// Parses CURRICULUM.md into src/data/curriculum.json.
// CURRICULUM.md is the single source of truth for the course outline; the site's
// navigation, curriculum page and "coming soon" states are generated from it.
//
// Run: node scripts/build-curriculum.mjs   (runs automatically before dev/build)

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(resolve(root, 'CURRICULUM.md'), 'utf8');

// URL segment for each part number. Keep these stable: they are part of lesson URLs.
const PART_SLUGS = {
  0: 'start', 1: 'math', 2: 'tools', 3: 'ml', 4: 'neural-networks', 5: 'vision',
  6: 'sequences', 7: 'transformers', 8: 'generative', 9: 'rl', 10: 'llm',
  11: 'electives', 12: 'engineering',
};

export const slugify = (s) =>
  s.toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

// Split a markdown table row on unescaped pipes.
const cells = (line) =>
  line.trim().replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, '|'));

const parts = [];
let part = null;
let mod = null;

for (const line of src.split('\n')) {
  const partMatch = line.match(/^## Part (\d+): (.+?)(?: \(.*\))?$/);
  if (partMatch) {
    const n = Number(partMatch[1]);
    part = { number: n, title: partMatch[2], slug: PART_SLUGS[n] ?? `part-${n}`, modules: [] };
    mod = null;
    parts.push(part);
    continue;
  }
  if (/^## /.test(line)) { part = null; mod = null; continue; } // capstones, paths, etc.
  if (!part) continue;

  const modMatch = line.match(/^### Module (\w+): (.+?)(?: \(.*\))?$/);
  if (modMatch) {
    mod = { code: modMatch[1], title: modMatch[2], slug: slugify(modMatch[2]), lessons: [] };
    part.modules.push(mod);
    continue;
  }

  const row = line.match(/^\| (P\d+\.[A-Z]?\d+) \|/);
  if (row) {
    if (!mod) { // parts without modules get one implicit module
      mod = { code: String(part.number), title: part.title, slug: null, lessons: [] };
      part.modules.push(mod);
    }
    const [id, title, keyIdeas, visual] = cells(line);
    mod.lessons.push({ id, title, slug: slugify(title), keyIdeas, visual });
  }
}

const lessonCount = parts.reduce((n, p) => n + p.modules.reduce((m, md) => m + md.lessons.length, 0), 0);
const ids = parts.flatMap((p) => p.modules.flatMap((m) => m.lessons.map((l) => l.id)));
const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
if (dupes.length) throw new Error(`Duplicate lesson IDs in CURRICULUM.md: ${dupes.join(', ')}`);

const out = resolve(root, 'src/data/curriculum.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ lessonCount, parts }, null, 2) + '\n');
console.log(`curriculum: ${parts.length} parts, ${lessonCount} lessons → src/data/curriculum.json`);
