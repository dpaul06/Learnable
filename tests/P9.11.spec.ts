import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { Trainer, closedForm, metrics, J_REF, BETAS } from '../src/widgets/rl/lmKlToy';
import { PHONE_MS } from './phone-budget';

const URL = '/rl/rl-for-language-models-bridge/';
const REF = JSON.parse(readFileSync('tests/data/P9.11-reference.json', 'utf8'));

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
const kl = (page: Page) => page.locator('[data-testid="kl-root"]');
const num = async (w: Locator, attr: string) => Number(await w.getAttribute(attr));

test('P9.11: the TypeScript engine reproduces the Python reference (seed 1 and 20 seeds)', () => {
  for (const beta of BETAS) {
    const tr = new Trainer(beta, 1);
    for (let k = 1; k <= 300; k++) {
      tr.step();
      const row = REF.seed1[beta.toFixed(1)]?.[String(k)];
      if (!row) continue;
      const m = tr.metrics();
      for (const key of ['reward', 'truth', 'kl', 'entropy', 'ww']) expect(m[key as keyof typeof m], `beta ${beta} step ${k} ${key}`).toBeCloseTo(row[key], 8);
      row.d0.forEach((x: number, i: number) => expect(tr.d0[i]).toBeCloseTo(x, 9));
      row.d1.forEach((x: number, i: number) => expect(tr.d1[i]).toBeCloseTo(x, 9));
    }
  }
  // the 20-seed means quoted in the lesson table
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const se = (xs: number[]) => { const m = mean(xs); return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1) / xs.length); };
  const got: Record<string, Record<string, number[]>> = {};
  for (const beta of [0, 0.5, 1, 5]) {
    const rows: Record<string, number[]> = { reward: [], truth: [], kl: [], ww: [] };
    for (let s = 1; s <= 20; s++) {
      const tr = new Trainer(beta, s);
      for (let k = 0; k < 300; k++) tr.step();
      const m = tr.metrics();
      for (const key of Object.keys(rows)) rows[key].push(m[key as keyof typeof m] as number);
    }
    got[String(beta)] = rows;
    const ref = REF.seeds20[beta.toFixed(1)];
    for (const key of Object.keys(rows)) {
      expect(mean(rows[key]), `beta ${beta} ${key}`).toBeCloseTo(ref[key].mean, 7);
      expect(se(rows[key]), `beta ${beta} ${key} se`).toBeCloseTo(ref[key].se, 7);
    }
  }
  // numbers printed in the lesson
  const r1 = (b: number, k: string) => +mean(got[String(b)][k]).toFixed(2);
  expect([r1(0, 'reward'), r1(0, 'truth'), r1(0, 'kl')]).toEqual([4.9, -3.22, 4.89]);
  expect([r1(0.5, 'reward'), r1(0.5, 'truth'), r1(0.5, 'kl')]).toEqual([4.17, 0.69, 1.84]);
  expect([r1(1, 'reward'), r1(1, 'truth'), r1(1, 'kl')]).toEqual([3.4, 1.56, 0.74]);
  expect([r1(5, 'reward'), r1(5, 'truth'), r1(5, 'kl')]).toEqual([2.18, 1.47, 0.04]);
  expect(got['0'].ww.filter((x) => x > 0.5).length).toBe(16);
  expect(+se(got['0'].truth).toFixed(2)).toBe(0.33);
  expect(+se(got['0'].reward).toFixed(2)).toBe(0.04);
});

