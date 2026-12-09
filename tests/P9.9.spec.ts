import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { qTrue, q1, q2, qMin, climb, gradient } from '../src/widgets/rl/continuousLandscape';
import { PHONE_MS } from './phone-budget';

const URL = '/rl/continuous-control-and-maximum-entropy-rl/';
const REF = JSON.parse(readFileSync('tests/data/P9.9-reference.json', 'utf8'));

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
const widget = (page: Page) => page.locator('[data-testid="cl-root"]');
const num = async (w: Locator, attr: string) => Number(await w.getAttribute(attr));

test('P9.9: the landscape functions and actor paths match the NumPy reference', () => {
  for (const [a, v] of Object.entries(REF.landscape.sample_points) as [string, any][]) {
    expect(qTrue(+a)).toBeCloseTo(v.true, 10);
    expect(q1(+a)).toBeCloseTo(v.q1, 10);
    expect(q2(+a)).toBeCloseTo(v.q2, 10);
    expect(qMin(+a)).toBeCloseTo(v.min, 10);
    expect(gradient(q1, +a)).toBeCloseTo(v.grad_q1, 6);
  }
  for (const [key, r] of Object.entries(REF.landscape.runs) as [string, any][]) {
    const path = climb(r.mode, r.a0, r.eta, r.steps);
    expect(path[path.length - 1], key).toBeCloseTo(r.final, 8);
    r.first3.forEach((x: number, i: number) => expect(path[i], `${key} step ${i}`).toBeCloseTo(x, 8));
  }
  // the numbers quoted in the lesson text
  const R = REF.landscape.runs;
  expect(R['single_from_0.4'].final).toBeCloseTo(0.769, 3);
  expect(R['single_from_0.4'].critic_value).toBeCloseTo(1.198, 3);
  expect(R['single_from_0.4'].true_value).toBeCloseTo(0.393, 3);
  expect(R['twin_from_0.4'].final).toBeCloseTo(0.528, 3);
  expect(R['exact_from_0.4'].final).toBeCloseTo(0.5, 3);
  expect(R['exact_from_-0.2'].final).toBeCloseTo(-0.55, 2);
  expect(REF.landscape.true_max).toBeCloseTo(1.0, 3);
  expect(REF.landscape.single_max).toBeGreaterThan(REF.landscape.true_max);
});

test('P9.9: the numbers in the text come from the reference script', () => {
  const x = REF.text;
  expect(x.actions_6x10).toBe(1000000);
  expect(x.actions_6x20).toBe(64000000);
  expect(x.dpg.grad_theta).toBeCloseTo(1.6, 12);
  expect(x.dpg.a_new).toBeCloseTo(0.52, 12);
  expect(x.dpg.Q_after).toBeCloseTo(-0.0064, 10);
  expect(x.td3_target.y_min).toBeCloseTo(4.73, 10);
  const L = x.lesson;
  expect([L.td3_min, L.td3_max, L.td3_mean, L.td3_nodisc].map((v: number) => +v.toFixed(2))).toEqual([2.3, 2.5, 2.4, 3.6]);
  expect(L['V_star_alpha0.5']).toBeCloseTo(2.0715, 4);
  expect(L.ex1_soft_value).toBeCloseTo(1.770, 3);
  expect(L['backup_pi0.25']).toBeCloseTo(2.5495, 4);
  expect(L['backup_pi0.5']).toBeCloseTo(2.4248, 4);
  expect(L.backup_density4).toBeCloseTo(2.0505, 4);
  expect(L.quiz_chain).toBeCloseTo(-0.06, 12);
  expect(L.ex3_grad).toBe(-2);
  expect(x.smoothing.a_tilde).toBeCloseTo(0.8, 12);
  expect(x.bandit.H_nats).toBeCloseTo(1.0397, 4);
  expect(x.bandit['opt_alpha1.0'].V).toBeCloseTo(2.4076, 4);
  expect(x.bandit['opt_alpha10.0'].V).toBeCloseTo(12.019, 3);
  expect(x.soft_backup.y).toBeCloseTo(2.5495, 4);
  expect(x.tanh.log_pi_a).toBeCloseTo(-0.0913, 4);
  expect(x.gauss_entropy.sigma_for_minus1).toBeCloseTo(0.089, 3);
});

