import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/neural-networks/activation-functions/';
// NumPy reference: values and slopes, and the tiny network trained with the same seeds (see lesson-plans/P4.4.md).
const EXP = JSON.parse(readFileSync('tests/data/P4.4-expected.json', 'utf8'));
const ACTS = ['step', 'sigmoid', 'tanh', 'relu', 'leaky', 'softplus', 'elu', 'gelu', 'silu'];

/** Scroll a widget into view and wait until its JavaScript has loaded (Astro removes `ssr` from the island). */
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

async function open(page: Page, id: 'ac-root' | 'tn-root') {
  await page.goto(URL);
  const w = page.locator(`[data-testid="${id}"]`);
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const J = (w: Locator, attr: string) => w.getAttribute(attr).then((s) => JSON.parse(s!));
const near = (a: number, b: number, rel = 1e-6, abs = 1e-10) => Math.abs(a - b) <= Math.max(abs, rel * Math.abs(b));

test('P4.4: every curve and slope matches the NumPy reference at seven values of z', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'ac-root');
  const slider = w.getByRole('slider', { name: /z \(the input/ });
  for (const id of ACTS) {
    if ((await t(w, `ac-btn-${id}`).getAttribute('aria-pressed')) !== 'true') await t(w, `ac-btn-${id}`).click();
    for (const [i, z] of EXP.zs.entries()) {
      await slider.fill(String(z));
      await expect(w).toHaveAttribute('data-z', String(z));
      const rows: [string, number, number][] = await J(w, 'data-values');
      const row = rows.find((r) => r[0] === id)!;
      expect(near(row[1], EXP[id].f[i]), `${id} f(${z}) = ${row[1]} vs ${EXP[id].f[i]}`).toBe(true);
      expect(near(row[2], EXP[id].d[i]), `${id} f'(${z}) = ${row[2]} vs ${EXP[id].d[i]}`).toBe(true);
    }
  }
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P4.4: toggles use aria-pressed, show at most three, never go empty, and keyboard works', async ({ page }) => {
  const w = await open(page, 'ac-root');
  const pressed = async () => (await w.locator('button[aria-pressed="true"]').allInnerTexts());
  expect(await pressed()).toEqual(['Sigmoid', 'ReLU']);
  await t(w, 'ac-btn-tanh').focus();
  await page.keyboard.press('Enter');
  expect(await pressed()).toEqual(['Sigmoid', 'tanh', 'ReLU']);
  await t(w, 'ac-btn-gelu').click();
  expect(await pressed()).toEqual(['tanh', 'ReLU', 'GELU']);
  await t(w, 'ac-btn-tanh').click();
  await t(w, 'ac-btn-relu').click();
  expect(await pressed()).toEqual(['GELU']);
  await t(w, 'ac-btn-gelu').click(); // the last one cannot be switched off
  expect(await pressed()).toEqual(['GELU']);
  const slider = w.getByRole('slider', { name: /z \(the input/ });
  await slider.focus();
  await slider.fill('0');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-z', '0.05');
});

test('P4.4: the numbers quoted in the lesson (slopes and the corner convention)', async ({ page }) => {
  const w = await open(page, 'ac-root');
  const slider = w.getByRole('slider', { name: /z \(the input/ });
  for (const id of ['tanh', 'relu', 'leaky']) if ((await t(w, `ac-btn-${id}`).getAttribute('aria-pressed')) !== 'true') await t(w, `ac-btn-${id}`).click();
  await slider.fill('0');
  const rows: [string, number, number][] = await J(w, 'data-values');
  const by = Object.fromEntries(rows.map((r) => [r[0], r]));
  expect(by.tanh[2]).toBe(1);
  expect(by.relu[2]).toBe(0); // PyTorch: slope 0 at exactly 0
  expect(by.leaky[2]).toBe(0.01);
  expect(await w.innerText()).toContain('convention PyTorch uses');
});

test('P4.4: the tiny network reproduces the NumPy training run for all nine activations', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'tn-root');
  const slider = w.getByRole('slider', { name: /Training steps/ });
  for (const id of ACTS) {
    await t(w, `tn-btn-${id}`).click();
    await expect(w).toHaveAttribute('data-act', id);
    await slider.fill('500');
    const losses: number[] = await J(w, 'data-losses');
    expect(losses).toHaveLength(51);
    losses.forEach((l, i) => expect(near(l, EXP[id].losses[i], 1e-6, 1e-9), `${id} loss at step ${i * 10}: ${l} vs ${EXP[id].losses[i]}`).toBe(true));
    for (const s of [0, 100, 500]) {
      await slider.fill(String(s));
      await expect(w).toHaveAttribute('data-steps', String(s));
      expect(Math.round(+(await w.getAttribute('data-acc'))! * 80)).toBe(EXP[id].correct[String(s)]);
    }
    const deep: number[] = await J(w, 'data-deep');
    expect(deep).toHaveLength(7);
    deep.forEach((g, i) => expect(near(g, EXP[id].deep[i], 1e-6, 1e-15), `${id} deep layer ${i + 1}: ${g} vs ${EXP[id].deep[i]}`).toBe(true));
  }
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P4.4: the tiny-network numbers quoted in the lesson', async ({ page }) => {
  const w = await open(page, 'tn-root');
  const slider = w.getByRole('slider', { name: /Training steps/ });
  await t(w, 'tn-btn-step').click();
  await slider.fill('500');
  await expect(t(w, 'tn-loss')).toHaveText('0.666');
  await expect(t(w, 'tn-acc')).toHaveText('45');
  expect((await J(w, 'data-deep')).slice(0, 6)).toEqual([0, 0, 0, 0, 0, 0]);
  await expect(t(w, 'tn-ratio')).toContainText('exactly 0');
  await t(w, 'tn-btn-sigmoid').click();
  await expect(t(w, 'tn-loss')).toHaveText('0.384');
  await expect(t(w, 'tn-acc')).toHaveText('72');
  await expect(t(w, 'tn-ratio')).toContainText(/46,7\d\d times/);
  await slider.fill('200');
  await expect(t(w, 'tn-loss')).toHaveText('0.684');
  await t(w, 'tn-btn-softplus').click();
  await slider.fill('50');
  await expect(t(w, 'tn-loss')).toHaveText('0.974');
  await t(w, 'tn-btn-relu').click();
  await slider.fill('500');
  await expect(t(w, 'tn-ratio')).toContainText('1.5 times');
});

