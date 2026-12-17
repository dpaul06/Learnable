import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PHONE_MS } from './phone-budget';
import { SECTIONS, QUESTIONS, INTERESTS, open } from '../src/widgets/engineering/portfolio';

const URL = '/engineering/building-a-portfolio/';
const LESSON = 'src/content/lessons/engineering/building-a-portfolio/index.mdx';
const SRC = readFileSync(LESSON, 'utf8');

async function ready(w: Locator) {
  await w.scrollIntoViewIfNeeded();
  await w.locator('xpath=ancestor-or-self::astro-island[not(@ssr)]').first().waitFor();
}
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}
const wc = (page: Page) => page.locator('[data-testid="wc-root"]');
const pp = (page: Page) => page.locator('[data-testid="pp-root"]');
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const wide = (page: Page, rootId: string) => page.evaluate((rid) => {
  const r0 = document.querySelector(`[data-testid="${rid}"]`) as HTMLElement;
  const box = r0.getBoundingClientRect();
  const out: string[] = [];
  for (const el of r0.querySelectorAll<HTMLElement>('*')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
    if (!(el instanceof SVGElement) && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push('text overflow: ' + String(el.className?.baseVal ?? el.className ?? el.tagName));
  }
  return out;
}, rootId);
const stripCell = (c: string) => c.split('\n').map((l) => (l.startsWith('  ') ? l.slice(2) : l)).join('\n').replace(/\\\\/g, '\\');
const cells = () => [...SRC.matchAll(/<CodeRunner[^>]*?code=\{`([\s\S]*?)`\}\s*expected=\{`([\s\S]*?)`\}/g)].map((m) => ({ code: stripCell(m[1]), expected: m[2] }));

test.describe('P12.9 data and numbers', () => {
  test('the checker has nine sections, eighteen questions, and every question needs known sections', () => {
    expect(SECTIONS.length).toBe(9);
    expect(QUESTIONS.length).toBe(18);
    const ids = SECTIONS.map((s) => s.id);
    for (const q of QUESTIONS) for (const n of q.needs) expect(ids).toContain(n);
    expect(open([]).length).toBe(18);
    expect(open(ids).length).toBe(0);
    // every section answers at least one question, and no question needs more than two sections
    for (const s of ids) expect(QUESTIONS.some((q) => q.needs.includes(s)), s).toBe(true);
    for (const q of QUESTIONS) expect(q.needs.length).toBeLessThanOrEqual(2);
    expect(SRC).toContain('Eighteen questions');
    // the baseline needs the results to answer "is 0.884 good?"
    expect(open(['baseline']).map((q) => q.q)).toContain('Is the score good for this task?');
    expect(open(['results']).map((q) => q.q)).toContain('Is the score good for this task?');
    expect(open(['baseline', 'results']).map((q) => q.q)).not.toContain('Is the score good for this task?');
  });

  test('the LeafCheck numbers of the text', () => {
    const p = [.742, .731, .748, .739, .745], c = [.879, .886, .891, .884, .880], d = [.884, .889, .882, .893, .883];
    const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
    const sd = (x: number[]) => Math.sqrt(x.reduce((a, b) => a + (b - mean(x)) ** 2, 0) / (x.length - 1));
    expect(mean(p).toFixed(3)).toBe('0.741'); expect(sd(p).toFixed(3)).toBe('0.007');
    expect(mean(c).toFixed(3)).toBe('0.884'); expect(sd(c).toFixed(3)).toBe('0.005'); expect(sd(c).toFixed(4)).toBe('0.0048');
    expect(mean(d).toFixed(3)).toBe('0.886'); expect(sd(d).toFixed(3)).toBe('0.005');
    expect((mean(d) - mean(c)).toFixed(4)).toBe('0.0022'); expect((mean(d) - mean(c)).toFixed(3)).toBe('0.002');
    expect(((mean(d) - mean(c)) / sd(c)).toFixed(2)).toBe('0.45');
    expect((1 - 0.61).toFixed(3)).toBe('0.390'); expect((1 - 0.884).toFixed(3)).toBe('0.116');
    expect((0.116 / 0.39).toFixed(2)).toBe('0.30');
    expect((309 / 390).toFixed(3)).toBe('0.792'); expect((1000 - 121) / 1000).toBe(0.879); expect(81 / 121).toBeGreaterThan(0.5);
    const e = [.912, .905, .918, .909, .911];
    expect(mean(e).toFixed(3)).toBe('0.911'); expect(sd(e).toFixed(4)).toBe('0.0047'); expect(sd(e).toFixed(3)).toBe('0.005');
    for (const s of ['$0.610$', '$0.390$ to $0.116$', '0.884 ± 0.005 (mean ± standard deviation, 5 seeds) accuracy on 1,000 held-out photos', '$0.8862-0.8840=0.0022$', '$0.911$ and the sample standard deviation is $0.0047$']) expect(SRC, s).toContain(s);
  });

  test('the results cell prints what the lesson says (run with python3, after the two-space strip)', () => {
    const cs = cells();
    expect(cs.length).toBe(1);
    const out = execFileSync('python3', ['-c', cs[0].code], { encoding: 'utf8', cwd: '/tmp' }).trimEnd();
    expect(out).toBe(cs[0].expected.trimEnd());
    const again = execFileSync('python3', ['-c', cs[0].code], { encoding: 'utf8', cwd: '/tmp' }).trimEnd();
    expect(again).toBe(out);
  });

  test('the folder checker prints what the lesson shows', () => {
    const block = SRC.split('```python')[1].split('```')[0];
    const quoted = SRC.split('```text')[1].split('```')[0].trim();
    const dir = mkdtempSync(join(tmpdir(), 'p129-'));
    const proj = join(dir, 'proj');
    mkdirSync(proj);
    writeFileSync(join(proj, 'README.md'), '# LeafCheck\n\n## Problem\nx\n\n## Data and licence\nx\n\n## Baseline\nx\n\n## Results\nx\n\n## How to reproduce\nx\n');
    writeFileSync(join(proj, 'LICENSE'), 'x');
    writeFileSync(join(dir, 'check.py'), block);
    const out = execFileSync('python3', ['-I', join(dir, 'check.py'), proj], { encoding: 'utf8' }).trim();
    expect(out).toBe(quoted);
  });

  test('the CSV variant of the Code tab writes the row', () => {
    const tab = SRC.slice(SRC.indexOf('<Tab name="Code">'));
    const code = tab.split('```python')[1].split('```')[0];
    const dir = mkdtempSync(join(tmpdir(), 'p129c-'));
    writeFileSync(join(dir, 'w.py'), code);
    execFileSync('python3', ['-I', join(dir, 'w.py')], { cwd: dir });
    expect(readFileSync(join(dir, 'results.csv'), 'utf8').replace(/\r/g, '')).toBe('setting,n,mean,std\nCNN,5,0.884,0.005\n');
  });

  test('picker: every lesson ID named exists in the curriculum', () => {
    const cur = readFileSync('CURRICULUM.md', 'utf8');
    const ids = new Set<string>();
    for (const i of INTERESTS) for (const l of i.lessons) ids.add(l);
    for (const m of SRC.matchAll(/\bP\d+\.[A-Z]?\d+\b/g)) ids.add(m[0]);
    for (const id of ids) expect(cur.includes(`| ${id} |`), id).toBe(true);
    expect(INTERESTS.length).toBe(7);
  });

  test('static code blocks stay within 38 characters, cell lines within 36, outputs under 40; quiz rules', async () => {
    const outside = SRC.replace(/<Depth>[\s\S]*?<\/Depth>/, '').replace(/<CodeRunner[\s\S]*?\/>/, '');
    for (const blk of outside.split('```').filter((_, i) => i % 2 === 1)) for (const l of blk.split('\n')) expect(l.length, l).toBeLessThanOrEqual(38);
    const deep = SRC.slice(SRC.indexOf('<GoDeeper title="A script'), SRC.indexOf('</GoDeeper>', SRC.indexOf('<GoDeeper title="A script')));
    for (const blk of deep.split('```').filter((_, i) => i % 2 === 1)) for (const l of blk.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
    const tab = SRC.slice(SRC.indexOf('<Tab name="Code">'));
    for (const blk of tab.split('```').filter((_, i) => i % 2 === 1)) for (const l of blk.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
    for (const l of cells()[0].code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(36);
    for (const blk of SRC.split('expected={`').slice(1)) for (const l of blk.split('`}')[0].split('\n')) expect(l.length, l).toBeLessThan(40);
    const quiz = SRC.slice(SRC.indexOf('<Quiz'), SRC.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(4);
    let shortest = 0;
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+'(.*)',\s*$/gm)].map((m) => m[1].length);
      expect(opts.length).toBe(4);
      expect(opts[0]).toBeLessThan(Math.max(...opts));
      if (opts[0] === Math.min(...opts)) shortest++;
    }
    expect(shortest).toBeLessThan(blocks.length);
    expect([...quiz.matchAll(/explain: '(.*)',$/gm)].map((m) => m[1]).join(' ')).not.toMatch(/\b(first|second|third|fourth|last) (option|choice|answer)\b/i);
  });
});

test.describe('P12.9 checker', () => {
  test('starts weak, strong closes everything, and a two-section question needs both', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = wc(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-open', '18');
    await expect(t(w, 'wc-count')).toContainText('18 of 18 reader questions are still open');
    await expect(t(w, 'wc-headline')).toContainText('98% accuracy');
    await t(w, 'wc-sec-results').click();
    await expect(t(w, 'wc-headline')).toHaveCount(0);
    await expect(w).toHaveAttribute('data-open', '17');
    await expect(t(w, 'wc-open')).toContainText('Is the score good for this task?');
    await t(w, 'wc-sec-baseline').click();
    await expect(w).toHaveAttribute('data-open', '15');
    await expect(t(w, 'wc-open')).not.toContainText('Is the score good for this task?');
    await t(w, 'wc-strong').click();
    await expect(w).toHaveAttribute('data-open', '0');
    await expect(t(w, 'wc-count')).toContainText('All 18 questions are answered');
    for (const s of SECTIONS) await expect(t(w, `wc-sec-${s.id}`)).toHaveAttribute('aria-pressed', 'true');
    await t(w, 'wc-weak').click();
    await expect(w).toHaveAttribute('data-open', '18');
    expect(errors).toEqual([]);
  });

  test('keyboard: space toggles a section and focus stays on it; buttons are at least 44 px', async ({ page }) => {
    await page.goto(URL);
    const w = wc(page);
    await ready(w);
    const b = t(w, 'wc-sec-data');
    await b.focus();
    await page.keyboard.press('Space');
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    await expect(b).toBeFocused();
    await expect(w).toHaveAttribute('data-open', '16');
    await page.keyboard.press('Enter');
    await expect(b).toHaveAttribute('aria-pressed', 'false');
    for (const id of ['wc-weak', 'wc-strong', ...SECTIONS.map((s) => `wc-sec-${s.id}`)]) {
      const box = await t(w, id).boundingBox();
      expect(box!.height, id).toBeGreaterThanOrEqual(43.5);
      expect(box!.width, id).toBeGreaterThanOrEqual(43.5);
    }
  });

  test('no horizontal overflow at the phone width, no animation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = wc(page);
    await ready(w);
    expect(await wide(page, 'wc-root')).toEqual([]);
    await t(w, 'wc-strong').click();
    expect(await wide(page, 'wc-root')).toEqual([]);
    await t(w, 'wc-weak').click();
    expect(await wide(page, 'wc-root')).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('updates stay within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = wc(page);
    await ready(w);
    await ready(pp(page));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const act = (id: string) => page.evaluate(async (tid) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const ds = [await act('wc-strong'), await act('wc-weak'), await act('wc-sec-results'), await act('wc-sec-baseline'), await act('pp-int-series'), await act('pp-scope-weeks'), await act('pp-int-paper')];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P12.9 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P12.9 picker', () => {
  test('every interest and scope shows a card with lessons, and the choice is kept by aria-pressed', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    for (const i of INTERESTS) {
      await t(w, `pp-int-${i.id}`).click();
      await expect(t(w, `pp-int-${i.id}`)).toHaveAttribute('aria-pressed', 'true');
      await expect(t(w, 'pp-lessons')).toContainText(i.lessons[0]);
      for (const sc of ['weekend', 'weeks'] as const) {
        await t(w, `pp-scope-${sc}`).click();
        await expect(t(w, `pp-scope-${sc}`)).toHaveAttribute('aria-pressed', 'true');
        await expect(t(w, 'pp-project')).toContainText(i.ideas[sc].project.slice(0, 30));
      }
    }
    expect(errors).toEqual([]);
  });
  test('no horizontal overflow at the phone width', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    for (const i of INTERESTS) {
      await t(w, `pp-int-${i.id}`).click();
      await t(w, 'pp-scope-weeks').click();
      expect(await wide(page, 'pp-root'), i.id).toEqual([]);
    }
  });
});

test.describe('P12.9 page', () => {
  test('the page has the sections and the quoted sources', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    await expect(page.locator('h1')).toContainText('Building a portfolio');
    for (const h of ['What a portfolio is for', 'Choosing a project', 'The anatomy of a write-up', 'Reporting honestly, and what not to claim', 'Where to put it', 'Contributing to open source', 'Writing about your work', 'A checklist to copy', 'Common mistakes', 'Quiz', 'Exercises', 'Where to go from here']) {
      await expect(page.getByRole('heading', { name: h })).toHaveCount(1);
    }
    for (const s of ['Indicates a good issue for first-time contributors', 'a static site hosting service', 'run on compute and require a paid plan to create', 'read 2026-12-17']) expect(SRC, s).toContain(s);
    expect(errors).toEqual([]);
  });
});
