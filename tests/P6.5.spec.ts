import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/sequences/recurrent-neural-networks/';
// Python reference (tests/data/P6.5-expected.json): hidden states and outputs of both widget tasks.
const EXP = JSON.parse(readFileSync('tests/data/P6.5-expected.json', 'utf8'));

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

async function open(page: Page, task: 'words' | 'parity') {
  await page.goto(URL);
  const w = page.locator(`[data-testid="rn-root"][data-task="${task}"]`);
  await ready(w);
  return w;
}
async function stepTo(w: Locator, n: number) {
  await t(w, 'rn-reset').click();
  for (let i = 0; i < n; i++) await t(w, 'rn-step').click();
}
async function setRange(w: Locator, idx: number, v: number) {
  await w.locator('input[type=range]').nth(idx).evaluate((el, val) => {
    (el as HTMLInputElement).value = String(val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
}
async function gridValues(w: Locator, nh: number, T: number) {
  const out: number[][] = [];
  for (let j = 0; j <= T; j++) {
    const col: number[] = [];
    for (let i = 0; i < nh; i++) col.push(Number(await w.locator(`[data-testid="rn-cell"][data-i="${i}"][data-j="${j}"]`).getAttribute('data-v')));
    out.push(col);
  }
  return out;
}

test('P6.5: the words widget grid equals the NumPy states for the three sentences', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'words');
  for (const e of EXP.words.filter((x: any) => x.loop === 3)) {
    await t(w, `rn-s-${e.s}`).click();
    const T = e.h.length - 1;
    await stepTo(w, T);
    await expect(w).toHaveAttribute('data-t', String(T));
    const g = await gridValues(w, 3, T);
    for (let j = 0; j <= T; j++) for (let i = 0; i < 3; i++) expect(g[j][i], `s${e.s} j${j} i${i}`).toBeCloseTo(e.h[j][i], 9);
    const y = JSON.parse((await w.getAttribute('data-y'))!);
    expect(y[0]).toBeCloseTo(e.y[T - 1][0], 9);
    expect(y[1]).toBeCloseTo(e.y[T - 1][1], 9);
  }
  expect(errors).toEqual([]);
});

test('P6.5: the self-loop slider changes the memory of “not” as in the lesson text', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'words');
  await t(w, 'rn-s-0').click();
  for (const loop of [0.5, 1, 2]) {
    await setRange(w, 1, loop);
    await expect(w).toHaveAttribute('data-loop', String(loop));
    const e = EXP.words.find((x: any) => x.s === 0 && x.loop === loop);
    await stepTo(w, 9);
    const g = await gridValues(w, 3, 9);
    for (let j = 0; j <= 9; j++) expect(g[j][0], `loop ${loop} j${j}`).toBeCloseTo(e.h[j][0], 9);
  }
  // the lesson quotes these rounded values
  const e1 = EXP.words.find((x: any) => x.s === 0 && x.loop === 1);
  expect(e1.h.slice(4, 10).map((r: number[]) => r[0].toFixed(3))).toEqual(['0.995', '0.760', '0.641', '0.565', '0.512', '0.472']);
  expect(e1.y[8][0]).toBeLessThan(0);
  expect(e1.y[7][0]).toBeGreaterThan(0);
  const e2 = EXP.words.find((x: any) => x.s === 0 && x.loop === 2);
  expect(e2.h[9][0].toFixed(3)).toBe('0.958');
  expect(errors).toEqual([]);
});

test('P6.5: the arithmetic panel shows the numbers quoted in the lesson (t = 4 and t = 5)', async ({ page }) => {
  const w = await open(page, 'words');
  await t(w, 'rn-s-0').click();
  await stepTo(w, 4);
  await t(w, 'rn-row').nth(0).click();
  await expect(t(w, 'rn-wx')).toHaveText('3.000');
  await expect(t(w, 'rn-hval')).toHaveText('0.995');
  await t(w, 'rn-step').click();
  await expect(t(w, 'rn-wh')).toHaveText('2.985');
  await expect(w).toHaveAttribute('data-unit', '0');
});

test('P6.5: stepping, keyboard and focus', async ({ page }) => {
  const w = await open(page, 'words');
  await t(w, 'rn-reset').click();
  await expect(w).toHaveAttribute('data-t', '0');
  await t(w, 'rn-step').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-t', '1');
  await expect(t(w, 'rn-step')).toBeFocused();
  await t(w, 'rn-back').click();
  await expect(w).toHaveAttribute('data-t', '0');
  await t(w, 'rn-back').click();
  await expect(w).toHaveAttribute('data-t', '0');
  const slider = w.locator('input[type=range]').first();
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-t', '2');
  await t(w, 'rn-col').nth(5).click();
  await expect(w).toHaveAttribute('data-t', '5');
  // Play runs to the end and stops
  await t(w, 'rn-play').click();
  await expect(w).toHaveAttribute('data-t', '9', { timeout: 10000 });
  await expect(t(w, 'rn-play')).toHaveAttribute('aria-pressed', 'false');
});

test('P6.5: the parity widget equals the NumPy states and the running parity', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'parity');
  const presets: string[] = ['1011', '110101', '11111111'];
  for (let k = 0; k < presets.length; k++) {
    await t(w, `rn-p-${k}`).click();
    const e = EXP.parity.find((x: any) => x.bits === presets[k]);
    const T = presets[k].length;
    await stepTo(w, T);
    const g = await gridValues(w, 8, T);
    for (let j = 0; j <= T; j++) for (let i = 0; i < 8; i++) expect(g[j][i], `${presets[k]} j${j} i${i}`).toBeCloseTo(e.h[j][i], 9);
    let par = 0;
    for (let j = 1; j <= T; j++) {
      par = (par + Number(presets[k][j - 1])) % 2;
      const mark = (await w.locator(`[data-testid="rn-ycell"][data-j="${j}"]`).textContent())!.trim();
      expect(mark, `${presets[k]} j${j}`).toBe(par === 1 ? '●' : '○');
    }
  }
  // building a string with the buttons
  await t(w, 'rn-p-0').click();
  await t(w, 'rn-add0').click();
  await t(w, 'rn-add1').click();
  await expect(w).toHaveAttribute('data-tokens', '1 0 1 1 0 1');
  await expect(w).toHaveAttribute('data-t', '6');
  await t(w, 'rn-undo').click();
  await expect(w).toHaveAttribute('data-tokens', '1 0 1 1 0');
  for (let i = 0; i < 12; i++) if (await t(w, 'rn-add1').isEnabled()) await t(w, 'rn-add1').click();
  await expect(t(w, 'rn-add1')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('P6.5: Lite Mode shows the whole grid and hides Play', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page, 'words');
  await expect(w).toHaveAttribute('data-t', '9');
  await expect(t(w, 'rn-play')).toHaveCount(0);
  await expect(t(w, 'rn-cell').first()).toBeVisible();
});

test('P6.5: phone width, no horizontal overflow in either widget', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const task of ['words', 'parity'] as const) {
    const w = await open(page, task);
    if (task === 'parity') await t(w, 'rn-p-2').click();
    await stepTo(w, task === 'words' ? 9 : 8);
    const over = await w.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const bad: string[] = [];
      el.querySelectorAll('*').forEach((c) => {
        const b = c.getBoundingClientRect();
        if (b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1)) bad.push(c.tagName + ':' + (c.textContent ?? '').slice(0, 20));
      });
      return bad;
    });
    expect(over, task).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});
