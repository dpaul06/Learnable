import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { keptMask, keptCount, averages, scaleFor, HIDDEN, A_VALUE } from '../src/widgets/neural-networks/dropoutFns';

const URL = '/neural-networks/regularization-for-neural-nets/';
const MDX = 'src/content/lessons/neural-networks/regularization-for-neural-nets/index.mdx';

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
async function open(page: Page, id = 'dm-root') {
  await page.goto(URL);
  const w = page.locator(`[data-testid="${id}"]`);
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

test('P4.17 mask logic: statistics, scaling and reproducibility', () => {
  expect(scaleFor(0.5)).toBe(2);
  expect(scaleFor(0.75)).toBe(4);
  expect(scaleFor(0.2)).toBeCloseTo(1.25, 12);
  // the same step always gives the same mask; a larger p drops a superset of the units
  expect(keptMask(7, 0.5)).toEqual(keptMask(7, 0.5));
  for (let s = 1; s <= 50; s++) {
    const lo = keptMask(s, 0.25);
    const hi = keptMask(s, 0.75);
    hi.forEach((k, i) => { if (k) expect(lo[i]).toBe(true); });
  }
  // p = 0 keeps everything
  expect(keptCount(3, 0)).toBe(HIDDEN);
  // the kept fraction approaches 1 - p, and what unit A sends approaches its unscaled output
  for (const p of [0.25, 0.5, 0.75]) {
    const a = averages(5000, p);
    expect(Math.abs(a.keptFraction - (1 - p))).toBeLessThan(0.01);
    expect(Math.abs(a.sentA - A_VALUE)).toBeLessThan(0.25);
  }
  // kept count is Binomial(16, 1 - p): mean 8 and variance 4 at p = 0.5
  const counts = Array.from({ length: 5000 }, (_, i) => keptCount(i + 1, 0.5));
  const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
  const variance = counts.reduce((a, b) => a + (b - mean) ** 2, 0) / counts.length;
  expect(Math.abs(mean - 8)).toBeLessThan(0.1);
  expect(Math.abs(variance - 4)).toBeLessThan(0.3);
});

test('P4.17 widget: step, slider, +100, evaluation mode', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-step', '1');
  await expect(w).toHaveAttribute('data-kept', String(keptCount(1, 0.5)));
  await t(w, 'dm-step').click();
  await expect(w).toHaveAttribute('data-step', '2');
  await expect(w).toHaveAttribute('data-kept', String(keptCount(2, 0.5)));
  await t(w, 'dm-100').click();
  await expect(w).toHaveAttribute('data-step', '102');
  const avg = averages(102, 0.5);
  await expect(t(w, 'dm-avg')).toContainText(`${+avg.keptFraction.toFixed(3)}`);
  // slider to p = 0.75: label shows the factor 4, kept count follows the stored draws
  await w.getByLabel('Drop probability p').fill('0.75');
  await expect(w).toHaveAttribute('data-kept', String(keptCount(102, 0.75)));
  await expect(w.locator('svg').first()).toContainText('kept × 4');
  // evaluation mode: all kept, no scaling, buttons disabled
  await t(w, 'dm-eval').click();
  await expect(t(w, 'dm-eval')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toHaveAttribute('data-kept', '16');
  await expect(w.locator('svg').first()).toContainText('all, ×1');
  await expect(t(w, 'dm-step')).toBeDisabled();
  await expect(t(w, 'dm-kept')).toContainText('exactly 3');
  await t(w, 'dm-eval').click();
  await expect(t(w, 'dm-eval')).toHaveAttribute('aria-pressed', 'false');
  await t(w, 'dm-reset').click();
  await expect(w).toHaveAttribute('data-step', '1');
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|∞/);
  expect(errors).toEqual([]);
});

test('P4.17 widget: play advances steps and pauses', async ({ page }) => {
  const w = await open(page);
  await t(w, 'dm-play').click();
  await expect(t(w, 'dm-play')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).not.toHaveAttribute('data-step', '1', { timeout: 4000 });
  await t(w, 'dm-play').click();
  await expect(t(w, 'dm-play')).toHaveAttribute('aria-pressed', 'false');
  const s = await w.getAttribute('data-step');
  await page.waitForTimeout(1500);
  await expect(w).toHaveAttribute('data-step', s!);
});

test('P4.17 widget: Lite Mode has no Play and still steps', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(t(w, 'dm-play')).toHaveCount(0);
  await t(w, 'dm-step').click();
  await expect(w).toHaveAttribute('data-step', '2');
});

test('P4.17 widgets at 360 px: no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  for (const p of ['0', '0.5', '0.9']) {
    await w.getByLabel('Drop probability p').fill(p);
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
    expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
  const c = await open(page, 'rc-root');
  for (const k of ['none', 'wd', 'drop']) {
    await t(c, `rc-${k}`).click();
    expect(await c.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test('P4.17 curves widget: methods, step and early-stopping marker', async ({ page }) => {
  const errors = watchErrors(page);
  const c = await open(page, 'rc-root');
  await expect(t(c, 'rc-none')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(c, 'rc-read')).toContainText('training loss 0.094, validation loss 1.106');
  await t(c, 'rc-early').click();
  await expect(t(c, 'rc-read')).toContainText('The lowest validation loss, 0.614, is at step 40');
  await t(c, 'rc-wd').click();
  await expect(t(c, 'rc-read')).toContainText('training loss 0.444, validation loss 0.619');
  await t(c, 'rc-drop').click();
  await expect(t(c, 'rc-read')).toContainText('training loss 0.178, validation loss 0.861');
  expect(errors).toEqual([]);
});

test('P4.17 lesson: the cells print the tables shown on the page', () => {
  const mdx = readFileSync(MDX, 'utf8');
  const cells = [...mdx.matchAll(/code=\{`\n([\s\S]*?)`\} \/>/g)].map((m) => m[1]);
  expect(cells.length).toBe(2);
  const shown = [...mdx.matchAll(/```text\n([\s\S]*?)```/g)].map((m) => m[1]);
  for (const [i, code] of cells.entries()) {
    const out = execFileSync('python3', ['-I', '-c', code], { encoding: 'utf8' });
    expect(out.trimEnd()).toBe(shown[i].trimEnd());
    for (const line of out.split('\n')) expect(line.length, line).toBeLessThanOrEqual(40);
  }
});

test('P4.17 lesson: widget curve data match the cell setup', () => {
  const d = JSON.parse(readFileSync('src/widgets/neural-networks/regularizationCurves.json', 'utf8'));
  for (const k of ['none', 'wd', 'drop']) {
    expect(d[k].train.length).toBe(51);
    expect(d[k].val.length).toBe(51);
    expect(d[k].train[0]).toBe(0.818);
  }
  expect(Math.min(...d.none.val)).toBe(0.614);
  expect(d.none.val.indexOf(0.614) * 20).toBe(40);
});
