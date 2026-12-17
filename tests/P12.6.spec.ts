import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { PHONE_MS } from './phone-budget';
import { EXAMPLES, BG_KINDS, WIDTHS, DRAWS, FEATURES, shapley, limeFit, background, model, type BgKind } from '../src/widgets/engineering/shapLab';

const URL = '/engineering/explainability/';
const LESSON = 'src/content/lessons/engineering/explainability/index.mdx';
const REF = JSON.parse(readFileSync('tests/data/P12.6-reference.json', 'utf8'));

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
const sl = (page: Page) => page.locator('[data-testid="sl-root"]');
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
const f3 = (x: number) => x.toFixed(3);
const f3m = (x: number) => x.toFixed(3).replace('-', '\u2212');

test.describe('P12.6 numbers', () => {
  test('exact Shapley values in the page code equal the independent Python reference, and add up (efficiency)', () => {
    let n = 0;
    EXAMPLES.forEach((e, k) => {
      for (const kind of BG_KINDS) for (const copy of [false, true]) {
        const r = REF.shap[`${k}|${kind}|${copy ? 1 : 0}`];
        const s = shapley(e.x, kind, copy);
        expect(s.base).toBeCloseTo(r.base, 9);
        expect(s.fx).toBeCloseTo(r.fx, 9);
        s.phi.forEach((p: number, j: number) => expect(p).toBeCloseTo(r.phi[j], 9));
        expect(s.base + s.phi.reduce((a, b) => a + b, 0)).toBeCloseTo(s.fx, 10);
        n++;
      }
    });
    expect(n).toBe(24);
    expect(REF.features).toEqual(FEATURES);
  });

  test('model, background sizes and evaluation counts quoted in the text', () => {
    expect(background('all').length).toBe(200);
    expect(background('low').length).toBe(97);
    expect(background('typical').length).toBe(1);
    expect(REF.bg_medians[0]).toBe(52);
    expect(shapley(EXAMPLES[0].x, 'all', false).evals).toBe(6400);
    expect(shapley(EXAMPLES[0].x, 'all', true).evals).toBe(12800);
    expect([5, 6, 20].map((m) => `${m} ${2 ** m} ${200 * 2 ** m}`)).toEqual(['5 32 6400', '6 64 12800', '20 1048576 209715200']);
    expect(+REF.bg_mean_f.toFixed(3)).toBe(0.572);
    expect(+shapley(EXAMPLES[1].x, 'low', false).base.toFixed(3)).toBe(0.416);
    expect(+REF.typical_f.toFixed(3)).toBe(0.731);
    expect(+model(EXAMPLES[1].x, false).toFixed(3)).toBe(0.135);
    expect(+model(EXAMPLES[1].x, false).toFixed(4)).toBe(0.1355);
  });

  test('the Tom and Lena numbers in the text', () => {
    const tom = (kind: BgKind, copy = false) => shapley(EXAMPLES[1].x, kind, copy).phi.map((p) => +p.toFixed(3));
    expect(tom('all')).toEqual([-0.032, -0.204, -0.087, -0.058, -0.056]);
    expect(tom('low')[0]).toBe(0.082);
    expect(tom('typical')[4]).toBe(-0.189);
    for (const kind of BG_KINDS) expect(tom(kind).slice(1).every((p) => p < 0)).toBe(true);
    expect(+(shapley(EXAMPLES[1].x, 'all', false).fx - shapley(EXAMPLES[1].x, 'all', false).base).toFixed(3)).toBe(-0.436);
    const lena = shapley(EXAMPLES[2].x, 'all', false).phi.map((p) => +p.toFixed(3));
    expect(lena).toEqual([0.266, -0.393, 0.04, 0.038, -0.067]);
    const lc = shapley(EXAMPLES[2].x, 'all', true).phi.map((p) => +p.toFixed(3));
    expect([lc[0], lc[5]]).toEqual([0.141, 0.141]);
    expect(+(shapley(EXAMPLES[2].x, 'all', true).phi[0] * 2).toFixed(3)).toBe(0.281);
    const omar = shapley(EXAMPLES[3].x, 'all', false).phi[0];
    const omarCopy = shapley(EXAMPLES[3].x, 'all', true).phi;
    expect(+omar.toFixed(3)).toBe(-0.14);
    expect(+(omarCopy[0] + omarCopy[5]).toFixed(3)).toBe(-0.143);
  });

  test('house example by hand: six orders, values 35, 25, -10, second reference', () => {
    const h = REF.house;
    expect(h.phi).toEqual([35, 25, -10]);
    expect([h.base, h.fx]).toEqual([200, 250]);
    expect(h.phi_garden_reference).toEqual([40, 0, -10]);
    expect(h.base_garden_reference).toBe(220);
    const pat = (h.orders as any[]).map((o) => (o.order.indexOf('size') < o.order.indexOf('garden') ? 'S' : 'G') + `|${o.size}|${o.garden}|${o.age}`);
    expect(pat.filter((x) => x === 'S|30|30|-10').length).toBe(3);
    expect(pat.filter((x) => x === 'G|40|20|-10').length).toBe(3);
    expect(pat.length).toBe(6);
    expect(h.v.size).toBe(230);
    const src = readFileSync(LESSON, 'utf8');
    for (const r of ['| size before garden (3) | +30 | +30 | −10 |', '| garden before size (3) | +40 | +20 | −10 |', '\\frac{90+120}{6}=35', '\\frac{90+60}{6}=25']) expect(src.replace(/\\\\/g, '\\'), r).toContain(r.replace(/\\\\/g, '\\'));
  });

  test('LIME numbers: widget data equals the reference, counts of the largest slope, effective points and fit', () => {
    for (const k of [0, 1, 2, 3]) for (let wi = 0; wi < WIDTHS.length; wi++) for (let d = 0; d < DRAWS; d++) {
      for (const copy of [false, true]) {
        const a = limeFit(copy, k, wi, d);
        const b = REF.lime[`${copy ? 1 : 0}|${k}|${wi}|${d}`];
        expect(a).toEqual(b);
      }
    }
    // Lena (example 2), five features, 100 points: the largest absolute slope over 4 widths x 5 draws
    const names = FEATURES;
    const tops: string[] = [];
    for (let wi = 0; wi < 4; wi++) for (let d = 0; d < 5; d++) {
      const c = limeFit(false, 2, wi, d).coef.map(Math.abs);
      tops.push(names[c.indexOf(Math.max(...c))]);
    }
    expect(tops.filter((x) => x === 'late').length).toBe(16);
    expect(tops.filter((x) => x === 'debt').length).toBe(4);
    for (let wi = 0; wi < 4; wi++) expect(REF.lime_2000[`2|${wi}`].top).toEqual(['late', 'late', 'late', 'late', 'late']);
    const w2d0 = limeFit(false, 2, 2, 0).coef, w2d4 = limeFit(false, 2, 2, 4).coef;
    expect([w2d0[4], w2d0[1], w2d4[4], w2d4[1]]).toEqual([-0.2337, -0.2077, -0.2005, -0.2039]);
    expect(REF.lime_100['2|1'].top).toEqual(['late', 'late', 'late', 'late', 'debt']);
    expect(WIDTHS).toEqual([0.5, 1, 1.7, 4]);
    expect(+(0.75 * Math.sqrt(5)).toFixed(2)).toBe(1.68);
    const ess0: number[] = [], r20: number[] = [], r24: number[] = [];
    for (const k of [0, 1, 2, 3]) for (let d = 0; d < 5; d++) { ess0.push(limeFit(false, k, 0, d).ess); r20.push(limeFit(false, k, 0, d).r2); r24.push(limeFit(false, k, 3, d).r2); }
    expect([Math.min(...ess0), Math.max(...ess0)]).toEqual([1.2, 3.8]);
    expect([Math.min(...r20).toFixed(2), Math.max(...r20).toFixed(2)]).toEqual(['0.81', '1.00']);
    expect([Math.min(...r24).toFixed(2), Math.max(...r24).toFixed(2)]).toEqual(['0.51', '0.95']);
    // SHAP's largest for Lena is debt, -0.393
    expect(shapley(EXAMPLES[2].x, 'all', false).phi.map((p) => +p.toFixed(3))[1]).toBe(-0.393);
    expect(+REF.slopes_per_sd['0|2'][4].toFixed(3)).toBe(-0.333);
  });

  test('partial dependence, ICE and counterfactual numbers in the text', () => {
    expect(REF.pdp_debt.pd.map((x: number) => f3(x))).toEqual(['0.899', '0.778', '0.598', '0.403', '0.243']);
    expect(REF.ice_debt.Tom.map((x: number) => f3(x))).toEqual(['0.852', '0.633', '0.342', '0.135', '0.045']);
    expect(REF.ice_debt.Lena.map((x: number) => f3(x))).toEqual(['0.992', '0.975', '0.922', '0.780', '0.516']);
    expect(REF.counterfactual_tom.debt[0]).toBe(24);
    expect(+REF.counterfactual_tom.debt[1].toFixed(3)).toBe(0.517);
    expect(+REF.counterfactual_tom.income[1].toFixed(3)).toBe(0.502);
    expect(REF.counterfactual_tom.income[0]).toBe(81);
    expect(REF.counterfactual_tom.late).toBeNull();
    const tom = EXAMPLES[1].x;
    expect([[tom[0], 25, tom[2], tom[3], tom[4]], [80, tom[1], tom[2], tom[3], tom[4]], [tom[0], tom[1], tom[2], tom[3], 0]].map((x) => +model(x, false).toFixed(3))).toEqual([0.487, 0.487, 0.32]);
    expect(+(REF.counterfactual_tom.debt[1] - REF.tom_fx).toFixed(3)).toBe(0.381);
  });

  test('the numbers are in the lesson text', () => {
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['$0.135$', '$0.572$', '$-0.032$', '$+0.082$', '$-0.189$', '$-0.056$', '$+0.266$', '$+0.141$', '$+0.281$', '$-0.393$', '$6{,}400$', '$1{,}048{,}576$', '$0.990$ to $0.999$', '$0.908$ to $0.951$', '=0.0183$', '=0.3679$', '$0.416$', '$0.731$',
      '16 of 20', 'late payments in $16$ and debt in $4$', '$1.2$ to $3.8$', '$-0.234$', '$-0.208$', '$-0.201$', '$-0.204$', '$+0.381$', '$0.517$', '$0.502$', '$0.320$', '$0.598$', '$0.342$', '$0.922$', 'arXiv 1705.07874', 'arXiv 1602.04938', 'arXiv 1806.08049', 'arXiv 1711.00399', 'arXiv 1911.02508', 'arXiv 1910.13413', 'arXiv 1802.03888', 'version 1.10.0', 'version 0.54.1', '0.2.0.1']) expect(src, s).toContain(s);
    expect(src).not.toMatch(/pricing|free tier/i);
    expect(REF.lena_r2).toEqual({ '0': [0.99, 0.999], '3': [0.908, 0.951] });
    expect(REF.ex_kernel['1.0'][1]).toBe(0.0183);
    expect(REF.ex_kernel['2.0'][1]).toBe(0.3679);
    expect(REF.ex_linear.phi).toEqual([30, 10]);
  });
});

