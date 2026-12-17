import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const D = JSON.parse(readFileSync('src/widgets/engineering/lifecycleData.json', 'utf8'));
const NAMES = ['Framing', 'Data', 'Baseline', 'Model and error analysis', 'Evaluation', 'Deployment', 'Monitoring'];
const CASE: string[][] = [['688', '1,000'], ['0.971', '604', '222'], ['618.5', '0.679'], ['0.733', '559.0', '593', '190', '0.796', '441.5'], ['0.15', '0.251', '556', '470', '441.5', '618.5'], ['Week 21', 'shadow'], ['15.25%', '0.121', '0.150', '13%', '21%']];
const URL = '/engineering/the-ml-project-lifecycle/';
const SRC = readFileSync('src/content/lessons/engineering/the-ml-project-lifecycle/index.mdx', 'utf8');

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
const ll = (page: Page) => page.locator('[data-testid="ll-root"]');
const tc = (page: Page) => page.locator('[data-testid="tc-root"]');
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, a: string) => Number(await w.getAttribute(a));
const setRange = (w: Locator, v: number) => w.locator('input[type=range]').first().evaluate((el, x) => {
  (el as HTMLInputElement).value = String(x); el.dispatchEvent(new Event('input', { bubbles: true }));
}, v);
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

const cost = (tab: number[], miss = 8) => (1000 * (tab[0] + tab[1] + miss * tab[2])) / (tab[0] + tab[1] + tab[2] + tab[3]);
const f1 = (x: number) => x.toFixed(1);