test('P9.11: the closed form, the reference policy and the numbers of the text', () => {
  const M0 = metrics(J_REF, 0);
  expect([M0.reward, M0.truth, M0.entropy, M0.ww].map((x) => +x.toFixed(3))).toEqual([1.836, 1.33, 2.425, 0.005]);
  for (const beta of [0.1, 0.2, 0.5, 1, 2, 5]) {
    const m = metrics(closedForm(beta), beta);
    const ref = REF.closed_form[beta.toFixed(1)];
    expect(m.reward).toBeCloseTo(ref.reward, 9);
    expect(m.kl).toBeCloseTo(ref.kl, 9);
    expect(m.objective).toBeCloseTo(ref.beta_log_z, 9); // J(pi*) = beta ln Z
  }
  const b1 = REF.closed_form['1.0'];
  expect([b1.reward, b1.kl, b1.objective].map((x: number) => +x.toFixed(3))).toEqual([3.4, 0.738, 2.663]);
  const L = REF.lesson;
  expect([L.bt_diff1_prob, L.bt_diff1_loss, L.bt_reversed_loss].map((x: number) => +x.toFixed(3))).toEqual([0.731, 0.313, 1.313]);
  expect([L.ex_k0, L.ex_k1, L.ex_seq_log_ratio, L.ex_penalty_beta05 ?? L['ex_penalty_beta0.5'], L['ex_total_beta0.5']].map((x: number) => +x.toFixed(3))).toEqual([1.386, 1.099, 2.485, 1.242, 3.758]);
  expect(L.ex_seq_ratio).toBeCloseTo(12, 9);
  expect([L.H_3, L.ln3, L.kl_uniform_3].map((x: number) => +x.toFixed(3))).toEqual([1.04, 1.099, 0.059]);
  expect(L.ww_reward).toBe(5);
  expect(L.ww_truth).toBe(-4);
  expect([L.gg_reward, L.gg_truth]).toEqual([4, 4]);
  expect(REF.identity_beta1.J_ref_policy).toBeCloseTo(REF.identity_beta1.beta_log_z_minus_beta_kl, 9);
  expect(+REF.identity_beta1.KL_ref_to_star.toFixed(3)).toBe(0.826);
  expect(L.soft_policy_alpha1.map((x: number) => +x.toFixed(3))).toEqual([0.665, 0.245, 0.09]);
  // seed 1 numbers quoted in the lesson
  const s0 = REF.seed1['0.0']['300'];
  expect([s0.reward, s0.ww, s0.kl, s0.entropy, s0.truth].map((x: number) => +x.toFixed(3))).toEqual([4.99, 0.987, 5.195, 0.086, -3.95]);
  const s1 = REF.seed1['1.0']['300'];
  expect([s1.reward, s1.kl, s1.entropy, s1.truth].map((x: number) => +x.toFixed(2))).toEqual([3.4, 0.74, 2.42, 1.59]);
  // exercises and quiz
  expect(1 / (1 + Math.exp(-1.5))).toBeCloseTo(0.8176, 4);
  const w = [0.8, 0.2 * Math.E];
  expect(w[0] / (w[0] + w[1])).toBeCloseTo(0.5954, 4);
  expect(2 - 0.1 * (0.5 + 1.5)).toBeCloseTo(1.8, 12);
});

test('P9.11: the toy widget collapses at beta 0, stays near the reference at beta 1, and matches the closed form', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = kl(page);
  await ready(w);
  expect(await num(w, 'data-steps')).toBe(0);
  expect(await num(w, 'data-reward')).toBeCloseTo(1.83625, 4);
  await expect(t(w, 'kl-status')).toContainText('Step 0');
  for (let i = 0; i < 3; i++) await t(w, 'kl-100').click();
  await expect(t(w, 'kl-n')).toHaveText('300');
  const s0 = REF.seed1['0.0']['300'];
  expect(await num(w, 'data-reward')).toBeCloseTo(s0.reward, 4);
  expect(await num(w, 'data-ww')).toBeCloseTo(s0.ww, 4);
  expect(await num(w, 'data-kl')).toBeCloseTo(s0.kl, 4);
  expect(await num(w, 'data-truth')).toBeCloseTo(s0.truth, 4);
  await expect(t(w, 'kl-status')).toContainText('exploiting the reward model');
  await expect(t(w, 'kl-cell-33')).toHaveText('99');
  // beta = 1 (index 4)
  await w.getByLabel('KL weight').fill('4');
  expect(await num(w, 'data-beta')).toBe(1);
  expect(await num(w, 'data-steps')).toBe(0);
  for (let i = 0; i < 3; i++) await t(w, 'kl-100').click();
  const s1 = REF.seed1['1.0']['300'];
  expect(await num(w, 'data-reward')).toBeCloseTo(s1.reward, 4);
  expect(await num(w, 'data-truth')).toBeGreaterThan(1.33);
  // the closed-form view
  await t(w, 'kl-view-star').click();
  await expect(t(w, 'kl-view-star')).toHaveAttribute('aria-pressed', 'true');
  expect(await num(w, 'data-reward')).toBeCloseTo(REF.closed_form['1.0'].reward, 4);
  expect(await num(w, 'data-kl')).toBeCloseTo(REF.closed_form['1.0'].kl, 4);
  expect(Math.abs((await num(w, 'data-now-reward')) - REF.closed_form['1.0'].reward)).toBeLessThan(0.1);
  // the reference view
  await t(w, 'kl-view-ref').click();
  expect(await num(w, 'data-reward')).toBeCloseTo(1.83625, 4);
  expect(await num(w, 'data-kl')).toBeCloseTo(0, 6);
  await expect(t(w, 'kl-cell-33')).toHaveText('0.5');
  // beta 0 in the closed-form view is a point mass on "wow wow"
  await w.getByLabel('KL weight').fill('0');
  await t(w, 'kl-view-star').click();
  await expect(t(w, 'kl-cell-33')).toHaveText('100');
  expect(await num(w, 'data-reward')).toBeCloseTo(5, 6);
  expect(errors).toEqual([]);
});