test('P4.4: Play advances the training, and Lite Mode jumps to the last step', async ({ page }) => {
  const w = await open(page, 'tn-root');
  const slider = w.getByRole('slider', { name: /Training steps/ });
  await slider.fill('0');
  await t(w, 'tn-play').click();
  await expect(w).toHaveAttribute('data-steps', '500', { timeout: 10000 });
  const page2 = await page.context().newPage();
  await page2.addInitScript(() => { try { localStorage.setItem('lml-lite', 'on'); } catch { /* ignore */ } });
  await page2.goto(URL);
  const w2 = page2.locator('[data-testid="tn-root"]');
  await ready(w2);
  await expect(page2.locator('html')).toHaveAttribute('data-lite', 'true');
  await w2.getByRole('slider', { name: /Training steps/ }).fill('0');
  await w2.locator('[data-testid="tn-play"]').click();
  await expect(w2).toHaveAttribute('data-steps', '500', { timeout: 1500 });
  await w2.locator('[data-testid="tn-btn-gelu"]').click(); // Lite Mode still trains a new activation, only without animation
  await expect(w2).toHaveAttribute('data-act', 'gelu', { timeout: 5000 });
  await w2.getByRole('slider', { name: /Training steps/ }).fill('500');
  await expect(w2.locator('[data-testid="tn-acc"]')).toHaveText('80');
  await page2.close();
});

test('P4.4: 360 px layout, keyboard on the activation buttons, and a new activation is quick under 4x CPU throttling', async ({ page }) => {
  const w = await open(page, 'tn-root');
  expect(await w.evaluate((root) => root.scrollWidth - root.clientWidth)).toBeLessThanOrEqual(1);
  const w1 = page.locator('[data-testid="ac-root"]');
  await ready(w1);
  expect(await w1.evaluate((root) => root.scrollWidth - root.clientWidth)).toBeLessThanOrEqual(1);
  await t(w, 'tn-btn-tanh').focus();
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-act', 'tanh');
  await expect(t(w, 'tn-btn-tanh')).toBeFocused();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const r = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="tn-root"]')!;
    const btn = root.querySelector('[data-testid="tn-btn-gelu"]') as HTMLButtonElement;
    const longest: number[] = [];
    const po = new PerformanceObserver((l) => l.getEntries().forEach((e) => longest.push(e.duration)));
    po.observe({ entryTypes: ['longtask'] });
    const t0 = performance.now();
    btn.click();
    while (root.getAttribute('data-act') !== 'gelu') await new Promise((res) => setTimeout(res, 0));
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    const total = performance.now() - t0;
    await new Promise((res) => setTimeout(res, 100));
    po.disconnect();
    return { total, longest: Math.max(0, ...longest) };
  });
  console.log(`P4.4 new activation under 4x throttling: ${Math.round(r.total)} ms in all, longest single task ${Math.round(r.longest)} ms`);
  expect(r.longest).toBeLessThan(PHONE_MS);
  expect(r.total).toBeLessThan(1500);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('P4.4: the lesson page has its tables, widgets and no raw math', async ({ page }) => {
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Activation functions');
  expect(await page.locator('table').count()).toBeGreaterThanOrEqual(5);
  const text = await page.locator('main').innerText();
  expect(text).not.toMatch(/\$[^$\n]{1,40}\$/);
  // no table is wider than its box (on a 360 px phone a wide table would scroll sideways and hide its right-hand columns)
  const wide = await page.locator('main table').evaluateAll((ts) => ts.map((t) => { const box = t.parentElement!; return { over: Math.max(t.scrollWidth, box.scrollWidth) - box.clientWidth, head: (t.querySelector('th')?.textContent ?? '') }; }).filter((x) => x.over > 1));
  expect(wide).toEqual([]);
});