test.describe('P12.1 numbers', () => {
  test('the costs follow from the saved counts, and the lesson quotes them', () => {
    // sizes and rates
    expect(D.n).toEqual({ train: 12000, val: 4000, test: 4000, live: 4000 });
    expect(D.n_late).toEqual({ train: 1148, val: 350, test: 344, live: 610 });
    expect((100 * D.late_rate.train).toFixed(1)).toBe('9.6');
    expect(100 * D.late_rate.val).toBeCloseTo(8.75, 9);
    expect((100 * D.late_rate.test).toFixed(1)).toBe('8.6');
    expect(100 * D.late_rate.live).toBeCloseTo(15.25, 9);
    // no model
    expect(1000 * D.late_rate.test * 8).toBeCloseTo(688, 9);
    expect(D.cost_flag_none.test).toBeCloseTo(688, 9);
    expect(D.cost_flag_none.live).toBeCloseTo(1220, 9);
    expect(D.cost_flag_all.test).toBe(1000);
    // rule
    expect(D.rule_km).toBe(4);
    expect(D.rule.test.tab).toEqual([188, 1038, 156, 2618]);
    expect(cost(D.rule.test.tab)).toBe(618.5);
    expect(D.rule.test.tab[0] + D.rule.test.tab[1]).toBe(1226);
    expect(D.rule.test.rec.toFixed(3)).toBe('0.547');
    expect(D.rule.test.prec.toFixed(3)).toBe('0.153');
    expect(D.v1.auc_rule_test.toFixed(3)).toBe('0.679');
    expect(0.8 * 618.5).toBeCloseTo(494.8, 9);
    expect(cost(D.rule.live.tab)).toBe(711.5);
    // models
    expect(cost(D.v1.test.tab)).toBe(559.0);
    expect(D.v1.auc_test.toFixed(3)).toBe('0.733');
    expect((100 * (1 - 559 / 618.5)).toFixed(1)).toBe('9.6');
    expect(cost(D.v2.test.tab)).toBe(441.5);
    expect(D.v2.auc_test.toFixed(3)).toBe('0.796');
    expect((100 * (1 - 441.5 / 618.5)).toFixed(1)).toBe('28.6');
    expect(D.v1.t).toBe(0.15); expect(D.v2.t).toBe(0.15);
    expect(cost(D.live.tab)).toBe(713.0);
    expect(D.live.cost_with_model).toBe(713.0);
    expect(1220 - 713).toBe(507); expect(688 - 441.5).toBe(246.5);
    // error analysis
    const s = D.slices_val;
    expect(s.all.tab[2]).toBe(190); expect(s.zone_a.tab[2]).toBe(98); expect(s.zone_b.tab[2]).toBe(92);
    expect(s.zone_a.n).toBe(3407); expect(s.zone_b.n).toBe(593);
    expect((100 * s.zone_a.late_rate).toFixed(1)).toBe('5.4'); expect((100 * s.zone_b.late_rate).toFixed(1)).toBe('28.2');
    expect((100 * 593 / 4000).toFixed(1)).toBe('14.8'); expect((100 * 92 / 190).toFixed(1)).toBe('48.4');
    expect(D.v2.zone_b_test.n).toBe(611);
    expect(D.v2.zone_b_test.v1_rec.toFixed(2)).toBe('0.49'); expect(D.v2.zone_b_test.v2_rec.toFixed(2)).toBe('0.91');
    // the leak
    expect(D.leak.auc_test_with_wait.toFixed(3)).toBe('0.971');
    expect(D.leak.auc_test_honest_v2.toFixed(3)).toBe('0.796');
    expect(Math.round(D.leak.cost_real)).toBe(604); expect(Math.round(D.leak.cost_offline)).toBe(222);
    expect((100 * D.leak.flag_rate_real).toFixed(1)).toBe('1.4'); expect((100 * D.leak.flag_rate_offline).toFixed(1)).toBe('11.6');
    // thresholds on the validation grid
    const g = D.v2.grid_val as Record<string, number[]>;
    expect(cost(g['0.15'])).toBe(470.25); expect(cost(g['0.5'])).toBe(555.75);
    expect(g['0.5'][0]).toBe(88); expect(g['0.5'][0] + g['0.5'][2]).toBe(350);
    expect((88 / 350).toFixed(3)).toBe('0.251');
    const best = (m: number) => Object.keys(g).map(Number).sort((a, b) => a - b).reduce((b, x) => (cost(g[String(x)], m) < cost(g[String(b)], m) - 1e-9 ? x : b));
    // for the ties on the grid the lowest cost wins; the first one found is kept
    expect([2, 4, 8, 16].map(best)).toEqual([0.65, 0.3, 0.15, 0.05]);
    // the cell's table matches the saved counts
    const rows: Record<string, number[]> = { '0.05': [296, 1800, 54], '0.1': [227, 809, 123], '0.15': [192, 425, 158], '0.2': [167, 258, 183], '0.3': [130, 124, 220], '0.5': [88, 39, 262] };
    for (const [k, r] of Object.entries(rows)) expect(g[k].slice(0, 3)).toEqual(r);
    // bootstrap
    expect(Math.round(D.boot.model2_ci[0])).toBe(394); expect(Math.round(D.boot.model2_ci[1])).toBe(490);
    expect(Math.round(D.boot.rule_ci[0])).toBe(570); expect(Math.round(D.boot.rule_ci[1])).toBe(667);
    expect(D.boot.diff_ci[0]).toBeGreaterThan(140); expect(D.boot.diff_ci[1]).toBeLessThan(215);
    // live and loop
    expect((100 * D.closure_slice.late_rate).toFixed(1)).toBe('34.0');
    expect(D.live.n_flagged_acting).toBe(593); expect(D.live.would_be_late_acting).toBe(252); expect(D.live.observed_late_acting).toBe(0);
    expect(D.loop.cost_obs).toBe(729.0); expect(D.loop.cost_true).toBe(681.5);
    expect(Math.round(100 * D.loop.flag_rate_obs)).toBe(13); expect(Math.round(100 * D.loop.flag_rate_true)).toBe(21);
    const gaps = D.live_weeks.map((w) => ({ week: w.week, gap: Math.abs(w.mean_pred - w.late_rate) }));
    const testGaps = gaps.filter((x) => x.week >= 17 && x.week <= 20).map((x) => x.gap);
    const liveGaps = gaps.filter((x) => x.week >= 21).map((x) => x.gap);
    expect(Math.min(...testGaps).toFixed(3)).toBe('0.005'); expect(Math.max(...testGaps).toFixed(3)).toBe('0.018');
    expect(Math.min(...liveGaps).toFixed(2)).toBe('0.03'); expect(Math.max(...liveGaps).toFixed(2)).toBe('0.05');
    const w22 = D.live_weeks.find((w) => w.week === 22)!;
    expect(w22.mean_pred.toFixed(3)).toBe('0.121'); expect(w22.late_rate.toFixed(3)).toBe('0.150');
    // exercises
    expect(50 + 150 + 30 * 8).toBe(440); expect(80 * 8).toBe(640); expect(0.8 * 800).toBe(640);
    expect(2 / 10).toBe(0.2);
    // lesson text carries the same numbers
    for (const x of ['$618.5$', '$688$', '$559.0$', '$441.5$', '$713.0$', '$711.5$', '$0.733$', '$0.679$', '$0.796$', '$0.971$', '$604$', '$222$', '494.8',
      '$0.547$', '$0.153$', '$0.251$', '$0.121$', '$0.150$', '$729.0$', '$681.5$', '1,220', '15.25%', '8.75%', '28.6%', '9.6%', '48.4%', '14.8%',
      '1,226', '593', '252', '0.65', '(8, 4)']) {
      expect(SRC, x).toContain(x);
    }
    expect(SRC).toContain('Alerts cost $(50+150)\\times1=200$');
    expect(SRC).toContain('$0.8\\times800=640$');
  });
});

