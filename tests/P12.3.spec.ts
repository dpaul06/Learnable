import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { PHONE_MS } from './phone-budget';
import { SETTINGS, SEEDS, VAL, TEST, SUMMARY, BEST_ALL, RECORD, winnersFor, winCounts, bestByMean, rerun, FIELDS, type Field } from '../src/widgets/engineering/trackingLab';

const URL = '/engineering/experiment-tracking-and-reproducibility/';
const LESSON = 'src/content/lessons/engineering/experiment-tracking-and-reproducibility/index.mdx';
const REF = JSON.parse(readFileSync('tests/data/P12.3-reference.json', 'utf8'));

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
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const tl = (page: Page) => page.locator('[data-testid="tl-root"]');
const rr = (page: Page) => page.locator('[data-testid="rr-root"]');
const wide = (page: Page, rootId: string) => page.evaluate((rid) => {
  const r0 = document.querySelector(`[data-testid="${rid}"]`) as HTMLElement;
  const box = r0.getBoundingClientRect();
  const out: string[] = [];
  for (const el of r0.querySelectorAll<HTMLElement>('*')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push('text overflow: ' + String(el.className?.baseVal ?? el.className ?? el.tagName));
  }
  return out;
}, rootId);
const stripCell = (c: string) => c.split('\n').map((l) => (l.startsWith('  ') ? l.slice(2) : l)).join('\n').replace(/\\\\/g, '\\');
const cells = () => {
  const src = readFileSync(LESSON, 'utf8');
  return [...src.matchAll(/<CodeRunner[^>]*?code=\{`([\s\S]*?)`\}\s*expected=\{`([\s\S]*?)`\}/g)].map((m) => ({ code: stripCell(m[1]), expected: m[2] }));
};
const lost = (...f: Field[]) => Object.fromEntries(FIELDS.map((x) => [x, f.includes(x)])) as Record<Field, boolean>;
const f3 = (x: number) => x.toFixed(3);