test.describe('P12.6 widget', () => {
  test('applicant, background and model buttons show the computed values', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = sl(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-ex', '0');
    await t(w, 'sl-ex-1').click();
    await expect(t(w, 'sl-ex-1')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'sl-base')).toHaveText('0.572');
    await expect(t(w, 'sl-fx')).toHaveText('0.135');
    // five bars, largest first (debt), each with its own value
    await expect(w.locator('[data-testid^="sl-row-"]')).toHaveCount(5);
    await expect(w.locator('[data-testid^="sl-row-"]').first()).toHaveAttribute('data-testid', 'sl-row-1');
    await expect(t(w, 'sl-row-1')).toContainText('\u22120.204');
    await expect(t(w, 'sl-row-0')).toContainText('\u22120.032');
    await t(w, 'sl-bg-low').click();
    await expect(t(w, 'sl-base')).toHaveText('0.416');
    await expect(t(w, 'sl-row-0')).toContainText('+0.082');
    await expect(t(w, 'sl-evals')).toContainText('97 rows');
    await t(w, 'sl-bg-typical').click();
    await expect(t(w, 'sl-base')).toHaveText('0.731');
    await expect(t(w, 'sl-row-4')).toContainText('\u22120.189');
    await expect(t(w, 'sl-evals')).toContainText('1 row');
    await t(w, 'sl-bg-all').click();
    await t(w, 'sl-ex-2').click();
    await t(w, 'sl-model-1').click();
    await expect(w.locator('[data-testid^="sl-row-"]')).toHaveCount(6);
    await expect(t(w, 'sl-row-0')).toContainText('+0.141');
    await expect(t(w, 'sl-row-5')).toContainText('+0.141');
    await expect(t(w, 'sl-copy-note')).toBeVisible();
    await expect(t(w, 'sl-evals')).toContainText('12,800 model evaluations');
    // the data attributes agree with the sum
    const sum = Number(await w.getAttribute('data-sum')), base = Number(await w.getAttribute('data-base')), fx = Number(await w.getAttribute('data-fx'));
    expect(base + sum).toBeCloseTo(fx, 10);
    expect(errors).toEqual([]);
  });

  test('the LIME view shows the stored fits and flips the largest slope between draws', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = sl(page);
    await ready(w);
    await t(w, 'sl-ex-2').click();
    await t(w, 'sl-mode-lime').click();
    await expect(w).toHaveAttribute('data-mode', 'lime');
    await expect(w.locator('[data-testid^="sl-lrow-"]')).toHaveCount(5);
    await expect(t(w, 'sl-lstatus')).toContainText('Largest slope: late payments');
    await expect(t(w, 'sl-lstatus')).toContainText("SHAP\u2019s largest contribution (all 200 applicants) is debt");
    await expect(t(w, 'sl-lrow-4')).toContainText('\u22120.234');
    await t(w, 'sl-draw-4').click();
    await expect(t(w, 'sl-lstatus')).toContainText('Largest slope: debt');
    await expect(t(w, 'sl-lrow-1')).toContainText('\u22120.204');
    await t(w, 'sl-w-0').click();
    await expect(t(w, 'sl-lstatus')).toContainText('Effective number of points');
    await t(w, 'sl-model-1').click();
    await expect(w.locator('[data-testid^="sl-lrow-"]')).toHaveCount(6);
    await t(w, 'sl-mode-shap').click();
    await expect(t(w, 'sl-waterfall')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('keyboard: buttons work with Enter and Space and keep focus', async ({ page }) => {
    await page.goto(URL);
    const w = sl(page);
    await ready(w);
    await t(w, 'sl-ex-3').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-ex', '3');
    await expect(t(w, 'sl-ex-3')).toBeFocused();
    await t(w, 'sl-bg-low').focus();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-bg', 'low');
    await expect(t(w, 'sl-bg-low')).toBeFocused();
    await t(w, 'sl-model-1').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-copy', 'true');
    await expect(t(w, 'sl-model-1')).toBeFocused();
    await t(w, 'sl-mode-lime').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'sl-mode-lime')).toBeFocused();
    await t(w, 'sl-w-1').focus();
    await page.keyboard.press('Space');
    await expect(t(w, 'sl-w-1')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'sl-w-1')).toBeFocused();
  });

  test('no horizontal overflow at the phone width in every state, touch targets, and no animation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = sl(page);
    await ready(w);
    expect(await wide(page, 'sl-root')).toEqual([]);
    for (const k of [0, 1, 2, 3]) {
      await t(w, `sl-ex-${k}`).click();
      for (const bg of BG_KINDS) { await t(w, `sl-bg-${bg}`).click(); expect(await wide(page, 'sl-root')).toEqual([]); }
      await t(w, 'sl-model-1').click();
      expect(await wide(page, 'sl-root')).toEqual([]);
      await t(w, 'sl-model-0').click();
    }
    await t(w, 'sl-mode-lime').click();
    for (let i = 0; i < WIDTHS.length; i++) { await t(w, `sl-w-${i}`).click(); expect(await wide(page, 'sl-root')).toEqual([]); }
    await t(w, 'sl-model-1').click();
    expect(await wide(page, 'sl-root')).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    for (const id of ['sl-ex-0', 'sl-mode-shap', 'sl-mode-lime', 'sl-w-0', 'sl-draw-0', 'sl-model-0', 'sl-model-1']) {
      const b = await page.locator(`[data-testid="${id}"]`).boundingBox();
      expect(b!.height, id).toBeGreaterThanOrEqual(43.5);
      expect(b!.width, id).toBeGreaterThanOrEqual(43.5);
    }
    // no NaN or infinity text
    expect(await w.innerText()).not.toMatch(/NaN|Infinity|\u221e/);
  });

  test('widget updates stay within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    await ready(sl(page));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const act = (id: string) => page.evaluate(async (tid) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const ds = [await act('sl-ex-1'), await act('sl-bg-low'), await act('sl-bg-typical'), await act('sl-bg-all'), await act('sl-model-1'), await act('sl-ex-2'), await act('sl-mode-lime'), await act('sl-w-0'), await act('sl-draw-3'), await act('sl-mode-shap')];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P12.6 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P12.6 cells and page', () => {
  test('both cells print what the lesson says (run with python3 after the two-space strip)', () => {
    const cs = cells();
    expect(cs.length).toBe(2);
    for (const c of cs) {
      const out = execFileSync('python3', ['-c', c.code], { encoding: 'utf8', cwd: '/tmp' }).trimEnd();
      expect(out).toBe(c.expected.trimEnd());
    }
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['$7.65$', '$1.93$', '$1.90$', '$0.09$', '$0.10$']) expect(src, s).toContain(s);
  });

  test('the Code tab prints the quoted counts', () => {
    const src = readFileSync(LESSON, 'utf8');
    const tab = src.slice(src.indexOf('<Tab name="Code">'));
    const code = tab.split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
    const quoted = tab.split('```text')[1].split('```')[0].trim();
    expect(execFileSync('python3', ['-c', code], { encoding: 'utf8' }).trim()).toBe(quoted);
  });

  test('static code blocks stay within 38 characters, cell lines within 36, printed lines under 40', async ({ page }) => {
    const src = readFileSync(LESSON, 'utf8');
    const outside = src.replace(/<Depth>[\s\S]*?<\/Depth>/, '').replace(/<CodeRunner[\s\S]*?\/>/g, '');
    for (const blk of outside.split('```').filter((_, i) => i % 2 === 1)) for (const l of blk.split('\n')) expect(l.length, l).toBeLessThanOrEqual(38);
    await page.goto(URL);
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)); } });
    await expect(page.locator('textarea')).toHaveCount(2);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(2);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
    for (const blk of src.split('expected={`').slice(1)) for (const l of blk.split('`}')[0].split('\n')) expect(l.length, l).toBeLessThan(40);
  });

  test('the cells do not depend on leftover state', () => {
    for (const c of cells()) {
      const a = execFileSync('python3', ['-c', c.code], { encoding: 'utf8', cwd: '/tmp' });
      const b = execFileSync('python3', ['-c', c.code], { encoding: 'utf8', cwd: '/tmp' });
      expect(a).toBe(b);
    }
  });

  test('try-it prediction: with weights 0.5, 1, 1.5 the copy c is more important than a', () => {
    const c = cells()[0];
    const code = c.code.replace('for w in ([2, 1, 0], [1, 1, 1]):', 'for w in ([0.5, 1, 1.5],):');
    expect(code).not.toBe(c.code);
    const out = execFileSync('python3', ['-c', code], { encoding: 'utf8', cwd: '/tmp' }).trim().split('\n').map((l) => l.trim());
    const val = (k: string) => Number(out.find((l) => l.startsWith(k + ' '))!.split(' ')[1]);
    expect(val('c')).toBeGreaterThan(val('a'));
  });

  test('quiz options: correct is neither longest nor shortest, same form, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(5);
    for (const blk of blocks) {
      const texts = [...blk.split('],')[0].matchAll(/^\s+'(.*)',\s*$/gm)].map((m) => m[1]);
      expect(texts.length).toBe(4);
      for (const o of texts) expect(o, o).toMatch(/, because /);
      const lens = texts.map((o) => o.replace(/\$/g, '').length);
      expect(lens[0]).toBeLessThan(Math.max(...lens));
      expect(lens[0]).toBeGreaterThan(Math.min(...lens));
    }
    expect([...quiz.matchAll(/explain: '(.*)',$/gm)].map((m) => m[1]).join(' ')).not.toMatch(/\b(first|second|third|fourth|last) (option|choice|answer)\b/i);
  });

  test('sources named in the lesson are in it, and tools carry versions', () => {
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['Lundberg and Lee', 'Ribeiro et al.', 'Alvarez-Melis and Jaakkola', 'Wachter et al.', 'Slack et al.', 'Janzing et al.', 'Kumar et al.', 'Goldstein et al.', 'Friedman, 2001', 'Molnar', 'Shapley', 'scikit-learn user guide (version 1.10.0)', 'version 0.54.1', 'not run', '2026-12-17']) expect(src.replace(/was not run/, 'not run'), s).toContain(s);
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
    console.log(`P12.6 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