test.describe('P12.1 lifecycle loop', () => {
  test('seven stages, each shows its panel; Previous and Next wrap', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = ll(page);
    await ready(w);
    await expect(w.locator('[role=tab]')).toHaveCount(7);
    await expect(t(w, 'll-name')).toHaveText('1. Framing');
    for (let i = 0; i < 7; i++) {
      await t(w, `ll-stage-${i}`).click();
      await expect(w).toHaveAttribute('data-active', String(i));
      await expect(t(w, `ll-stage-${i}`)).toHaveAttribute('aria-selected', 'true');
      await expect(t(w, 'll-name')).toContainText(`${i + 1}. ${NAMES[i]}`);
      for (const x of CASE[i]) await expect(t(w, 'll-case')).toContainText(x);
      await expect(t(w, 'll-questions').locator('li')).toHaveCount(3);
      await expect(t(w, 'll-taught')).toContainText('P');
      expect(await t(w, 'll-case').innerText()).not.toMatch(/undefined|NaN/);
    }
    await t(w, 'll-next').click();
    await expect(w).toHaveAttribute('data-active', '0');
    await t(w, 'll-prev').click();
    await expect(w).toHaveAttribute('data-active', '6');
    // stage 5 (Evaluation) quotes the numbers of the lesson
    await t(w, 'll-stage-4').click();
    await expect(t(w, 'll-case')).toContainText('441.5');
    await expect(t(w, 'll-case')).toContainText('618.5');
    expect(errors).toEqual([]);
  });

  test('keyboard: arrows move the selection and keep focus on the tab', async ({ page }) => {
    await page.goto(URL);
    const w = ll(page);
    await ready(w);
    await t(w, 'll-stage-0').focus();
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-active', '1');
    await expect(t(w, 'll-stage-1')).toBeFocused();
    await page.keyboard.press('End');
    await expect(w).toHaveAttribute('data-active', '6');
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-active', '0');
    await page.keyboard.press('ArrowLeft');
    await expect(w).toHaveAttribute('data-active', '6');
    await page.keyboard.press('Home');
    await expect(w).toHaveAttribute('data-active', '0');
    await expect(t(w, 'll-stage-0')).toBeFocused();
  });

  test('no overflow at phone width, nothing animates, ring labels do not overlap', async ({ page }) => {
    await page.goto(URL);
    const w = ll(page);
    await ready(w);
    for (const i of [0, 3, 6]) { await t(w, `ll-stage-${i}`).click(); expect(await wide(page, 'll-root')).toEqual([]); }
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    const boxes = await w.locator('.stage').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
      const [x1, y1, x2, y2] = boxes[a], [u1, v1, u2, v2] = boxes[b];
      expect(x1 < u2 && u1 < x2 && y1 < v2 && v1 < y2, `stages ${a} and ${b} overlap`).toBe(false);
    }
    // every label fits inside its circle
    const fit = await w.locator('.stage').evaluateAll((els) => els.map((e) => {
      const c = (e.querySelector('circle') as SVGCircleElement).getBoundingClientRect();
      const txt = (e.querySelector('.nm') as SVGTextElement).getBoundingClientRect();
      return txt.left >= c.left && txt.right <= c.right;
    }));
    expect(fit).toEqual([true, true, true, true, true, true, true]);
  });
});

