import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/neural-networks/residual-connections/';
// NumPy reference of the widget's stack (tests/data/P4.20-reference.py).
const EXP = JSON.parse(readFileSync('tests/data/P4.20-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="rf-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const bars = (w: Locator) => w.getAttribute('data-bars').then((s) => JSON.parse(s!) as number[]);
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1e-12, 1e-8 * Math.abs(b));
async function setRange(w: Locator, label: string, v: number) {
  const input = w.getByRole('slider', { name: label });
  await input.evaluate((el, val) => {
    const i = el as HTMLInputElement;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    set.call(i, String(val));
    i.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
}
async function setToggle(w: Locator, id: string, want: boolean) {
  if ((await t(w, id).getAttribute('aria-pressed')) !== String(want)) await t(w, id).click();
}
async function setSeed(w: Locator, seed: number) {
  while (Number(await w.getAttribute('data-seed')) !== seed) await t(w, 'rf-reseed').click();
}
async function setLr(w: Locator, lr: number) {
  await t(w, `rf-lr-${lr}`).click();
}
async function trainDone(w: Locator) {
  await expect(w).toHaveAttribute('data-training', 'false', { timeout: 60000 });
}

test('P4.20: gradient lengths match the NumPy reference for skips, zero-init, branch scale, depths, scales and seeds', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  let checked = 0;
  for (const key of Object.keys(EXP.bars)) {
    const [seed, L, g, skip, zero, bs] = key.split(':');
    if (Number(seed) === 2 && Number(g) !== 1 && Number(L) !== 24) continue; // seed 2: spot checks, to keep the run short
    await setSeed(w, Number(seed));
    await setRange(w, 'Blocks', Number(L));
    await setRange(w, 'Weight scale', Number(g));
    await setToggle(w, 'rf-skip', skip === '1');
    await setToggle(w, 'rf-zero', zero === '1');
    await setToggle(w, 'rf-scaled', bs === '1');
    const b = await bars(w);
    const ref = EXP.bars[key] as { loss: number; gh: number[] };
    expect(b.length, key).toBe(ref.gh.length);
    for (let l = 0; l < b.length; l++) expect(near(b[l], ref.gh[l]), `${key} position ${l}: ${b[l]} vs ${ref.gh[l]}`).toBe(true);
    expect(near(Number(await w.getAttribute('data-loss0')), ref.loss), `${key} loss`).toBe(true);
    checked++;
  }
  expect(checked).toBeGreaterThan(50);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P4.20: the numbers quoted in the lesson come from the widget', async ({ page }) => {
  const w = await open(page);
  // default: skip off, 24 blocks, scale 0.8, seed 1
  let b = await bars(w);
  expect(Math.abs(b[24] / 0.628 - 1)).toBeLessThan(0.002);
  expect(Math.abs(b[0] / 2.45e-7 - 1)).toBeLessThan(0.01);
  expect(Math.abs(b[0] / b[24] / 3.9e-7 - 1)).toBeLessThan(0.02);
  expect(Math.abs(Math.pow(b[0] / b[24], 1 / 24) - 0.54)).toBeLessThan(0.005);
  expect(Math.abs(Number(await w.getAttribute('data-loss0')) - 1.562)).toBeLessThan(0.001);
  // skip on: ratio 25, 19.96 at the output and 499 at the input
  await t(w, 'rf-skip').click();
  b = await bars(w);
  expect(Math.abs(b[24] - 19.96)).toBeLessThan(0.01);
  expect(Math.abs(b[0] / 499 - 1)).toBeLessThan(0.002);
  expect(Math.abs(Number(await w.getAttribute('data-loss0')) / 1577 - 1)).toBeLessThan(0.002);
  // zero-init: every bar equals the output
  await t(w, 'rf-zero').click();
  b = await bars(w);
  for (const v of b) expect(Math.abs(v / b[24] - 1)).toBeLessThan(1e-12);
  expect(Math.abs(b[24] - 0.6856)).toBeLessThan(0.0005);
  await t(w, 'rf-zero').click();
  // branch scale: ratio 1.32
  await t(w, 'rf-scaled').click();
  b = await bars(w);
  expect(Math.abs(b[0] / b[24] - 1.318)).toBeLessThan(0.003);
  await t(w, 'rf-scaled').click();
  // scale 1.0: skip on gives 1633 and a start loss of 2.7e6; skip off gives 0.0175
  await setRange(w, 'Weight scale', 1);
  b = await bars(w);
  expect(Math.abs(b[0] / b[24] / 1633 - 1)).toBeLessThan(0.005);
  expect(Math.abs(Number(await w.getAttribute('data-loss0')) / 2.74e6 - 1)).toBeLessThan(0.005);
  await t(w, 'rf-skip').click();
  b = await bars(w);
  expect(Math.abs(b[0] / b[24] - 0.0175)).toBeLessThan(0.0002);
  // 8 blocks, scale 0.8, skip on: ratio 3.2
  await setRange(w, 'Weight scale', 0.8);
  await setRange(w, 'Blocks', 8);
  await t(w, 'rf-skip').click();
  b = await bars(w);
  expect(Math.abs(b[0] / b[8] - 3.21)).toBeLessThan(0.01);
});

test('P4.20: training curves match the NumPy reference, and the lesson numbers hold', async ({ page }) => {
  test.setTimeout(240000);
  const w = await open(page);
  // each training key trains plain (skip off) and residual (skip on with the options); compare both with the reference
  const plainKey = (seed: number, L: number, g: number, lr: number) => `${seed}:${L}:${g}:0:0:0:${lr}`;
  const runs: { seed: number; L: number; g: number; lr: number; zero: number; bs: number; res: string }[] = [
    { seed: 1, L: 24, g: 0.8, lr: 0.003, zero: 0, bs: 0, res: '1:24:0.8:1:0:0:0.003' },
    { seed: 1, L: 24, g: 0.8, lr: 0.003, zero: 1, bs: 0, res: '1:24:0.8:1:1:0:0.003' },
    { seed: 1, L: 24, g: 0.8, lr: 0.003, zero: 0, bs: 1, res: '1:24:0.8:1:0:1:0.003' },
    { seed: 1, L: 8, g: 0.8, lr: 0.003, zero: 0, bs: 0, res: '1:8:0.8:1:0:0:0.003' },
  ];
  for (const r of runs) {
    await setSeed(w, r.seed);
    await setRange(w, 'Blocks', r.L);
    await setRange(w, 'Weight scale', r.g);
    await setLr(w, r.lr);
    await setToggle(w, 'rf-skip', true);
    await setToggle(w, 'rf-zero', r.zero === 1);
    await setToggle(w, 'rf-scaled', r.bs === 1);
    await t(w, 'rf-train').click();
    await trainDone(w);
    const res = JSON.parse((await w.getAttribute('data-res'))!) as number[];
    const ref = EXP.train[r.res];
    expect(res.length, r.res).toBe(ref.n);
    expect(Math.abs(res[res.length - 1] / ref.last - 1), r.res).toBeLessThan(1e-6);
    res.forEach((v, k) => {
      if (k % 25 === 0) expect(Math.abs(v / ref.losses[k / 25] - 1), `${r.res} step ${k}`).toBeLessThan(1e-6);
    });
    if (EXP.train[plainKey(r.seed, r.L, r.g, r.lr)]) {
      const plain = JSON.parse((await w.getAttribute('data-plain'))!) as number[];
      const pr = EXP.train[plainKey(r.seed, r.L, r.g, r.lr)];
      expect(Math.abs(plain[plain.length - 1] / pr.last - 1)).toBeLessThan(1e-6);
    }
  }
  // lesson numbers at 24 blocks, scale 0.8, lr 0.003, seed 1
  await setRange(w, 'Blocks', 24);
  await setToggle(w, 'rf-zero', false);
  await setToggle(w, 'rf-scaled', false);
  await t(w, 'rf-train').click();
  await trainDone(w);
  await expect(t(w, 'rf-train-plain')).toHaveText('1.56');
  await expect(t(w, 'rf-train-res')).toHaveText('diverged at step 1');
  await expect(w).toHaveAttribute('data-res-div', 'true');
  await expect(w).toHaveAttribute('data-plain-div', 'false');
  await setToggle(w, 'rf-zero', true);
  await t(w, 'rf-train').click();
  await trainDone(w);
  await expect(t(w, 'rf-train-res')).toHaveText('0.0133');
  await expect(t(w, 'rf-train-verdict')).toContainText('residual stack reached a lower');
  await setToggle(w, 'rf-zero', false);
  await setToggle(w, 'rf-scaled', true);
  await t(w, 'rf-train').click();
  await trainDone(w);
  await expect(t(w, 'rf-train-res')).toHaveText('0.00878');
  // scale 1.0: plain 0.604, zero-init 0.00642
  await setRange(w, 'Weight scale', 1);
  await setToggle(w, 'rf-scaled', false);
  await setToggle(w, 'rf-zero', true);
  await t(w, 'rf-train').click();
  await trainDone(w);
  await expect(t(w, 'rf-train-plain')).toHaveText('0.604');
  await expect(t(w, 'rf-train-res')).toHaveText('0.00642');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
});

test('P4.20: changing a setting clears the curves; play, step, show-all; keyboard; Lite Mode', async ({ page }) => {
  test.setTimeout(120000);
  const w = await open(page);
  await t(w, 'rf-step').click();
  await expect(w).toHaveAttribute('data-revealed', '1');
  await expect(t(w, 'rf-in')).toHaveText('…');
  await t(w, 'rf-all').click();
  await expect(w).toHaveAttribute('data-revealed', 'all');
  await t(w, 'rf-play').click();
  await expect(w).toHaveAttribute('data-revealed', 'all', { timeout: 8000 });
  // keyboard: a toggle responds to Space and keeps focus
  await t(w, 'rf-skip').focus();
  await page.keyboard.press('Space');
  await expect(t(w, 'rf-skip')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'rf-skip')).toBeFocused();
  // training, then a changed setting clears the curves
  await setRange(w, 'Blocks', 8);
  await t(w, 'rf-train').click();
  await trainDone(w);
  expect((await w.getAttribute('data-plain'))!.length).toBeGreaterThan(10);
  await t(w, 'rf-zero').click();
  await expect(w).toHaveAttribute('data-plain', '');
  await expect(t(w, 'rf-train-verdict')).toHaveText('Press Train to compare them.');
  // Lite Mode: Play shows the final bars at once, and training ends with the full curves
  await page.evaluate(() => {
    document.documentElement.dataset.lite = 'true';
    window.dispatchEvent(new Event('lml-lite-change'));
  });
  await t(w, 'rf-play').click();
  await expect(w).toHaveAttribute('data-revealed', 'all');
  await t(w, 'rf-train').click();
  await trainDone(w);
  const plain = JSON.parse((await w.getAttribute('data-plain'))!) as number[];
  expect(plain.length).toBe(301);
});

test('P4.20: widget fits a 360 px phone, shows no NaN, and updates are fast with the CPU slowed 4x', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 360, height: 800 });
  const errors = watchErrors(page);
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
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
  for (const id of ['rf-skip', 'rf-zero', 'rf-scaled', 'rf-reseed']) times.push(await click(id));
  await setRange(w, 'Blocks', 24);
  times.push(await click('rf-skip'));
  console.log('update times at 4x CPU slowdown (ms):', times.map((v) => Math.round(v)).join(', '));
  expect(Math.max(...times)).toBeLessThan(PHONE_MS);
  // training: the longest frame while a run is in progress
  const frame = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="rf-root"]')!;
    (root.querySelector('[data-testid="rf-train"]') as HTMLElement).click();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    let worst = 0;
    let last = performance.now();
    while (root.getAttribute('data-training') === 'true') {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const now = performance.now();
      worst = Math.max(worst, now - last);
      last = now;
    }
    return worst;
  });
  console.log('longest frame while training at 4x CPU slowdown (ms):', Math.round(frame));
  expect(frame).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P4.20: light and dark themes both draw the bars in the gradient colour', async ({ page }) => {
  for (const theme of ['light', 'dark']) {
    await page.addInitScript((th) => { try { localStorage.setItem('lml-theme', th); } catch { /* ignore */ } }, theme);
    await page.goto(URL);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const w = page.locator('[data-testid="rf-root"]');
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