test.describe('P12.3 numbers', () => {
  test('the lab numbers quoted in the text come from the data file', () => {
    expect(SETTINGS.map((s) => s.lr)).toEqual([0.02, 0.05, 0.1, 0.3, 1.0]);
    expect(SEEDS.length).toBe(10);
    expect(SUMMARY.map((s) => `${s.id} ${f3(s.mean)} ${f3(s.half)}`)).toEqual(['A 0.804 0.031', 'B 0.830 0.013', 'C 0.840 0.004', 'D 0.833 0.005', 'E 0.828 0.008']);
    expect(+SUMMARY[0].min.toFixed(2)).toBe(0.72);
    expect(+SUMMARY[0].max.toFixed(2)).toBe(0.84);
    expect(+SUMMARY[2].min.toFixed(2)).toBe(0.83);
    expect(+SUMMARY[2].max.toFixed(2)).toBe(0.85);
    expect(SUMMARY.map((s) => f3(s.test_mean))).toEqual(['0.774', '0.798', '0.811', '0.819', '0.819']);
    // top spot by seed and counts
    expect(SEEDS.map((s) => winnersFor(s).join(''))).toEqual(['C', 'C', 'D', 'E', 'BC', 'BCDE', 'C', 'C', 'C', 'B']);
    expect(winCounts()).toEqual({ A: 0, B: 3, C: 7, D: 2, E: 2 });
    expect(bestByMean()).toBe('C');
    // seed 0 and seed 3 values quoted in the text
    expect(SETTINGS.map((_, k) => f3(VAL[k][0]))).toEqual(['0.840', '0.840', '0.847', '0.827', '0.833']);
    expect(SETTINGS.map((_, k) => f3(VAL[k][3]))).toEqual(['0.833', '0.840', '0.840', '0.840', '0.847']);
    // best of all 50
    expect(f3(BEST_ALL.val)).toBe('0.847');
    const SEL = JSON.parse(readFileSync('src/widgets/engineering/trackingLabData.json', 'utf8')).selection;
    expect([SEL.val_mean_all, SEL.test_mean_all, SEL.drop_all, SEL.best_test_mean, SEL.best_drop, SEL.selection_part, SEL.test_best_over_all]).toEqual([0.8269, 0.8045, 0.0225, 0.8166, 0.0301, 0.0076, 0.0121]);
    expect(REF.selection).toEqual(SEL);
    expect(BEST_ALL.runs.map((r) => Math.round(r.test * 4000))).toEqual([3247, 3258, 3260, 3300]);
    expect([BEST_ALL.runs[0].test.toFixed(3), BEST_ALL.runs[3].test.toFixed(3)]).toEqual(['0.812', '0.825']);
    const all = TEST.flat();
    expect(all.length).toBe(50);
    expect(Math.round(all.reduce((a, b) => a + b, 0) * 4000)).toBe(160892);
    expect((all.reduce((a, b) => a + b, 0) / 50).toFixed(4)).toBe('0.8045');
    // C's lead over D and E on validation, and standard errors
    expect(+(SUMMARY[2].mean - SUMMARY[3].mean).toFixed(3)).toBe(0.007);
    expect(+(SUMMARY[2].mean - SUMMARY[4].mean).toFixed(3)).toBe(0.012);
    expect(+Math.sqrt((0.83 * 0.17) / 150).toFixed(3)).toBe(0.031);
    expect(+Math.sqrt((0.83 * 0.17) / 1500).toFixed(4)).toBe(0.0097);
    expect(+Math.sqrt((0.82 * 0.18) / 4000).toFixed(3)).toBe(0.006);
    expect(+(SUMMARY[3].test_mean - SUMMARY[2].test_mean).toFixed(3)).toBe(0.008);
    // reference file agrees with the widget data
    expect(REF.winners).toEqual(SEEDS.map(winnersFor));
    expect(REF.record_val).toBe(RECORD.val);
    expect(REF.exact).toBe(true);
  });

  test('the run-record numbers quoted in the text', () => {
    expect(RECORD.val.toFixed(3)).toBe('0.827');
    expect(rerun(lost()).kind).toBe('exact');
    const seedLost = rerun(lost('seed'));
    expect(+seedLost.delta.toFixed(3)).toBe(0.013);
    const sdD = SUMMARY[3].sd;
    expect((Math.abs(seedLost.delta) / sdD).toFixed(1)).toBe('2.0');
    const env = rerun(lost('env'));
    expect(env.kind).toBe('bits');
    expect(env.maxdiff).toBeGreaterThan(3e-7);
    expect(env.maxdiff).toBeLessThan(4e-7);
    expect(rerun(lost('code')).kind).toBe('same');
    expect(rerun(lost('metrics')).kind).toBe('blind');
    expect(Object.keys(RECORD.rerun).length).toBe(32);
    // t values and half-widths in the Math tab and exercise 2
    const sdE = SUMMARY[4].sd;
    expect([[4.303, 3], [2.776, 5], [2.262, 10]].map(([tt, n]) => (tt * sdE / Math.sqrt(n)).toFixed(4))).toEqual(['0.0278', '0.0139', '0.0080']);
    expect(+(2.776 * 0.0158 / Math.sqrt(5)).toFixed(4)).toBe(0.0196);
    expect(+(2.262 * 0.0158 / Math.sqrt(10)).toFixed(4)).toBe(0.0113);
  });

  test('the numbers are in the lesson text', () => {
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['0.804\\pm0.031', '0.830\\pm0.013', '0.840\\pm0.004', '0.833\\pm0.005', '0.828\\pm0.008', '$0.8045$', '$0.827$ on validation and $0.8045$ on test', 'about $0.008$ is selection', 'C is on top in 7 seeds, B in 3, D in 2, E in 2 and A in none', '$0.774$', '$0.798$', '$0.811$', '$0.819$', '-9.0916', '0.0016', '$0.0278$ for three seeds', '$0.0139$ for five', '$0.0080$ for ten', 'bb7483e', '678bfd847c05', '3eec4ea80269']) expect(src, s).toContain(s);
  });
});

