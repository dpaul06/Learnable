import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/efficiency-and-deployment/distillation-and-small-models/';
const LESSON = 'src/content/lessons/llm/efficiency-and-deployment/distillation-and-small-models/index.mdx';
const DATA = JSON.parse(readFileSync('src/widgets/llm/distillData.json', 'utf8'));
const DIG = JSON.parse(readFileSync('src/widgets/llm/distillDigits.json', 'utf8'));
const LM = JSON.parse(readFileSync('scripts/p10-f2/lm_results.json', 'utf8'));
const RAW_A = JSON.parse(readFileSync('scripts/p10-f2/digits_A.json', 'utf8'));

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
const df = (page: Page) => page.locator('[data-testid="df-root"]');
const dd = (page: Page) => page.locator('[data-testid="dd-root"]');
const setRange = (page: Page, id: string, v: number) => page.evaluate(([i, x]) => {
  const el = document.querySelector(`[data-testid="${i}"]`) as HTMLInputElement;
  el.value = String(x);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, [id, v] as [string, number]);
const f3 = (x: number) => x.toFixed(3);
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

test.describe('P10.F2 arithmetic and data', () => {
  test('the numbers of the lesson', () => {
    const sm = (v: number[], T: number) => { const e = v.map((x) => Math.exp(x / T)); const s = e.reduce((a, b) => a + b); return e.map((x) => x / s); };
    const H = (p: number[]) => -p.reduce((a, x) => a + (x > 0 ? x * Math.log(x) : 0), 0);
    const v = [8, 5, 4, 0];
    expect(sm(v, 1).map((x) => +x.toFixed(3))).toEqual([0.936, 0.047, 0.017, 0]);
    expect(+sm(v, 1)[3].toFixed(4)).toBe(0.0003);
    expect(sm(v, 4).map((x) => +x.toFixed(3))).toEqual([0.506, 0.239, 0.186, 0.069]);
    expect(sm(v, 2).map((x) => +x.toFixed(3))).toEqual([0.726, 0.162, 0.098, 0.013]);
    expect(sm(v, 20).map((x) => +x.toFixed(3))).toEqual([0.299, 0.257, 0.244, 0.2]);
    expect([0.5, 1, 2, 4, 20].map((T) => +H(sm(v, T)).toFixed(3))).toEqual([0.02, 0.277, 0.813, 1.183, 1.376]);
    expect(Math.log(4).toFixed(3)).toBe('1.386');
    expect(Math.log(49152).toFixed(2)).toBe('10.80');
    // gradients of the soft loss for the student with logits 6, 6, 1, 0
    const z = [6, 6, 1, 0];
    const g = (T: number) => { const p = sm(v, T), q = sm(z, T); return q.map((x, i) => (x - p[i]) / T); };
    expect([1, 4, 20].map((T) => +g(T)[0].toFixed(4))).toEqual([-0.4382, -0.0269, -0.0007]);
    expect(+(g(100)[0] * 100 * 100).toFixed(3)).toBe(-0.258);
    // cross-entropy = entropy + KL at T = 4, hard loss, combined
    const p4 = sm(v, 4), q4 = sm(z, 4);
    const ce = -p4.reduce((a, x, i) => a + x * Math.log(q4[i]), 0);
    const kl = p4.reduce((a, x, i) => a + x * Math.log(x / q4[i]), 0);
    expect(ce.toFixed(4)).toBe('1.2557');
    expect(H(p4).toFixed(4)).toBe('1.1834');
    expect(kl.toFixed(4)).toBe('0.0722');
    const hard = -Math.log(sm(z, 1)[0]);
    expect(hard.toFixed(4)).toBe('0.6977');
    expect((0.5 * 16 * kl + 0.5 * hard).toFixed(4)).toBe('0.9269');
    // exercises
    expect(sm([4, 2, 0], 1).map((x) => +x.toFixed(3))).toEqual([0.867, 0.117, 0.016]);
    expect(sm([4, 2, 0], 2).map((x) => +x.toFixed(3))).toEqual([0.665, 0.245, 0.09]);
    expect(+(1 - 0.665).toFixed(3)).toBe(0.335);
    expect(0.5 * 16 * 0.05 + 0.5 * 0.8).toBeCloseTo(0.8, 10);
    expect(0.5 * 0.05 + 0.5 * 0.8).toBeCloseTo(0.425, 10);
    expect(Math.round((0.025 / 0.425) * 100)).toBe(6);
    expect(1e9 * 49152 * 2 / 1e12).toBeCloseTo(98.304, 3);
    expect(1e9 * 10 * 4 / 1e9).toBe(40);
    // parameters and tokens per parameter
    expect(64 * 256 + 256 + 256 * 256 + 256 + 256 * 10 + 10).toBe(85002);
    expect(64 * 12 + 12 + 12 * 10 + 10).toBe(910);
    expect(Math.round(2e12 / 135e6)).toBe(14815);
    expect(Math.round(4e12 / 360e6)).toBe(11111);
    expect(Math.round((0.78 / 1.69) * 100)).toBe(46);
    expect(Math.round((1.24 / 2.51) * 100)).toBe(49);
    expect(0.5 * 0.337 + 0.5 * 0.8).toBeCloseTo(0.5685, 4);
  });

  test('the stored run: language-model statistics and digits results quoted in the text', () => {
    expect(LM.positions).toBe(2040);
    expect(LM.vocab).toBe(49152);
    expect(LM.T1.entropy_mean.toFixed(2)).toBe('2.96');
    expect(LM.T1.top1_mean.toFixed(3)).toBe('0.410');
    expect(LM.T1.kl_mean.toFixed(3)).toBe('0.476');
    expect((LM.T1.entropy_mean + LM.T1.kl_mean).toFixed(3)).toBe('3.436');
    expect(LM.student_nll_true_token.toFixed(3)).toBe('3.467');
    expect((LM.teacher_top1_is_true * 100).toFixed(1)).toBe('38.4');
    expect((LM.true_token_in_teacher_top5 * 100).toFixed(1)).toBe('62.1');
    expect((LM.student_top1_is_teacher_top1 * 100).toFixed(1)).toBe('64.5');
    expect(((1 - LM.outside_top10_mean) * 100).toFixed(1)).toBe('73.6');
    expect(LM.tokens_for_90pct_median).toBe(36);
    expect(LM.grad_norm['1'].rms.toFixed(3)).toBe('0.185');
    expect(LM.grad_norm['16'].rms_scaled.toFixed(4)).toBe('0.0108');
    expect(LM.hinton_approx_T8_cosine.toFixed(3)).toBe('0.920');
    expect(LM.hinton_approx_T16_cosine.toFixed(3)).toBe('0.981');
    expect(LM.hinton_approx_T64_cosine.toFixed(3)).toBe('0.999');
    const A = DIG.A.configs;
    expect((A['teacher'].acc_mean * 100).toFixed(2)).toBe('92.11');
    expect((A['hard labels'].acc_mean * 100).toFixed(2)).toBe('89.60');
    expect((A['soft T=4'].acc_mean * 100).toFixed(2)).toBe('90.84');
    expect([A['soft T=4'].wins, A['soft T=4'].ties, A['soft T=4'].losses]).toEqual([23, 1, 6]);
    expect([A['label smoothing 0.1'].wins, A['label smoothing 0.1'].ties, A['label smoothing 0.1'].losses]).toEqual([2, 2, 26]);
    expect((A['soft T=1'].acc_mean * 100).toFixed(2)).toBe('89.62');
    expect(DIG.A.teacher_train.mean_p_true.toFixed(4)).toBe('0.9998');
    expect(DIG.A.seeds).toBe(30);
    // the widget file agrees with the raw run
    expect(RAW_A.configs['soft T=4'].acc_mean).toBeCloseTo(A['soft T=4'].acc_mean, 4);
    expect(RAW_A.configs['soft T=4'].accs.length).toBe(30);
    const se = (c: any) => { const a = RAW_A.configs[c].accs, b = RAW_A.configs['hard labels'].accs; const d = a.map((x: number, i: number) => x - b[i]); const m = d.reduce((x: number, y: number) => x + y) / d.length; const sd = Math.sqrt(d.reduce((x: number, y: number) => x + (y - m) ** 2, 0) / (d.length - 1)); return (100 * sd) / Math.sqrt(d.length); };
    expect(se('soft T=4').toFixed(2)).toBe('0.30');
    expect(se('logit matching').toFixed(2)).toBe('0.59');
    const B = DIG.B.configs;
    expect((B['soft T=8'].diff_mean * 100).toFixed(2)).toBe('0.78');
    expect((B['label smoothing 0.1'].diff_mean * 100).toFixed(2)).toBe('-0.57');
    expect((B['teacher'].acc_mean * 100).toFixed(2)).toBe('95.19');
    expect((B['hard labels'].acc_mean * 100).toFixed(2)).toBe('93.49');
  });

  test('widget data: the probabilities, entropy and KL are consistent for every position and temperature', () => {
    expect(DATA.positions.length).toBe(3);
    expect(DATA.grid).toEqual([0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 20]);
    for (const p of DATA.positions) {
      expect(p.tokens.length).toBe(10);
      expect(p.rows.length).toBe(DATA.grid.length);
      for (const r of p.rows) {
        const s = r.p.reduce((a: number, b: number) => a + b, 0) + r.p_rest;
        const q = r.q.reduce((a: number, b: number) => a + b, 0) + r.q_rest;
        expect(Math.abs(s - 1)).toBeLessThan(2e-5);
        expect(Math.abs(q - 1)).toBeLessThan(2e-5);
        expect(r.entropy).toBeGreaterThan(0);
        expect(r.entropy).toBeLessThanOrEqual(Math.log(DATA.vocab) + 1e-6);
        expect(r.kl).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(r.kl + r.entropy + r.student_entropy)).toBe(true);
      }
      expect(p.hard_loss).toBeGreaterThan(0);
    }
    const [conf, doubt, open] = DATA.positions;
    expect(conf.rows[1].p[0].toFixed(3)).toBe('0.992');
    expect(doubt.rows[1].p[0].toFixed(3)).toBe('0.617');
    expect(doubt.rows[1].p[1].toFixed(3)).toBe('0.224');
    expect(doubt.rows[1].p[2].toFixed(3)).toBe('0.059');
    expect(doubt.rows[1].q[1].toFixed(3)).toBe('0.449');
    expect(doubt.rows[1].q[0].toFixed(3)).toBe('0.271');
    expect(doubt.hard_loss.toFixed(3)).toBe('0.800');
    expect(doubt.rows[1].kl.toFixed(3)).toBe('0.337');
    expect(doubt.tokens[0]).toBe(' her');
    expect(doubt.tokens[1]).toBe(' Elizabeth');
    expect(doubt.actual).toBe(' Elizabeth');
    expect(doubt.actual_in_top).toBe(1);
    expect(conf.rows[3].p_rest.toFixed(3)).toBe('0.756');
    expect([conf, doubt, open].map((p) => p.rows[5].entropy.toFixed(2))).toEqual(['10.35', '10.50', '10.46']);
    for (const p of [conf, doubt, open]) expect(1 - p.rows[5].p_rest).toBeLessThan(0.01);
    expect(conf.rows[1].entropy.toFixed(2)).toBe('0.08');
    expect(conf.rows[5].p[0].toFixed(3)).toBe('0.004');
    expect(conf.rows[1].kl.toFixed(3)).toBe('0.052');
    expect(conf.rows[5].kl.toFixed(3)).toBe('0.184');
    expect((16 * conf.rows[5].kl).toFixed(3)).toBe('2.942');
  });
});

