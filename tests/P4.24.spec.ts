import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/neural-networks/modern-generalization-puzzles/';
// NumPy reference of the widget (tests/data/P4.24-expected.json): test, train, norm for p = 1..50 and weights for p = 3, 10, 30.
const EXP = JSON.parse(readFileSync('tests/data/P4.24-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="dd-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const J = (w: Locator, attr: string) => w.getAttribute(attr).then((s) => JSON.parse(s!));
const slider = (w: Locator) => w.locator('input[type="range"]');
const setP = async (w: Locator, p: number) => { await slider(w).fill(String(p)); };
const close = (a: number, b: number, rel: number, abs: number) => Math.abs(a - b) <= abs + rel * Math.abs(b);

test('P4.24: test error, training error, weight norm and weights match NumPy for every noise and ridge setting', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (let ni = 0; ni < 3; ni++) {
    for (const ridge of [0, 1]) {
      await t(w, `dd-noise-${ni}`).click();
      await t(w, ridge ? 'dd-ridge-on' : 'dd-ridge-off').click();
      const ref = EXP[`${ni}-${ridge}`];
      const te: number[] = await J(w, 'data-tests');
      const tr: number[] = await J(w, 'data-trains');
      const nm: number[] = await J(w, 'data-norms');
      expect(te.length).toBe(50);
      te.forEach((v, i) => expect(close(v, ref.test[i], 1e-5, 1e-8), `test p=${i + 1} noise ${ni} ridge ${ridge}: ${v} vs ${ref.test[i]}`).toBe(true));
      tr.forEach((v, i) => expect(close(v, ref.train[i], 1e-5, 1e-9), `train p=${i + 1}: ${v} vs ${ref.train[i]}`).toBe(true));
      nm.forEach((v, i) => expect(close(v, ref.norm[i], 1e-5, 1e-8), `norm p=${i + 1}: ${v} vs ${ref.norm[i]}`).toBe(true));
      for (const p of [3, 10, 30]) {
        await setP(w, p);
        const wt: number[] = await J(w, 'data-w');
        expect(wt.length).toBe(p);
        wt.forEach((v, j) => expect(close(v, ref.w[String(p)][j], 1e-5, 1e-7), `w p=${p} j=${j}`).toBe(true));
      }
    }
  }
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P4.24: the lesson numbers on the default sample (high noise, no penalty)', async ({ page }) => {
  const w = await open(page);
  const read = async (p: number) => {
    await setP(w, p);
    return { te: await t(w, 'dd-test').innerText(), tr: await t(w, 'dd-train').innerText(), nm: await t(w, 'dd-norm').innerText() };
  };
  expect((await read(1)).te).toBe('0.597');
  expect((await read(6)).te).toBe('0.111');
  expect((await read(9)).te).toBe('0.378');
  const p10 = await read(10);
  expect(p10.te).toBe('67.7');
  expect(p10.nm).toBe('21.04');
  expect(p10.tr).toContain('< 1e-9');
  expect((await read(11)).te).toBe('4.081');
  expect((await read(20)).te).toBe('0.153');
  const p50 = await read(50);
  expect(p50.te).toBe('0.163');
  expect(p50.nm).toBe('1.25');
  await expect(t(w, 'dd-status')).toContainText('More weights than points');
});

test('P4.24: no noise removes the peak and a small ridge flattens it', async ({ page }) => {
  const w = await open(page);
  await setP(w, 10);
  await t(w, 'dd-noise-0').click();
  await expect(t(w, 'dd-noise-0')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'dd-noise-2')).toHaveAttribute('aria-pressed', 'false');
  await expect(t(w, 'dd-test')).toHaveText('0.002');
  await t(w, 'dd-noise-2').click();
  await expect(t(w, 'dd-test')).toHaveText('67.7');
  await t(w, 'dd-ridge-on').click();
  await expect(t(w, 'dd-ridge-on')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'dd-test')).toHaveText('0.243');
  await expect(t(w, 'dd-train')).toHaveText('0.003');
  await t(w, 'dd-ridge-off').click();
  await expect(t(w, 'dd-test')).toHaveText('67.7');
});

test('P4.24: slider by keyboard, tap on the chart, off-chart note, status text', async ({ page }) => {
  const w = await open(page);
  await slider(w).focus();
  await slider(w).fill('9');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-p', '10');
  await expect(t(w, 'dd-status')).toContainText('Exactly as many weights as points');
  await expect(t(w, 'dd-offchart')).toBeVisible();
  await setP(w, 3);
  await expect(t(w, 'dd-status')).toContainText('Fewer weights than points');
  await expect(w.locator('svg rect.hit')).toBeVisible();
  const box = (await w.locator('svg rect.hit').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2);
  const p = Number(await w.getAttribute('data-p'));
  expect(p).toBeGreaterThanOrEqual(22);
  expect(p).toBeLessThanOrEqual(28);
  expect(await t(w, 'dd-curve').getAttribute('points')).toBeTruthy();
});

test('P4.24: fits one 360 px screen width without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const w = await open(page);
  await setP(w, 10);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  const box = (await w.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(360);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
});
