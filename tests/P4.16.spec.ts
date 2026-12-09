import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/neural-networks/vanishing-and-exploding-gradients/';
// NumPy reference of the widget's stack (tests/data/P4.16-reference.py).
const EXP = JSON.parse(readFileSync('tests/data/P4.16-expected.json', 'utf8'));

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
async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="gf-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const bars = (w: Locator) => w.getAttribute('data-bars').then((s) => JSON.parse(s!) as number[]);
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1e-12, 1e-6 * Math.abs(b));
async function setRange(w: Locator, label: string, v: number) {
  const input = w.getByRole('slider', { name: label });
  await input.evaluate((el, val) => {
    const i = el as HTMLInputElement;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    set.call(i, String(val));
    i.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
}

test('P4.16: bars match the NumPy reference for activations, depths, scales, skip and seeds', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  let checked = 0;
  for (const key of Object.keys(EXP)) {
    const [act, depth, gain, skip, seed] = key.split(':');
    if (Number(seed) === 2 && Number(gain) !== 1 && Number(gain) !== 3) continue; // keep the run short; seed 2 spot checks
    await t(w, `gf-act-${act}`).click();
    await setRange(w, 'Depth (layers)', Number(depth));
    await setRange(w, 'Weight scale', Number(gain));
    const wantSkip = skip === '1';
    if ((await t(w, 'gf-skip').getAttribute('aria-pressed')) !== String(wantSkip)) await t(w, 'gf-skip').click();
    while (Number(await w.getAttribute('data-seed')) !== Number(seed)) await t(w, 'gf-reseed').click();
    const b = await bars(w);
    const ref: number[] = EXP[key];
    expect(b.length, key).toBe(ref.length);
    for (let l = 0; l < ref.length; l++) expect(near(b[l], ref[l]), `${key} layer ${l + 1}: ${b[l]} vs ${ref[l]}`).toBe(true);
    checked++;
  }
  expect(checked).toBeGreaterThan(80);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P4.16: the numbers quoted in the lesson come from the widget', async ({ page }) => {
  const w = await open(page);
  // default: sigmoid, 20 layers, scale 1, seed 1
  const b = await bars(w);
  expect(Math.abs(b[19] - 0.237)).toBeLessThan(0.0005);
  expect(Math.abs(b[0] / 1.72e-13 - 1)).toBeLessThan(0.01);
  expect(Math.abs(b[0] / b[19] / 7.24e-13 - 1)).toBeLessThan(0.01);
  expect(await t(w, 'gf-per').innerText()).toBe('×0.23');
  // five seeds: ratio between 3e-13 and 1.5e-12
  for (let s = 1; s <= 5; s++) {
    const r = await bars(w);
    expect(r[0] / r[19]).toBeGreaterThan(3e-13);
    expect(r[0] / r[19]).toBeLessThan(1.6e-12);
    await t(w, 'gf-reseed').click();
  }
  await setRange(w, 'Depth (layers)', 30);
  let r = await bars(w);
  expect(Math.abs(r[0] / r[29] / 1.66e-19 - 1)).toBeLessThan(0.01);
  // skip connections on sigmoid, 30 layers: ratio 10
  await t(w, 'gf-skip').click();
  r = await bars(w);
  expect(Math.abs(r[0] / r[29] - 10.1)).toBeLessThan(0.1);
  await t(w, 'gf-skip').click();
  // ReLU 30 layers: scale 1.4 gives 0.39, scale 3 gives 1.6e9
  await t(w, 'gf-act-relu').click();
  await setRange(w, 'Weight scale', 1.4);
  r = await bars(w);
  expect(Math.abs(r[0] / r[29] - 0.392)).toBeLessThan(0.005);
  await setRange(w, 'Weight scale', 3);
  r = await bars(w);
  expect(Math.abs(r[0] / r[29] / 1.56e9 - 1)).toBeLessThan(0.01);
  // clipping with c = 1: total 1.06e9, factor 9.4e-10, ratio unchanged
  await t(w, 'gf-clip').click();
  await expect(t(w, 'gf-norm')).toHaveText(/1\.06e9/);
  await expect(t(w, 'gf-fac')).toHaveText(/9\.44e−10/);
  expect(await t(w, 'gf-first').innerText()).toBe('0.897');
  await expect(t(w, 'gf-last')).toHaveText(/5\.7[56]e−10/);
  await expect(t(w, 'gf-ratio')).toHaveText(/1\.56e9/);
  // sigmoid default with clipping on: nothing changes (norm below c)
  await t(w, 'gf-act-sigmoid').click();
  await setRange(w, 'Depth (layers)', 20);
  await setRange(w, 'Weight scale', 1);
  await expect(t(w, 'gf-fac')).toHaveText('1');
  await expect(w).toHaveAttribute('data-factor', '1');
});

test('P4.16: play, step and show-all; keyboard; Lite Mode shows the final bars at once', async ({ page }) => {
  const w = await open(page);
  await t(w, 'gf-step').click();
  await expect(w).toHaveAttribute('data-revealed', '1');
  await t(w, 'gf-step').click();
  await expect(w).toHaveAttribute('data-revealed', '2');
  await expect(t(w, 'gf-first')).toHaveText('…');
  await t(w, 'gf-all').click();
  await expect(w).toHaveAttribute('data-revealed', 'all');
  await t(w, 'gf-play').click();
  await expect(w).toHaveAttribute('data-revealed', /^[0-9]+$/);
  await expect(w).toHaveAttribute('data-revealed', 'all', { timeout: 6000 });
  // a control change during playback shows the full result again
  await t(w, 'gf-play').click();
  await t(w, 'gf-act-tanh').click();
  await expect(w).toHaveAttribute('data-revealed', 'all');
  // keyboard: Tab to a toggle and press Space
  await t(w, 'gf-skip').focus();
  await page.keyboard.press('Space');
  await expect(t(w, 'gf-skip')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'gf-skip')).toBeFocused();
  // threshold buttons are disabled until clipping is on
  await expect(t(w, 'gf-c-10')).toBeDisabled();
  await t(w, 'gf-clip').click();
  await expect(t(w, 'gf-c-10')).toBeEnabled();
  await t(w, 'gf-c-10').click();
  await expect(w).toHaveAttribute('data-clip-c', '10');
  // Lite Mode
  await page.evaluate(() => {
    document.documentElement.dataset.lite = 'true';
    window.dispatchEvent(new Event('lml-lite-change'));
  });
  await t(w, 'gf-play').click();
  await expect(w).toHaveAttribute('data-revealed', 'all');
});