test.describe('P12.3 lab', () => {
  test('pick, seed change and reveal show the data file values', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = tl(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-seed', '0');
    await expect(t(w, 'tl-verdict')).toContainText('Pick the setting');
    await t(w, 'tl-pick-D').click();
    await expect(t(w, 'tl-pick-D')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'tl-verdict')).toContainText('With seed 0 alone, C had the top score (0.847). You picked D (0.827).');
    await t(w, 'tl-pick-C').click();
    await expect(t(w, 'tl-verdict')).toContainText('With seed 0 alone, C has the top score (0.847).');
    await t(w, 'tl-seed-5').click();
    await expect(w).toHaveAttribute('data-seed', '5');
    await expect(t(w, 'tl-verdict')).toContainText('tied with');
    await t(w, 'tl-seed-3').click();
    await expect(t(w, 'tl-verdict')).toContainText('E had the top score (0.847)');
    await expect(t(w, 'tl-reveal-panel')).toHaveCount(0);
    await t(w, 'tl-reveal').click();
    await expect(w).toHaveAttribute('data-revealed', 'true');
    await expect(t(w, 'tl-summary')).toContainText('seed 0: C');
    await expect(t(w, 'tl-summary')).toContainText('seed 5: B C D E');
    await expect(t(w, 'tl-wins')).toContainText('A 0, B 3, C 7, D 2, E 2');
    await expect(t(w, 'tl-row-C')).toContainText('0.840');
    await expect(t(w, 'tl-row-A')).toContainText('0.72–0.84');
    await expect(w.locator('th')).toHaveCount(4);
    await t(w, 'tl-peek').click();
    await expect(w.locator('th')).toHaveCount(5);
    await expect(t(w, 'tl-row-D')).toContainText('0.819');
    await expect(t(w, 'tl-peek-note')).toContainText('4,000');
    await expect(w.locator('circle')).toHaveCount(50);
    expect(errors).toEqual([]);
  });

  test('keyboard: the seed and pick buttons work with Space and Enter, and focus stays on the control', async ({ page }) => {
    await page.goto(URL);
    const w = tl(page);
    await ready(w);
    await t(w, 'tl-seed-2').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-seed', '2');
    await expect(t(w, 'tl-seed-2')).toBeFocused();
    await t(w, 'tl-pick-B').focus();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-pick', 'B');
    await expect(t(w, 'tl-pick-B')).toBeFocused();
    await t(w, 'tl-reveal').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'tl-reveal')).toBeFocused();
    await expect(w).toHaveAttribute('data-revealed', 'true');
  });

  test('the run-record widget: ticks change the repeat as the data file says', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = rr(page);
    await ready(w);
    await expect(t(w, 'rr-verdict')).toContainText('Identical');
    await t(w, 'rr-seed').click();
    await expect(t(w, 'rr-seed')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'rr-verdict')).toContainText('The score moved from 0.827 to 0.840');
    await expect(t(w, 'rr-detail')).toContainText('2.0 standard deviations');
    await t(w, 'rr-seed').click();
    await t(w, 'rr-env').click();
    await expect(t(w, 'rr-verdict')).toContainText('seventh decimal');
    await expect(t(w, 'rr-detail')).toContainText('3.9 × 10⁻⁷');
    await t(w, 'rr-metrics').click();
    await expect(t(w, 'rr-verdict')).toContainText('nobody can tell');
    await expect(t(w, 'rr-detail')).toHaveCount(0);
    await t(w, 'rr-metrics').click();
    await t(w, 'rr-env').click();
    await t(w, 'rr-code').click();
    await expect(t(w, 'rr-verdict')).toContainText('by luck');
    await t(w, 'rr-code').click();
    for (const f of ['config', 'code', 'data', 'seed', 'env']) await t(w, `rr-${f}`).click();
    await expect(w).toHaveAttribute('data-val', String(rerun(lost('config', 'code', 'data', 'seed', 'env')).val));
    expect(errors).toEqual([]);
  });

  test('no horizontal overflow at the phone width, in every state, and no animation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = tl(page);
    await ready(w);
    expect(await wide(page, 'tl-root')).toEqual([]);
    await t(w, 'tl-pick-E').click();
    await t(w, 'tl-seed-5').click();
    expect(await wide(page, 'tl-root')).toEqual([]);
    await t(w, 'tl-reveal').click();
    expect(await wide(page, 'tl-root')).toEqual([]);
    await t(w, 'tl-peek').click();
    expect(await wide(page, 'tl-root')).toEqual([]);
    const r = rr(page);
    await ready(r);
    expect(await wide(page, 'rr-root')).toEqual([]);
    for (const f of FIELDS) await t(r, `rr-${f}`).click();
    expect(await wide(page, 'rr-root')).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    // touch targets of at least 44 px
    for (const id of ['tl-seed-0', 'tl-pick-A', 'tl-reveal', 'tl-peek', 'rr-seed']) {
      const b = await page.locator(`[data-testid="${id}"]`).boundingBox();
      expect(b!.height, id).toBeGreaterThanOrEqual(43.5);
      expect(b!.width, id).toBeGreaterThanOrEqual(43.5);
    }
  });

  test('widget updates stay within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    await ready(tl(page));
    await ready(rr(page));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const act = (id: string) => page.evaluate(async (tid) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const ds = [await act('tl-seed-3'), await act('tl-pick-C'), await act('tl-reveal'), await act('tl-seed-5'), await act('tl-peek'), await act('rr-seed'), await act('rr-env'), await act('rr-code'), await act('rr-data'), await act('rr-config')];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P12.3 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P12.3 cell and page', () => {
  test('the tracker cell prints what the lesson says (run with python3, after the two-space strip)', () => {
    const cs = cells();
    expect(cs.length).toBe(1);
    const out = execFileSync('python3', ['-c', cs[0].code], { encoding: 'utf8', cwd: '/tmp' }).trimEnd();
    expect(out).toBe(cs[0].expected.trimEnd());
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['$0.012$', '$0.008$ and $0.016$', 'learning rate $0.5$ and seed $3$']) expect(src, s).toContain(s);
  });

  test('the Code tab prints the quoted hashes', () => {
    const src = readFileSync(LESSON, 'utf8');
    const tab = src.slice(src.indexOf('<Tab name="Code">'));
    const code = tab.split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
    const quoted = tab.split('```text')[1].split('```')[0].trim();
    const out = execFileSync('python3', ['-c', code], { encoding: 'utf8' }).trim();
    expect(out).toBe(quoted);
  });

  test('static code blocks stay within 38 characters, and no cell line is longer than 36 or prints 40 or more', async ({ page }) => {
    const src = readFileSync(LESSON, 'utf8');
    const outside = src.replace(/<Depth>[\s\S]*?<\/Depth>/, '').replace(/<CodeRunner[\s\S]*?\/>/, '');
    for (const blk of outside.split('```').filter((_, i) => i % 2 === 1)) for (const l of blk.split('\n')) expect(l.length, l).toBeLessThanOrEqual(38);
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(1);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
    for (const blk of src.split('expected={`').slice(1)) for (const l of blk.split('`}')[0].split('\n')) expect(l.length, l).toBeLessThan(40);
  });

  test('the cell, run twice, does not depend on leftover state (repeat gives the same output)', () => {
    const c = cells()[0];
    const a = execFileSync('python3', ['-c', c.code], { encoding: 'utf8', cwd: '/tmp' });
    const b = execFileSync('python3', ['-c', c.code], { encoding: 'utf8', cwd: '/tmp' });
    expect(a).toBe(b);
  });

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest in every question, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(5);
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

  test('sources named in the lesson are in it, and prices are not mentioned', () => {
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['Pineau et al.', 'Henderson et al.', 'Bouthillier et al.', 'arXiv 1709.06560', 'arXiv 2103.03098', 'PyTorch 2.15 documentation, last updated May 14, 2026', 'MLflow', 'TensorBoard', 'Weights and Biases', 'DVC', 'lakeFS', '3.18.2', '3.67.1', '2026-12-17']) expect(src, s).toContain(s);
    expect(src).not.toMatch(/pricing|free tier|\bprice/i);
  });

  test('page: no first person, no sideways scrolling of tables and code at 360 px, height within the limit', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const text = await page.locator('main').innerText();
    expect(text).not.toMatch(/\bI (checked|ran|measured|tried)\b|\bmy run\b|\bwe\b/i);
    const over = await page.evaluate(() => {
      const out: string[] = [];
      const vw = document.documentElement.clientWidth;
      for (const el of document.querySelectorAll<HTMLElement>('main table, main pre, main .runner')) {
        const r = el.getBoundingClientRect();
        if (r.right > vw + 0.5 || el.scrollWidth > el.clientWidth + 1) out.push(el.tagName + ' ' + el.className + ' ' + Math.round(r.right) + ' ' + el.scrollWidth + '/' + el.clientWidth);
      }
      return out;
    });
    expect(over).toEqual([]);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log(`P12.3 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
