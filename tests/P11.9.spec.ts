import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';
import { START, NS, RES, field, path, refAt, endErrors, meanOf, maxOf, nfe, layerAt, layerJ } from '../src/widgets/electives/odeFlow';
import { XS, odeH, eulerPath, eulerEnd, augField, augState, layerAt as layerAtC } from '../src/widgets/electives/odeCross';

const URL = '/electives/neural-odes-and-continuous-models/';
const LESSON = 'src/content/lessons/electives/neural-odes-and-continuous-models/index.mdx';
const REF = JSON.parse(readFileSync('tests/data/P11.9-reference.json', 'utf8'));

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
const of = (page: Page) => page.locator('[data-testid="of-root"]');
const oc = (page: Page) => page.locator('[data-testid="oc-root"]');
const num = async (w: Locator, attr: string) => Number(await w.getAttribute(attr));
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
const r4 = (x: number) => +x.toFixed(4);
const r3 = (x: number) => +x.toFixed(3);

test.describe('P11.9 maths', () => {
  test('the TypeScript flow equals the NumPy reference (start points, ODE ends, Euler and RK4 errors)', () => {
    expect(START).toEqual(REF.start);
    START.forEach((_, i) => {
      const e = refAt(i, RES);
      expect(Math.hypot(e[0] - REF.ode_end[i][0], e[1] - REF.ode_end[i][1])).toBeLessThan(1e-9);
    });
    for (const n of NS) {
      const R = REF.flow[String(n)];
      const eu = endErrors(n, 'euler');
      const rk = endErrors(n, 'rk4');
      eu.forEach((v, i) => expect(Math.abs(v - R.euler_per_point[i])).toBeLessThan(1e-8));
      expect(Math.abs(meanOf(eu) - R.euler_mean)).toBeLessThan(1e-8);
      expect(Math.abs(maxOf(eu) - R.euler_max)).toBeLessThan(1e-8);
      expect(Math.abs(meanOf(rk) - R.rk4_mean)).toBeLessThan(1e-8);
      path(START[5], n, 'euler')[n].forEach((v, c) => expect(Math.abs(v - R.euler_end[5][c])).toBeLessThan(1e-12));
    }
    expect(REF.ode_end_512_maxdiff).toBeLessThan(1e-10);
  });

  test('numbers quoted in the text for the first widget', () => {
    expect(NS.map((n) => r3(meanOf(endErrors(n, 'euler'))))).toEqual([0.908, 0.47, 0.184, 0.09, 0.022]);
    expect(NS.map((n) => r3(maxOf(endErrors(n, 'euler'))))).toEqual([1.698, 0.615, 0.318, 0.157, 0.038]);
    expect(r3(meanOf(endErrors(2, 'rk4')))).toBe(0.019);
    expect(meanOf(endErrors(4, 'rk4'))).toBeLessThan(0.001);
    expect(r3(meanOf(endErrors(8, 'euler')))).toBe(0.09);
    expect(nfe(8, 'euler')).toBe(nfe(2, 'rk4'));
    const ode = refAt(5, RES);
    expect(START[5]).toEqual([-0.4, -0.4]);
    expect([r4(ode[0]), r4(ode[1])]).toEqual([0.5775, -0.6657]);
    const e1 = path(START[5], 1, 'euler')[1];
    expect([r3(e1[0]), r3(e1[1])]).toEqual([-0.272, -1.072]);
    expect(r4(endErrors(1, 'euler')[5])).toBe(0.9417);
    expect(r4(endErrors(4, 'euler')[5])).toBe(0.3178);
    expect(r4(endErrors(32, 'euler')[5])).toBe(0.0385);
    expect(endErrors(4, 'rk4')[5]).toBeLessThan(0.0003);
    expect(endErrors(4, 'rk4')[5]).toBeGreaterThan(0.00025);
    // errors fall roughly like 1/n: each doubling cuts the Euler error by 1.5 to 2.6
    const m = NS.map((n) => meanOf(endErrors(n, 'euler')));
    expect(m[0] / m[1]).toBeGreaterThan(1.5);
    expect(m[2] / m[3]).toBeGreaterThan(1.9);
    expect(path(START[0], 1, 'euler').flat().concat(...START.map((p) => path(p, 1, 'euler')[1])).every((v) => Math.abs(v) < 2.4)).toBe(true);
    // the field is time-dependent: omega(0) = 1, omega(1) = 2
    expect(field([1, 0], 0)).toEqual([0, 1]);
    expect(field([1, 0], 1)).toEqual([0, 2]);
    expect(field([0, 0], 0.3)).toEqual([0, 0]);
    expect([layerAt(16, 4), layerAt(15, 4), layerAt(32, 4), layerJ(3, 8)]).toEqual([2, 1, 4, 12]);
  });

  test('Euler and RK4 on dh/dt = h, and the other worked numbers, agree with the script', () => {
    const E = REF.exp;
    expect([1, 2, 4, 8].map((n) => r4(E[n].euler))).toEqual([2, 2.25, 2.4414, 2.5658]);
    expect([1, 2, 4, 8].map((n) => r4(E[n].err))).toEqual([0.7183, 0.4683, 0.2769, 0.1525]);
    expect(r4(E[1].rk4)).toBe(2.7083);
    expect([1, 2, 4, 8].map((n) => +E[n].rk4_err.toExponential(2))).toEqual([0.00995, 0.000936, 0.0000719, 0.00000498]);
    expect(r3(E[1].err / E[2].err)).toBe(1.534);
    expect(r3(E[2].err / E[4].err)).toBe(1.691);
    expect(r3(E[4].err / E[8].err)).toBe(1.816);
    expect(r4(1000 * E[1000].err)).toBe(1.3579);
    expect(r4(Math.E / 2)).toBe(1.3591);
    // adjoint example
    const A = REF.adjoint;
    expect([r4(A[4].discrete), r4(A[4].adjoint), r4(A[4].z0_rebuilt)]).toEqual([1.9531, 2.2219, 0.7725]);
    expect([r4(A[100].discrete), r4(A[100].adjoint), r4(A[100].z0_rebuilt)]).toEqual([2.678, 2.6915, 0.99]);
    expect([r4(A[1000].discrete), r4(A[1000].adjoint), r4(A[1000].z0_rebuilt)]).toEqual([2.7142, 2.7156, 0.999]);
    expect(r4(REF.adjoint_true)).toBe(2.7183);
    // trace and Hutchinson
    expect(REF.trace.vals).toEqual([10, 0, 0, 10]);
    expect(r4(REF.trace.detE)).toBe(2.7183);
    expect(REF.trace.trB).toBe(1);
    // RK45 numbers are in the Code tab; the lesson text lists them
    const src = readFileSync(LESSON, 'utf8');
    for (const line of ['1e-02   20 1.9e-02', '1e-04   38 3.6e-04', '1e-06   68 4.5e-06', '1e-08  128 3.0e-08']) expect(src).toContain(line);
  });

  test('one-dimensional models: the ODE keeps its sign, a net with a=2, n=1 flips, the augmented flow gives -x', () => {
    for (const a of [1, 2, 3, 4]) {
      expect(odeH(1, a, 1)).toBeCloseTo(REF.cross[String(a)].ode, 12);
      for (const n of [1, 2, 3, 4, 8, 32]) expect(eulerEnd(1, a, n)).toBeCloseTo(REF.cross[String(a)][String(n)], 12);
      expect(odeH(1, a, 1)).toBeGreaterThan(0);
      expect(odeH(-1, a, 1)).toBeLessThan(0);
    }
    expect([1, 2, 4].map((a) => r3(odeH(1, a, 1)))).toEqual([0.368, 0.135, 0.018]);
    expect([1, 2, 4, 8, 32].map((n) => r4(eulerEnd(1, 2, n)))).toEqual([-1, 0, 0.0625, 0.1001, 0.1268]);
    expect(eulerPath(1, 2, 1)).toEqual([1, -1]);
    expect(eulerPath(-1, 2, 1)).toEqual([-1, 1]);
    expect(r4(eulerEnd(1, 3, 1))).toBe(-2);
    expect(eulerEnd(1, 4, 2)).toBeCloseTo(1, 12);
    // order is kept for the ODE at every time and for the net when the factor is not negative
    for (const tt of [0, 0.25, 0.5, 1]) { const v = XS.map((x) => odeH(x, 2, tt)); expect(v).toEqual([...v].sort((p, q) => p - q)); }
    // the augmented field integrated with RK4 equals the closed form (half turn)
    for (const x of XS) {
      let h = x, z = 0;
      const N = 2000, d = 1 / N;
      for (let k = 0; k < N; k++) {
        const k1 = augField(h, z), k2 = augField(h + (d / 2) * k1[0], z + (d / 2) * k1[1]);
        const k3 = augField(h + (d / 2) * k2[0], z + (d / 2) * k2[1]), k4 = augField(h + d * k3[0], z + d * k3[1]);
        h += (d / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
        z += (d / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
      }
      expect(h).toBeCloseTo(-x, 8);
      expect(Math.abs(z)).toBeLessThan(1e-8);
      expect(augState(x, 1)[0]).toBeCloseTo(-x, 12);
    }
    // the two curves cross in the (t, h) plot at t = 0.5 but differ in z
    const p = augState(1, 0.5), q = augState(-1, 0.5);
    expect(p[0]).toBeCloseTo(0, 12); expect(q[0]).toBeCloseTo(0, 12);
    expect(p[1]).toBeCloseTo(1, 12); expect(q[1]).toBeCloseTo(-1, 12);
    expect([layerAtC(24, 2), layerAtC(23, 2)]).toEqual([1, 0]);
  });

  test('small exercise numbers', () => {
    expect(r4(0.75 ** 4)).toBe(0.3164);
    expect(r4(Math.exp(-1) - 0.75 ** 4)).toBe(0.0515);
    expect((-1.5) ** 4).toBeCloseTo(5.0625, 12);
    const A = [[2, 1], [-1, 3]];
    for (const [e1, e2] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      expect(e1 * (A[0][0] * e1 + A[0][1] * e2) + e2 * (A[1][0] * e1 + A[1][1] * e2)).toBe(5);
    }
    expect(r4(3 * Math.pow(0.7 ** 3, 2 / 3))).toBe(r4(3 * 0.7 ** 2));
    expect(r4(1 / (1 - 0.9))).toBe(10);
    expect(Math.round(1 / (1 - 0.99))).toBe(100);
  });
});

test.describe('P11.9 widgets', () => {
  test('the flow widget: n, method, step, scrub, selection by tap and keys, tables', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = of(page);
    await ready(w);
    expect(await num(w, 'data-n')).toBe(4);
    await expect(w).toHaveAttribute('data-method', 'euler');
    expect(await num(w, 'data-sel')).toBe(5);
    await expect(t(w, 'of-back')).toBeDisabled();
    const slider = w.locator('input[type=range]').first();
    await slider.fill('0');
    expect(await num(w, 'data-n')).toBe(1);
    expect(await num(w, 'data-err')).toBeCloseTo(meanOf(endErrors(1, 'euler')), 5);
    await expect(t(w, 'of-conv-1')).toContainText('0.908');
    await expect(t(w, 'of-conv-32')).toContainText('0.022');
    await expect(t(w, 'of-row-dist')).toContainText('0.942');
    await slider.fill('2');
    expect(await num(w, 'data-n')).toBe(4);
    await expect(w.getByTestId('of-panel')).toContainText('(−0.40, −0.40)');
    await t(w, 'of-step').click();
    expect(await num(w, 'data-j')).toBe(8);
    await t(w, 'of-step').click();
    expect(await num(w, 'data-j')).toBe(16);
    await expect(w.getByTestId('of-status')).toContainText('done 2 of 4 steps');
    await t(w, 'of-back').click();
    expect(await num(w, 'data-j')).toBe(8);
    for (let i = 0; i < 3; i++) await t(w, 'of-step').click();
    expect(await num(w, 'data-j')).toBe(32);
    await expect(t(w, 'of-step')).toBeDisabled();
    await expect(t(w, 'of-row-end')).toContainText('(0.58, −0.67)');
    await expect(t(w, 'of-row-netend')).toContainText('(0.43, −0.94)');
    await expect(t(w, 'of-row-dist')).toContainText('0.318');
    // RK4
    await t(w, 'of-rk4').click();
    await expect(t(w, 'of-rk4')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'of-euler')).toHaveAttribute('aria-pressed', 'false');
    expect(await num(w, 'data-err')).toBeCloseTo(meanOf(endErrors(4, 'rk4')), 6);
    await expect(t(w, 'of-conv-4')).toContainText('16');
    await expect(t(w, 'of-row-dist')).toContainText('0.000');
    // the time slider and reset
    await w.locator('input[type=range]').nth(1).fill('16');
    expect(await num(w, 'data-j')).toBe(16);
    await t(w, 'of-reset').click();
    expect(await num(w, 'data-j')).toBe(0);
    // selection by tap and by keys (roving tabindex)
    await t(w, 'of-pt-3').click();
    expect(await num(w, 'data-sel')).toBe(3);
    await t(w, 'of-pt-3').focus();
    await page.keyboard.press('ArrowRight');
    expect(await num(w, 'data-sel')).toBe(4);
    await expect(t(w, 'of-pt-4')).toBeFocused();
    await expect(t(w, 'of-pt-4')).toHaveAttribute('tabindex', '0');
    await expect(t(w, 'of-pt-3')).toHaveAttribute('tabindex', '-1');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    expect(await num(w, 'data-sel')).toBe(2);
    // field arrows toggle
    await t(w, 'of-field').click();
    await expect(t(w, 'of-field')).toHaveAttribute('aria-pressed', 'false');
    expect(await w.locator('line.arrow').count()).toBe(0);
    await t(w, 'of-field').click();
    expect(await w.locator('line.arrow').count()).toBeGreaterThan(40);
    expect(await w.textContent()).not.toMatch(/NaN|Infinity/);
    expect(errors).toEqual([]);
  });

  test('the flow widget: Play advances to t = 1 and Pause stops it; Lite Mode turns Play off', async ({ page }) => {
    await page.goto(URL);
    const w = of(page);
    await ready(w);
    await t(w, 'of-play').click();
    await expect(w).toHaveAttribute('data-playing', 'true');
    await expect(t(w, 'of-play')).toHaveText('Pause');
    await t(w, 'of-play').click();
    await expect(w).toHaveAttribute('data-playing', 'false');
    const j = await num(w, 'data-j');
    await page.waitForTimeout(300);
    expect(await num(w, 'data-j')).toBe(j);
    await t(w, 'of-play').click();
    await expect.poll(async () => num(w, 'data-j'), { timeout: 8000 }).toBe(32);
    await expect(w).toHaveAttribute('data-playing', 'false');
    await t(w, 'of-reset').click();
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
    await expect(t(w, 'of-play')).toBeDisabled();
    await expect(t(w, 'of-lite')).toBeVisible();
    await t(w, 'of-step').click();
    expect(await num(w, 'data-j')).toBe(8);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('the no-crossing widget: three models, sliders, Step, keyboard-usable buttons', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = oc(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-mode', 'ode');
    expect(await num(w, 'data-end')).toBeCloseTo(Math.exp(-2), 5);
    await expect(t(w, 'oc-end')).toContainText('0.135');
    await expect(t(w, 'oc-verdict')).toContainText('never meet');
    await t(w, 'oc-mode-euler').click();
    await expect(t(w, 'oc-mode-euler')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'oc-mode-ode')).toHaveAttribute('aria-pressed', 'false');
    expect(await num(w, 'data-end')).toBeCloseTo(-1, 9);
    await expect(w).toHaveAttribute('data-crossed', 'true');
    await expect(t(w, 'oc-end')).toContainText('−1.000');
    await expect(t(w, 'oc-verdict')).toContainText('cross');
    // n = 2: everything lands on 0
    const sl = w.locator('input[type=range]');
    await sl.nth(1).fill('1');
    expect(await num(w, 'data-n')).toBe(2);
    expect(await num(w, 'data-end')).toBeCloseTo(0, 9);
    await sl.nth(1).fill('3');
    expect(await num(w, 'data-end')).toBeCloseTo(0.0625, 9);
    await sl.nth(1).fill('5');
    expect(await num(w, 'data-n')).toBe(8);
    expect(await num(w, 'data-end')).toBeCloseTo(0.100113, 5);
    // zero factor: everything lands on 0 and the verdict says so
    await sl.nth(1).fill('1');
    await expect(t(w, 'oc-verdict')).toContainText('not one-to-one');
    await sl.nth(1).fill('0');
    await sl.nth(0).fill('0');
    await sl.nth(0).fill('1');
    expect(await num(w, 'data-a')).toBe(1);
    await expect(t(w, 'oc-verdict')).toContainText('not one-to-one');
    // a = 3 and n = 1
    await sl.nth(1).fill('0');
    await sl.nth(0).fill('5');
    expect(await num(w, 'data-a')).toBe(3);
    expect(await num(w, 'data-end')).toBeCloseTo(-2, 9);
    // augmented
    await t(w, 'oc-mode-aug').click();
    expect(await num(w, 'data-end')).toBeCloseTo(-1, 9);
    await expect(t(w, 'oc-verdict')).toContainText('differ in z');
    expect(await w.locator('svg.plane').count()).toBe(1);
    await t(w, 'oc-step').click();
    expect(await num(w, 'data-j')).toBe(1);
    await t(w, 'oc-back').click();
    expect(await num(w, 'data-j')).toBe(0);
    await w.locator('input[type=range]').last().fill('48');
    await expect(t(w, 'oc-step')).toBeDisabled();
    await t(w, 'oc-reset').click();
    expect(await num(w, 'data-j')).toBe(0);
    expect(await w.textContent()).not.toMatch(/NaN|Infinity/);
    expect(errors).toEqual([]);
  });

  test('the no-crossing widget: Euler steps go layer by layer, Play and Lite Mode', async ({ page }) => {
    await page.goto(URL);
    const w = oc(page);
    await ready(w);
    await t(w, 'oc-mode-euler').click();
    await w.locator('input[type=range]').nth(1).fill('3'); // n = 4
    await t(w, 'oc-step').click();
    expect(await num(w, 'data-j')).toBe(12);
    await t(w, 'oc-step').click();
    expect(await num(w, 'data-j')).toBe(24);
    await t(w, 'oc-back').click();
    expect(await num(w, 'data-j')).toBe(12);
    await t(w, 'oc-reset').click();
    await t(w, 'oc-play').click();
    await expect(w).toHaveAttribute('data-playing', 'true');
    await expect.poll(async () => num(w, 'data-j'), { timeout: 8000 }).toBe(48);
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
    await expect(t(w, 'oc-play')).toBeDisabled();
    await expect(t(w, 'oc-lite')).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('no horizontal overflow of the widgets at the phone width', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    for (const id of ['of-root', 'oc-root']) {
      const w = page.locator(`[data-testid="${id}"]`);
      await ready(w);
      expect(await wide(page, id), id).toEqual([]);
    }
    const w = of(page);
    await w.locator('input[type=range]').first().fill('0');
    await w.locator('input[type=range]').nth(1).fill('32');
    await t(w, 'of-pt-15').click();
    expect(await wide(page, 'of-root')).toEqual([]);
    const c = oc(page);
    for (const m of ['euler', 'aug']) {
      await t(c, `oc-mode-${m}`).click();
      expect(await wide(page, 'oc-root'), m).toEqual([]);
    }
  });

  test('widget updates stay within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = of(page);
    const c = oc(page);
    await ready(w);
    await ready(c);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const act = (kind: string, id: string, v?: number) => page.evaluate(async ([k, tid, x]) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      if (k === 'click') el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      else { const inp = el as HTMLInputElement; inp.value = String(x); inp.dispatchEvent(new Event('input', { bubbles: true })); }
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, [kind, id, v] as [string, string, number | undefined]);
    await w.locator('input[type=range]').nth(0).evaluate((el) => el.setAttribute('data-testid', 'of-nslider'));
    await w.locator('input[type=range]').nth(1).evaluate((el) => el.setAttribute('data-testid', 'of-tslider'));
    await c.locator('input[type=range]').last().evaluate((el) => el.setAttribute('data-testid', 'oc-tslider'));
    const ds = [
      await act('range', 'of-nslider', 4),
      await act('click', 'of-rk4'),
      await act('range', 'of-nslider', 0),
      await act('range', 'of-tslider', 20),
      await act('click', 'of-step'),
      await act('click', 'of-pt-9'),
      await act('click', 'of-field'),
      await act('click', 'oc-mode-euler'),
      await act('click', 'oc-mode-aug'),
      await act('range', 'oc-tslider', 30),
    ];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P11.9 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P11.9 cells and page', () => {
  test('the cells print what the lesson says', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    const runners = page.locator('.runner');
    for (const [i, expect_] of [[0, ['1 0.7183    9.95e-03', 'Euler err x 1000: 1.3579']], [1, ['4   2.7183 1.9531   2.2219  0.7725', '100 2.7183 2.6780   2.6915  0.9900']]] as [number, string[]][]) {
      const r = runners.nth(i);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of expect_) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('no line of a cell is longer than 36 characters or prints 40 or more', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(2);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
    const src = readFileSync(LESSON, 'utf8');
    for (const blk of src.split('expected={`').slice(1)) {
      const out = blk.split('`}')[0];
      for (const l of out.split('\n')) expect(l.length, l).toBeLessThan(40);
    }
  });

  test('the Code tab block fits (33 characters) and ends with the lines the lesson prints', () => {
    const src = readFileSync(LESSON, 'utf8');
    const tab = src.slice(src.indexOf('<Tab name="Code">'));
    const code = tab.split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
    const out = tab.split('```text')[1].split('```')[0];
    for (const l of out.split('\n')) expect(l.length, l).toBeLessThan(40);
  });

  test('quiz options: the correct option is neither the longest nor the shortest, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(3);
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+'(.*)',\s*$/gm)].map((m) => m[1].replace(/\$|\\\\/g, '').length);
      expect(opts.length).toBe(4);
      const c = opts[0];
      expect(c).toBeLessThan(Math.max(...opts));
      expect(c).toBeGreaterThan(Math.min(...opts));
    }
    expect([...quiz.matchAll(/explain: '(.*)',$/gm)].map((m) => m[1]).join(' ')).not.toMatch(/\b(first|second|third|fourth|last) (option|choice|answer)\b/i);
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
    console.log(`P11.9 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