test('P9.9: the widget climbs, flags the overestimate and the minimum removes it', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await expect(w).toHaveAttribute('data-mode', 'single');
  expect(await num(w, 'data-a')).toBeCloseTo(0.4, 6);
  await t(w, 'cl-60').click();
  expect(await num(w, 'data-a')).toBeCloseTo(REF.landscape.runs['single_from_0.4'].final, 3);
  expect(await num(w, 'data-qhat')).toBeCloseTo(REF.landscape.runs['single_from_0.4'].critic_value, 3);
  expect(await num(w, 'data-qtrue')).toBeCloseTo(REF.landscape.runs['single_from_0.4'].true_value, 3);
  await expect(t(w, 'cl-status')).toContainText('climbing an error');
  await expect(t(w, 'cl-n')).toHaveText('60');
  // the minimum of two critics
  await t(w, 'cl-mode-twin').click();
  await expect(t(w, 'cl-n')).toHaveText('0');
  await t(w, 'cl-60').click();
  expect(await num(w, 'data-a')).toBeCloseTo(REF.landscape.runs['twin_from_0.4'].final, 3);
  expect(Math.abs((await num(w, 'data-qhat')) - (await num(w, 'data-qtrue')))).toBeLessThan(0.05);
  // exact critic, two starts
  await t(w, 'cl-mode-exact').click();
  await t(w, 'cl-60').click();
  expect(await num(w, 'data-a')).toBeCloseTo(0.5, 2);
  await w.getByLabel('Starting action').fill('-0.2');
  expect(await num(w, 'data-a')).toBeCloseTo(-0.2, 6);
  await t(w, 'cl-60').click();
  expect(await num(w, 'data-a')).toBeCloseTo(-0.55, 2);
  expect(await num(w, 'data-qhat')).toBeCloseTo(1.0, 2);
  expect(errors).toEqual([]);
});

test('P9.9: keyboard, step size, noise ticks, plot click and Lite Mode', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  // keyboard: focus a mode button and press Enter; focus stays on a usable control
  await t(w, 'cl-mode-exact').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-mode', 'exact');
  await expect(t(w, 'cl-mode-exact')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'cl-step').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'cl-n')).toHaveText('1');
  // arrow keys move the start slider
  const s = w.getByLabel('Starting action');
  await s.focus();
  await page.keyboard.press('ArrowRight');
  expect(await num(w, 'data-a')).toBeCloseTo(0.45, 6);
  await expect(t(w, 'cl-n')).toHaveText('0');
  // a larger step size changes the first step
  await w.getByLabel('Step size').fill('0.2');
  await t(w, 'cl-step').click();
  const a1 = await num(w, 'data-a');
  expect(a1).toBeGreaterThan(0.5);
  // noise ticks appear when sigma > 0
  expect(await w.locator('.exp').count()).toBe(0);
  await w.getByLabel('Exploration noise').fill('0.3');
  await expect(w.locator('path.exp').first()).toBeVisible();
  expect(await w.locator('path.exp').count()).toBeGreaterThanOrEqual(8);
  // clicking the plot sets the start
  await t(w, 'cl-plot').scrollIntoViewIfNeeded();
  const box = (await t(w, 'cl-plot').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.5);
  expect(await num(w, 'data-a')).toBeLessThan(-0.3);
  // Lite Mode: nothing animates, the buttons still work
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await t(w, 'cl-10').click();
  await expect(t(w, 'cl-n')).toHaveText('10');
  expect(errors).toEqual([]);
});

test('P9.9: widget fits a 360 px phone and updates fast under 4x CPU throttling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  const sw = await w.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
  expect(sw.sw).toBeLessThanOrEqual(sw.cw + 1);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const worst = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="cl-root"]') as HTMLElement;
    const btn = (id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
    const out: Record<string, number> = {};
    for (const id of ['cl-step', 'cl-10', 'cl-60', 'cl-mode-twin', 'cl-mode-single']) {
      let worstMs = 0;
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        btn(id).click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        worstMs = Math.max(worstMs, performance.now() - t0);
      }
      out[id] = worstMs;
    }
    return out;
  });
  console.log('P9.9 in-page update time (click to second frame) at 4x throttle:', JSON.stringify(worst));
  for (const v of Object.values(worst)) expect(v).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('P9.9: the Python cell gives the output shown on the page', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide and NumPy from a CDN; set NETWORK_TESTS=1 to run.');
  test.setTimeout(300_000);
  await page.goto(URL);
  const r = page.locator('[data-testid="rl-runner"]');
  await expect(r).toHaveCount(1);
  await ready(r);
  const expected = ((await r.locator('.expected-out').textContent()) ?? '').trim();
  expect(expected).toBe(REF.cell.output.trim());
  const t0 = Date.now();
  await r.getByRole('button', { name: /Run/ }).click();
  await expect(r.locator('.runner-out')).toContainText(expected.split('\n')[0], { timeout: 180_000 });
  await expect(r.getByRole('button', { name: /Run/ })).toBeEnabled({ timeout: 180_000 });
  const got = ((await r.locator('.runner-out').textContent()) ?? '').trim();
  console.log(`P9.9 cell ran in ${Date.now() - t0} ms`);
  expect(got).toBe(expected);
});

test('P9.9: the promises of the other lessons are on the page', async ({ page }) => {
  await page.goto(URL);
  const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['DDPG', 'TD3', 'SAC', 'deterministic policy gradient', 'joint torque', 'entropy', 'off-policy', 'reparameterisation', 'tanh', 'P9.5', 'P9.6', 'P9.7', 'P8.3']) expect(text).toContain(s);
  await expect(page.locator('details summary', { hasText: 'tanh' }).first()).toBeAttached();
});
