// Lesson plans live in lesson-plans/<ID>.md, one per lesson, written when the lesson is worked on.
// This checks that:
//   1. every existing plan has all required sections, in order, and the required details;
//   2. every PUBLISHED lesson (src/content/lessons) has a plan.
// Runs before every production build. Run on its own: npm run check:plans
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const curriculum = JSON.parse(readFileSync(resolve(root, 'src/data/curriculum.json'), 'utf8'));
const titles = new Map(curriculum.parts.flatMap((p) => p.modules.flatMap((m) => m.lessons.map((l) => [l.id, l.title]))));

const SECTIONS = [
  'Why this matters for ML', 'Learning objectives', 'Hook', 'Concepts to cover', 'Teaching sequence',
  'Worked example', 'Signature visual', 'Depth tabs', 'Try it', 'Misconceptions', 'Quiz', 'Exercises',
  'Connections', 'Author notes', 'Fact-check',
];
const section = (body, name) => body.split(new RegExp(`^### ${name}$`, 'm'))[1]?.split(/^### /m)[0] ?? '';

const problems = [];
const planned = new Set();

for (const file of readdirSync(resolve(root, 'lesson-plans')).filter((f) => /^P\d+\.[A-Z]?\d+\.md$/.test(f))) {
  const id = file.replace(/\.md$/, '');
  const body = readFileSync(resolve(root, 'lesson-plans', file), 'utf8');
  planned.add(id);
  const where = `lesson-plans/${file}`;

  if (!titles.has(id)) { problems.push(`${where}: ${id} is not a lesson in CURRICULUM.md`); continue; }
  const heading = body.match(/^## (P\d+\.[A-Z]?\d+) · (.+)$/m);
  if (!heading || heading[1] !== id) problems.push(`${where}: first heading must be "## ${id} · ${titles.get(id)}"`);

  const found = [...body.matchAll(/^### (.+)$/gm)].map((m) => m[1].trim()).filter((h) => SECTIONS.includes(h));
  const missing = SECTIONS.filter((s) => !found.includes(s));
  if (missing.length) problems.push(`${where}: missing section(s): ${missing.join(', ')}`);
  else if (found.join('|') !== SECTIONS.join('|')) problems.push(`${where}: sections out of order or repeated`);

  if ((section(body, 'Why this matters for ML').match(/^- .*\(P\d+\.[A-Z]?\d+/gm) ?? []).length < 2)
    problems.push(`${where}: "Why this matters for ML" needs at least 2 concrete uses, each with a lesson ID like (P7.3)`);
  const concepts = section(body, 'Concepts to cover');
  if (!/\[core\]/.test(concepts)) problems.push(`${where}: "Concepts to cover" needs [core] items`);
  if (!/Out of scope/i.test(concepts)) problems.push(`${where}: "Concepts to cover" must state what is out of scope and where it is covered`);
  if (!/Verified with code: (yes|n\/a)/i.test(section(body, 'Worked example')))
    problems.push(`${where}: worked example must end with "Verified with code: yes" (or "n/a" for non-numeric lessons)`);

  const fc = section(body, 'Fact-check');
  const rows = (fc.match(/^\|(?!\s*-)(?!\s*Claim\s*\|).*\|\s*$/gm) ?? []).length;
  if (rows < 3) problems.push(`${where}: Fact-check needs a table with every factual claim checked (found ${rows} row(s))`);
  if (/\|\s*(✗|pending|todo|\?)\s*\|?\s*$/im.test(fc)) problems.push(`${where}: Fact-check has unresolved claims`);
  if (!/^Independent review: \d{4}-\d{2}-\d{2}/m.test(fc)) problems.push(`${where}: Fact-check needs a line "Independent review: YYYY-MM-DD, …" recording the independent review`);
}

// Every published lesson needs a plan.
const lessonsDir = resolve(root, 'src/content/lessons');
const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : n === 'index.mdx' ? [p] : [];
});
for (const file of walk(lessonsDir)) {
  const src = readFileSync(file, 'utf8');
  const id = src.match(/^id:\s*(\S+)/m)?.[1];
  if (/^draft:\s*true/m.test(src)) continue;
  if (id && !planned.has(id))
    problems.push(`${id}: published lesson has no plan. Write lesson-plans/${id}.md first (see lesson-plans/README.md)`);
}

// Quiz options are shuffled at build time, so explanations must name options by content, never by position.
const POSITION = new RegExp([
  // "the third option", "the last one", "first and third options", "the first table"
  String.raw`\b(first|second|third|fourth|last)\s+(options?|answers?|choices?|one|table|statement)\b`,
  // a clause that starts with "the second …", "Only the first …", "and the fourth …"
  String.raw`(^|[.:;,]\s+)(and\s+|only\s+|in\s+)?the\s+(first|second|third|fourth|last)\b(?!\s+(time|step|steps|vector|column|columns|row|rows|projection|layer|entry|axis|axes|part|cell|cells|line|lines|box|two\s+(axes|columns|rows|entries))\b)`,
  String.raw`\boption\s+[A-D1-4]\b`,
].join('|'), 'i');
for (const file of walk(lessonsDir)) {
  const src = readFileSync(file, 'utf8');
  const id = src.match(/^id:\s*(\S+)/m)?.[1] ?? file;
  for (const m of src.matchAll(/explain:\s*(['"`])((?:\\.|(?!\1).)*)\1/gs)) {
    const hit = m[2].match(POSITION);
    if (hit) problems.push(`${id}: a quiz explanation refers to an option by position ("${hit[0]}"), but options are shuffled. Name the option by its content.`);
  }
}

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  console.error(`\n${problems.length} problem(s). See lesson-plans/README.md for the template.`);
  process.exit(1);
}
console.log(`✓ lesson plans: ${planned.size} complete, every published lesson has one (${planned.size}/${titles.size} lessons planned so far).`);