test('P4.16: widget fits a 360 px phone and shows no NaN, and the update is fast', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const errors = watchErrors(page);
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const ms = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="gf-root"]')!;
    const btn = root.querySelector('[data-testid="gf-act-relu"]') as HTMLButtonElement;
    const t0 = performance.now();
    btn.click();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    return performance.now() - t0;
  });
  expect(ms).toBeLessThan(PHONE_MS);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P4.16: an update stays under 300 ms with the CPU slowed 4x at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const click = (tid: string) => page.evaluate(async (id) => {
    const btn = document.querySelector(`[data-testid="${id}"]`) as HTMLElement;
    const t0 = performance.now();
    btn.click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t0;
  }, tid);
  const times: number[] = [];
  for (const id of ['gf-act-relu', 'gf-skip', 'gf-act-tanh', 'gf-reseed', 'gf-clip']) times.push(await click(id));
  await setRange(w, 'Depth (layers)', 30); // the deepest stack is the slowest case
  times.push(await click('gf-act-sigmoid'));
  console.log('update times at 4x CPU slowdown (ms):', times.map((v) => Math.round(v)).join(', '));
  expect(Math.max(...times)).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('P4.16: light and dark themes both draw the bars in the gradient colour', async ({ page }) => {
  for (const theme of ['light', 'dark']) {
    await page.addInitScript((th) => { try { localStorage.setItem('lml-theme', th); } catch { /* ignore */ } }, theme);
    await page.goto(URL);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const w = page.locator('[data-testid="gf-root"]');
    await ready(w);
    const fill = await w.locator('rect.bar').first().evaluate((el) => getComputedStyle(el).fill);
    const grad = await w.evaluate((el) => {
      const p = document.createElement('i');
      p.style.color = getComputedStyle(el).getPropertyValue('--c-grad');
      document.body.append(p);
      const c = getComputedStyle(p).color;
      p.remove();
      return c;
    });
    expect(fill).toBe(grad);
  }
});