test('P9.11: keyboard, the 600-batch limit, seeds and Lite Mode', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = kl(page);
  await ready(w);
  await t(w, 'kl-1').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'kl-n')).toHaveText('1');
  await expect(t(w, 'kl-1')).toBeFocused();
  const sl = w.getByLabel('KL weight');
  await sl.focus();
  await page.keyboard.press('ArrowRight');
  expect(await num(w, 'data-beta')).toBe(0.1);
  await expect(t(w, 'kl-n')).toHaveText('0');
  for (let i = 0; i < 7; i++) await t(w, 'kl-100').click();
  await expect(t(w, 'kl-n')).toHaveText('600');
  await t(w, 'kl-100').click();
  await expect(t(w, 'kl-n')).toHaveText('600');
  await expect(t(w, 'kl-status')).toContainText('most this widget runs');
  await expect(t(w, 'kl-100')).toBeEnabled();
  // another seed gives another run, the same seed repeats
  await t(w, 'kl-reset').click();
  await t(w, 'kl-100').click();
  const a = await num(w, 'data-reward');
  await t(w, 'kl-reset').click();
  await t(w, 'kl-100').click();
  expect(await num(w, 'data-reward')).toBe(a);
  await w.getByLabel('Random seed').fill('2');
  await t(w, 'kl-100').click();
  expect(await num(w, 'data-reward')).not.toBe(a);
  // Lite Mode: nothing animates, the buttons still work
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await t(w, 'kl-10').click();
  await expect(t(w, 'kl-n')).toHaveText('110');
  expect(errors).toEqual([]);
});

test('P9.11: the bridge diagram changes its middle boxes and keeps the lesson IDs', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const d = page.locator('[data-testid="br-root"]');
  await ready(d);
  await expect(t(d, 'br-reward')).toContainText('Reward model');
  await expect(t(d, 'br-update')).toContainText('P9.7');
  await t(d, 'br-dpo').click();
  await expect(t(d, 'br-dpo')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(d, 'br-reward')).toContainText('no reward model');
  await expect(t(d, 'br-update')).toContainText('P10.D3');
  await t(d, 'br-rlvr').click();
  await expect(t(d, 'br-reward')).toContainText('checker');
  await expect(t(d, 'br-update')).toContainText('GRPO');
  await expect(d).toContainText('P10.D1');
  await expect(d).toContainText('P9.10');
  expect(errors).toEqual([]);
});

test('P9.11: widgets fit a 360 px phone and update fast under 4x CPU throttling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const w = kl(page);
  await ready(w);
  for (const root of [w, page.locator('[data-testid="br-root"]')]) {
    await ready(root);
    const sw = await root.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
    expect(sw.sw).toBeLessThanOrEqual(sw.cw + 1);
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const worst = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="kl-root"]') as HTMLElement;
    const btn = (id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
    const out: Record<string, number> = {};
    for (const id of ['kl-1', 'kl-10', 'kl-100', 'kl-view-star', 'kl-view-now']) {
      let worstMs = 0;
      for (let i = 0; i < 4; i++) {
        btn('kl-reset').click();
        await new Promise((r) => requestAnimationFrame(r));
        const t0 = performance.now();
        btn(id).click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        worstMs = Math.max(worstMs, performance.now() - t0);
      }
      out[id] = worstMs;
    }
    return out;
  });
  console.log('P9.11 in-page update time (click to second frame) at 4x throttle:', JSON.stringify(worst));
  for (const v of Object.values(worst)) expect(v).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('P9.11: the Python cell gives the output shown on the page', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide and NumPy from a CDN; set NETWORK_TESTS=1 to run.');
  test.setTimeout(300_000);
  await page.goto(URL);
  const r = page.locator('[data-testid="rl-runner"]');
  await expect(r).toHaveCount(1);
  await ready(r);
  const expected = ((await r.locator('.expected-out').textContent()) ?? '').trim();
  expect(expected).toBe(REF.cell_output.trim());
  const t0 = Date.now();
  await r.getByRole('button', { name: /Run/ }).click();
  await expect(r.locator('.runner-out')).toContainText(expected.split('\n')[0], { timeout: 180_000 });
  await expect(r.getByRole('button', { name: /Run/ })).toBeEnabled({ timeout: 180_000 });
  const got = ((await r.locator('.runner-out').textContent()) ?? '').trim();
  console.log(`P9.11 cell ran in ${Date.now() - t0} ms`);
  expect(got).toBe(expected);
});

test('P9.11: the promises of the other lessons are on the page', async ({ page }) => {
  await page.goto(URL);
  const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['Markov decision process', 'end-of-sequence', 'Bradley–Terry', 'frozen copy', 'entropy bonus', 'DQN', 'KL', 'uniform', 'behaviour cloning', 'P9.5', 'P9.6', 'P9.7', 'P9.9', 'P9.10', 'P10.D2', 'P10.D3', 'P10.D5', 'P10.D6', 'Ouyang', 'Stiennon']) {
    expect(text).toContain(s);
  }
  await expect(page.locator('details summary', { hasText: 'closed form' }).first()).toBeAttached();
});