test.describe('P12.1 threshold chart', () => {
  test('best threshold follows the cost of a miss; cost equals the formula', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = tc(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-r', '8');
    await expect(w).toHaveAttribute('data-best', '0.15');
    expect(await num(w, 'data-best-cost')).toBeCloseTo(470.25, 9);
    expect(await num(w, 'data-none')).toBeCloseTo(700, 9);
    const g = D.v2.grid_val as Record<string, number[]>;
    for (const [r, b] of [[2, 0.65], [4, 0.3], [8, 0.15], [16, 0.05]] as const) {
      await t(w, `tc-r-${r}`).click();
      await expect(t(w, `tc-r-${r}`)).toHaveAttribute('aria-pressed', 'true');
      await expect(w).toHaveAttribute('data-best', String(b));
      expect(await num(w, 'data-best-cost')).toBeCloseTo(cost(g[String(b)], r), 9);
      expect(await num(w, 'data-none')).toBeCloseTo((1000 * r * 350) / 4000, 9);
    }
    await t(w, 'tc-r-8').click();
    await setRange(w, 0.5);
    await expect(w).toHaveAttribute('data-t', '0.5');
    expect(await num(w, 'data-cost')).toBeCloseTo(555.75, 9);
    await expect(t(w, 'tc-cost')).toContainText('556');
    await expect(t(w, 'tc-recall')).toContainText('88 of 350');
    await setRange(w, 0.15);
    await expect(t(w, 'tc-recall')).toContainText('192 of 350');
    await expect(t(w, 'tc-best')).toContainText('470 at threshold 0.15');
    await expect(t(w, 'tc-flagged')).toContainText(`${Math.round((1000 * (192 + 425)) / 4000)} per 1,000`);
    expect(errors).toEqual([]);
  });

  test('keyboard slider, no overflow, no NaN, update time at 4x slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = tc(page);
    await ready(w);
    expect(await wide(page, 'tc-root')).toEqual([]);
    const slider = w.locator('input[type=range]').first();
    await slider.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(w).toHaveAttribute('data-t', '0.45');
    await page.keyboard.press('Home');
    await expect(w).toHaveAttribute('data-t', '0.05');
    expect(await w.innerText()).not.toMatch(/NaN|undefined|Infinity/);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const ds = await page.evaluate(async () => {
      const out: number[] = [];
      for (const [kind, x] of [['click', 'tc-r-16'], ['range', 0.4], ['click', 'tc-r-2'], ['range', 0.8]] as const) {
        const t0 = performance.now();
        if (kind === 'click') (document.querySelector(`[data-testid="${x}"]`) as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }));
        else { const inp = document.querySelector('[data-testid="tc-root"] input[type=range]') as HTMLInputElement; inp.value = String(x); inp.dispatchEvent(new Event('input', { bubbles: true })); }
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        out.push(performance.now() - t0);
      }
      return out;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P12.1 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P12.1 cell and page', () => {
  test('the cell prints what the lesson says', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const r = page.locator('.runner').first();
    await ready(r);
    await r.getByRole('button', { name: /Run/ }).click();
    for (const e of ['best 0.15', 'cost [632 505 470 472 504 556]', 'best 0.3', 'no alerts 350.0']) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
  });

  test('cell lines at most 36 characters, printed lines under 40, Code tab at most 33', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(1);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
    for (const blk of SRC.split('expected={`').slice(1)) for (const l of blk.split('`}')[0].split('\n')) expect(l.length, l).toBeLessThan(40);
    const code = SRC.slice(SRC.indexOf('<Tab name="Code">')).split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
  });

  test('quiz: correct option never the longest; no position words', () => {
    const quiz = SRC.slice(SRC.indexOf('<Quiz'), SRC.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(4);
    let shortest = 0;
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+'(.*)',\s*$/gm)].map((m) => m[1].replace(/\$/g, '').length);
      const ans = Number(blk.match(/answer: (\d)/)![1]);
      expect(opts.length).toBe(4);
      const others = opts.filter((_, i) => i !== ans);
      expect(opts[ans]).toBeLessThan(Math.max(...others));
      if (opts[ans] <= Math.min(...others)) shortest++;
    }
    expect(shortest).toBeLessThan(blocks.length);
    expect([...quiz.matchAll(/explain: '(.*)',$/gm)].map((m) => m[1]).join(' ')).not.toMatch(/\b(first|second|third|fourth|last) (option|choice|answer)\b/i);
  });

  test('page: no first person, no overflow at 360 px, height within the limit', async ({ page }) => {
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
    console.log(`P12.1 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
void f1;