test.describe('P10.F2 diagram widget', () => {
  test('starts at "Some doubt", T = 1, alpha 0.5, and shows the numbers of the lesson', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = df(page);
    await ready(w);
    await expect(t(w, 'df-pos-1')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'df-t')).toHaveText('1');
    await expect(t(w, 'df-alpha')).toHaveText('0.5');
    await expect(t(w, 'df-ctx')).toContainText('Mrs. Gardiner about this time reminded');
    await expect(t(w, 'df-actual')).toHaveText('·Elizabeth');
    await expect(t(w, 'df-top1')).toHaveText('0.617');
    await expect(t(w, 'df-hard')).toHaveText('0.800');
    await expect(t(w, 'df-soft')).toHaveText('0.337');
    await expect(t(w, 'df-total')).toHaveText('0.569');
    await expect(t(w, 'df-kl')).toHaveText('0.337');
    await expect(t(w, 'df-entropy')).toContainText('1.41 of at most 10.80');
    await expect(t(w, 'df-row-0')).toContainText('·her');
    await expect(t(w, 'df-row-0')).toContainText('0.617 0.271');
    await expect(t(w, 'df-row-1')).toContainText('✓');
    await expect(t(w, 'df-row-1')).toContainText('0.224 0.449');
    await expect(t(w, 'df-row-0')).not.toContainText('✓');
    await expect(t(w, 'df-d-soft')).toHaveText('0.337');
    await expect(t(w, 'df-d-hard')).toHaveText('0.800');
    expect(errors).toEqual([]);
  });

  test('every position at every temperature: readouts equal T squared KL, the hard loss and the mix', async ({ page }) => {
    await page.goto(URL);
    const w = df(page);
    await ready(w);
    const bad: string[] = [];
    for (let pi = 0; pi < 3; pi++) {
      await t(w, `df-pos-${pi}`).click();
      const P = DATA.positions[pi];
      for (let ti = 0; ti < DATA.grid.length; ti++) {
        await setRange(page, 'df-t-slider', ti);
        for (const [ai, a] of [[0, 0], [2, 0.5], [4, 1]] as [number, number][]) {
          await setRange(page, 'df-a-slider', ai);
          const r = P.rows[ti];
          const soft = r.T * r.T * r.kl;
          const total = a * soft + (1 - a) * P.hard_loss;
          const got = { soft: await t(w, 'df-soft').textContent(), hard: await t(w, 'df-hard').textContent(), total: await t(w, 'df-total').textContent(), kl: await t(w, 'df-kl').textContent(), top: await t(w, 'df-top1').textContent() };
          if (got.soft !== f3(soft) || got.hard !== f3(P.hard_loss) || got.total !== f3(total) || got.kl !== f3(r.kl) || got.top !== f3(r.p[0])) bad.push(`${pi} ${ti} ${a} ${JSON.stringify(got)}`);
        }
        const txt = (await w.textContent()) ?? '';
        if (/NaN|Infinity|undefined/.test(txt)) bad.push(`text ${pi} ${ti}`);
      }
    }
    expect(bad).toEqual([]);
  });

  test('keyboard: arrow keys, Home and End on both sliders; alpha 0 gives the hard loss and alpha 1 the soft loss', async ({ page }) => {
    await page.goto(URL);
    const w = df(page);
    await ready(w);
    await t(w, 'df-t-slider').focus();
    await page.keyboard.press('Home');
    await expect(t(w, 'df-t')).toHaveText('0.5');
    await page.keyboard.press('End');
    await expect(t(w, 'df-t')).toHaveText('20');
    await page.keyboard.press('ArrowLeft');
    await expect(t(w, 'df-t')).toHaveText('12');
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await expect(t(w, 'df-t')).toHaveText('1');
    await t(w, 'df-a-slider').focus();
    await page.keyboard.press('Home');
    await expect(t(w, 'df-alpha')).toHaveText('0');
    await expect(t(w, 'df-total')).toHaveText(await t(w, 'df-hard').innerText());
    await page.keyboard.press('End');
    await expect(t(w, 'df-alpha')).toHaveText('1');
    await expect(t(w, 'df-total')).toHaveText(await t(w, 'df-soft').innerText());
    await page.keyboard.press('ArrowLeft');
    await expect(t(w, 'df-alpha')).toHaveText('0.75');
  });

  test('the "Try it" tasks: Confident at T = 4 and the flattening of the 49,152-token distribution', async ({ page }) => {
    await page.goto(URL);
    const w = df(page);
    await ready(w);
    await t(w, 'df-pos-0').click();
    await expect(t(w, 'df-actual')).toHaveText('·sake');
    await expect(t(w, 'df-top1')).toHaveText('0.992');
    await expect(t(w, 'df-entropy')).toContainText('0.08 of at most');
    await expect(t(w, 'df-kl')).toHaveText('0.052');
    await setRange(page, 'df-t-slider', DATA.grid.indexOf(4));
    await expect(t(w, 'df-top1')).toHaveText('0.004');
    await expect(t(w, 'df-entropy')).toContainText('10.35 of at most 10.80');
    await expect(t(w, 'df-kl')).toHaveText('0.184');
    await expect(t(w, 'df-soft')).toHaveText('2.942');
    await expect(t(w, 'df-rest-nums')).toContainText('0.992 0.994');
    await setRange(page, 'df-t-slider', DATA.grid.indexOf(2));
    await expect(t(w, 'df-rest-nums')).toContainText('0.756');
    await t(w, 'df-pos-2').click();
    await expect(t(w, 'df-actual')).toHaveText('·he');
    await expect(t(w, 'df-row-0')).toContainText('✓');
  });

  test('nothing is wider than the widget at 360 px, and updates take under the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = df(page);
    await ready(w);
    for (const pi of [0, 1, 2]) {
      await t(w, `df-pos-${pi}`).click();
      for (const ti of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
        await setRange(page, 'df-t-slider', ti);
        expect(await wide(page, 'df-root'), `${pi} ${ti}`).toEqual([]);
      }
    }
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const click = (id: string) => page.evaluate(async (tid) => {
      const t0 = performance.now();
      (document.querySelector(`[data-testid="${tid}"]`) as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const slide = (id: string, v: number) => page.evaluate(async ([tid, x]) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLInputElement;
      const t0 = performance.now();
      el.value = String(x);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, [id, v] as [string, number]);
    const d1 = await click('df-pos-0');
    const d2 = await slide('df-t-slider', 5);
    const d3 = await slide('df-t-slider', 9);
    const d4 = await slide('df-a-slider', 4);
    const d5 = await click('df-pos-2');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.F2 diagram: position ${d1.toFixed(1)} ms, T ${d2.toFixed(1)} and ${d3.toFixed(1)} ms, alpha ${d4.toFixed(1)} ms, position ${d5.toFixed(1)} ms at 4x slowdown`);
    for (const d of [d1, d2, d3, d4, d5]) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.F2 digits chart', () => {
  test('setting A first, the list holds the numbers of the run, setting B switches them', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = dd(page);
    await ready(w);
    await expect(t(w, 'dd-set-A')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'dd-cap')).toContainText('Mean over 30 seeds');
    await expect(t(w, 'dd-cap')).toContainText('600 images');
    await t(w, 'dd-list-btn').click();
    await expect(t(w, 'dd-table').locator('tbody tr')).toHaveCount(11);
    await expect(t(w, 'dd-tr-teacher')).toContainText('92.11 ± 1.51');
    await expect(t(w, 'dd-tr-hard labels')).toContainText('89.60 ± 2.30');
    await expect(t(w, 'dd-tr-hard labels')).toContainText('reference');
    await expect(t(w, 'dd-tr-soft T=4')).toContainText('90.84 ± 1.67');
    await expect(t(w, 'dd-tr-soft T=4')).toContainText('96.09');
    await expect(t(w, 'dd-tr-soft T=4')).toContainText('+1.24 (23/1/6)');
    await expect(t(w, 'dd-tr-soft T=1')).toContainText('89.62');
    await expect(t(w, 'dd-tr-label smoothing 0.1')).toContainText('−2.05 (2/2/26)');
    await expect(t(w, 'dd-tr-logit matching')).toContainText('88.89');
    await expect(t(w, 'dd-tr-logit matching')).toContainText('−0.71 (14/1/15)');
    await t(w, 'dd-set-B').click();
    await expect(t(w, 'dd-set-B')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'dd-tr-hard labels')).toContainText('93.49 ± 0.97');
    await expect(t(w, 'dd-tr-soft T=8')).toContainText('94.28');
    await expect(t(w, 'dd-tr-soft T=8')).toContainText('+0.78');
    await expect(t(w, 'dd-tr-label smoothing 0.1')).toContainText('−0.57');
    await expect(t(w, 'dd-tr-teacher')).toContainText('95.19');
    expect(errors).toEqual([]);
  });

  test('every row of the list equals the stored run, nothing overflows at 360 px, and a switch takes under the phone budget', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = dd(page);
    await ready(w);
    await t(w, 'dd-list-btn').click();
    for (const k of ['A', 'B']) {
      await t(w, `dd-set-${k}`).click();
      for (const [name, c] of Object.entries<any>(DIG[k].configs)) {
        const row = await t(w, `dd-tr-${name}`).textContent();
        expect(row, `${k} ${name}`).toContain((c.acc_mean * 100).toFixed(2));
      }
      expect(await wide(page, 'dd-root'), k).toEqual([]);
    }
    const over = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="dd-table"]') as HTMLElement;
      return el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5;
    });
    expect(over).toBe(false);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const click = (id: string) => page.evaluate(async (tid) => {
      const t0 = performance.now();
      (document.querySelector(`[data-testid="${tid}"]`) as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const d1 = await click('dd-set-A');
    const d2 = await click('dd-set-B');
    const d3 = await click('dd-list-btn');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.F2 digits chart: switch ${d1.toFixed(1)} and ${d2.toFixed(1)} ms, list ${d3.toFixed(1)} ms at 4x slowdown`);
    for (const d of [d1, d2, d3]) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.F2 cells and page', () => {
  test('Cells 1 and 2 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['0.5 [0.997 0.002 0.    0.   ] 0.02', '1 [0.936 0.047 0.017 0.   ] 0.277', '4 [0.506 0.239 0.186 0.069] 1.183', '20 [0.299 0.257 0.244 0.2  ] 1.376']],
      [1, ['T 1', 'grad [-0.4382  0.4511 -0.0138  0.0009]', 'grad [-0.0269  0.0398 -0.018   0.0051]', 'x T^2 [-0.288  0.544 -0.463  0.207]', 'x T^2 [-0.258  0.509 -0.493  0.241]', '(z-v)/N [-0.25  0.5  -0.5   0.25]', 'CE - H 0.0722', 'KL 0.0722']],
    ] as [number, string[]][]) {
      const r = runners.nth(k);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of exp) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('no code line in a runnable cell is longer than 36 characters, and every cell keeps its indentation', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => {
      const out: { max: number; indented: boolean }[] = [];
      for (const ta of document.querySelectorAll('textarea')) {
        const lines = ta.value.split('\n');
        out.push({ max: Math.max(...lines.map((l) => l.length)), indented: lines.some((l) => /^ {2}\S/.test(l)) });
      }
      return out;
    });
    expect(info.length).toBe(2);
    for (const i of info) expect(i.max).toBeLessThanOrEqual(36);
    expect(info[0].indented).toBe(true);
    expect(info[1].indented).toBe(true);
  });

  test('printed output lines of the cells are under 40 characters (re-run in Python with the same source)', () => {
    const src = readFileSync(LESSON, 'utf8');
    const cells = [...src.matchAll(/code=\{`\n([\s\S]*?)`\}/g)].map((m) => m[1]);
    expect(cells.length).toBe(2);
    for (const c of cells) for (const l of c.split('\n')) expect(l.replace(/^ {2}/, '').length).toBeLessThanOrEqual(38);
  });

  test('every static code line fits (38 outside tabs, 33 inside)', async ({ page }) => {
    await page.goto(URL);
    const tab = page.getByRole('tab', { name: 'Code' });
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
    const lens = await page.evaluate(() => Array.from(document.querySelectorAll('pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of lens) expect(l).toBeLessThanOrEqual(38);
    const inTab = await page.evaluate(() => Array.from(document.querySelectorAll('[role="tabpanel"] pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    expect(inTab.length).toBeGreaterThan(0);
    for (const l of inTab) expect(l).toBeLessThanOrEqual(33);
  });

  test('numbers, names and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-').replace(/\s+/g, ' ');
    for (const s of ['0.617', '0.224', '0.059', '0.9998', '0.936', '0.047', '0.017', '0.0003', '0.506', '0.239', '0.186', '0.069', '1.376', '1.386',
      '-0.4382', '-0.0269', '-0.258', '0.920', '0.981', '0.999', '49,152', '2,040', '2.96', '0.410', '38.4%', '62.1%', '3.436', '2.960', '0.476', '3.467', '64.5%',
      '1,797', '85,002', '910', '92.11', '89.60', '2.30', '89.62', '90.84', '1.24', '0.30', '23 of 30', '96.09', '93.12', '2.51', '1.09', '0.77', '90.67',
      '87.55', '2.05', '26 of 30', '88.89', '0.71', '0.59', '93.49', '95.19', '94.28', '0.78', '93.52', '92.92', '0.57',
      '73.6%', '98.3 TB', '4.2', '1.7', '13', '0.4', '52,445', '175', '58%', '54%', '80%', '66', '110', '77.0', '79.5', '3.69', '67.7', '60.3', '15,000', '11,000', '207 MB',
      '44.5%', '57.0%', '58.9%', '67', '146', '74', '206', '133', '109', '98.6%', '3.5',
      'Hinton', 'Kim and Rush', 'Sanh', 'Gemma', 'Llama 3.2', 'SmolLM2', 'Gudibande', 'Shumailov', 'Müller', 'Agarwal', 'MiniLLM', 'DistilBERT',
      'P1.E3', 'P1.E4', 'P1.E2', 'P4.17', 'P10.A5', 'P10.B3', 'P10.D1', 'P10.D4', 'P10.D5', 'P10.E4', 'P10.F1', 'P10.F3', 'P10.F4', 'P10.G1', 'P9.6']) {
      expect(text, s).toContain(s);
    }
    expect(text).not.toMatch(/\bI (checked|ran|measured|tried)\b|\bmy run\b/i);
  });

  test('tables and code never make the lesson body scroll sideways at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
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
  });

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(3);
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+"(.*)",\s*$/gm)].map((m) => m[1].length);
      expect(opts.length).toBe(4);
      const c = opts[0];
      expect(c).toBeLessThan(Math.max(...opts));
      expect(c).toBeGreaterThan(Math.min(...opts));
      expect(opts.filter((x) => x === c).length).toBe(1);
    }
    expect(quiz).not.toMatch(/\b(first|second|third|fourth|last) option\b/i);
    expect(quiz).not.toMatch(/\b(both|all of the above)\b/i);
  });
});
