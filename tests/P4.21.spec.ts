import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/neural-networks/embedding-layers/';
// NumPy reference of the widget (tests/data/P4.21-expected.json).
const EXP = JSON.parse(readFileSync('tests/data/P4.21-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="el-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const J = (w: Locator, attr: string) => w.getAttribute(attr).then((s) => JSON.parse(s!));
const near = (a: number[][], b: number[][]) => {
  expect(a.length).toBe(b.length);
  a.forEach((r, i) => r.forEach((v, j) => expect(Math.abs(v - b[i][j])).toBeLessThan(1e-9)));
};

async function setSeq(w: Locator, seq: number[]) {
  await t(w, 'el-clear').click();
  for (const i of seq) await t(w, `el-add-${i}`).click();
}

test('P4.21: lookup, one-hot product and gradient match NumPy for several sequences', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const ref of EXP.seqs) {
    await setSeq(w, ref.seq);
    expect(await J(w, 'data-seq')).toEqual(ref.seq);
    near(await J(w, 'data-out'), ref.out);
    near(await J(w, 'data-onehot-out'), ref.via);
    near(await J(w, 'data-grad'), ref.grad);
    await expect(w).toHaveAttribute('data-used', String(ref.used));
    expect(parseFloat((await w.getAttribute('data-maxdiff'))!)).toBeLessThan(1e-12);
  }
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P4.21: the lesson numbers: repeated token adds up, unused rows get no gradient', async ({ page }) => {
  const w = await open(page);
  await t(w, 'el-mode-train').click();
  await setSeq(w, [0, 1, 3, 7, 0, 5]);
  const g: number[][] = await J(w, 'data-grad');
  // "the" is used at positions 0 and 4: (0.2, -0.4, 0.1, 0.3) + (0.3, -0.2, 0.2, 0.1)
  [0.5, -0.6, 0.3, 0.4].forEach((v, j) => expect(Math.abs(g[0][j] - v)).toBeLessThan(1e-9));
  for (const unused of [2, 4, 6]) expect(g[unused]).toEqual([0, 0, 0, 0]);
  await expect(w).toHaveAttribute('data-used', '5');
  await expect(t(w, 'el-grad-0')).toContainText('sum of 2');
  await expect(t(w, 'el-grad-2')).toContainText('none');
  await expect(w.locator('[data-testid="el-row-0"]')).toHaveAttribute('data-used', '2');
});

test('P4.21: cosine of the chosen pair matches NumPy', async ({ page }) => {
  const w = await open(page);
  await t(w, 'el-mode-sim').click();
  for (const [a, b] of [[1, 2], [5, 6], [1, 0], [3, 3], [0, 7]]) {
    await t(w, 'el-a').selectOption(String(a));
    await t(w, 'el-b').selectOption(String(b));
    const c = parseFloat((await w.getAttribute('data-cos'))!);
    expect(Math.abs(c - EXP.cos[`${a},${b}`])).toBeLessThan(1e-9);
  }
  await expect(w.locator('svg.sc')).toBeVisible();
});

test('P4.21: sequence limits, remove and empty state', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'el-add-0')).toBeDisabled(); // already 6 tokens
  await t(w, 'el-chip-0').click();
  expect(await J(w, 'data-seq')).toEqual([1, 3, 7, 0, 5]);
  await t(w, 'el-add-2').click();
  expect(await J(w, 'data-seq')).toEqual([1, 3, 7, 0, 5, 2]);
  await t(w, 'el-clear').click();
  await expect(t(w, 'el-seq')).toContainText('empty');
  await expect(w).toContainText('(0, 4)');
  await t(w, 'el-mode-train').click();
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
});

test('P4.21: buttons use aria-pressed, work by keyboard, focus stays on a control, one update is fast', async ({ page }) => {
  const w = await open(page);
  const pressed = async () => w.locator('button[aria-pressed="true"]').allInnerTexts();
  expect(await pressed()).toEqual(['Lookup']);
  await t(w, 'el-mode-train').focus();
  await page.keyboard.press('Enter');
  expect(await pressed()).toEqual(['Training step']);
  await expect(t(w, 'el-mode-train')).toBeFocused();
  await t(w, 'el-mode-lookup').click();
  await t(w, 'el-onehot').focus();
  await page.keyboard.press('Enter');
  await expect(w.locator('[data-testid="el-oh"]')).toBeVisible();
  await expect(t(w, 'el-onehot')).toBeFocused();
  await t(w, 'el-clear').click();
  await t(w, 'el-add-3').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'el-add-3')).toBeFocused();
  const ms = await page.evaluate(async () => {
    const b = document.querySelector('[data-testid="el-add-1"]') as HTMLButtonElement;
    const t0 = performance.now();
    b.click();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    return performance.now() - t0;
  });
  expect(ms).toBeLessThan(400);
});

test('P4.21: no horizontal overflow at 360 px in any view, and scatter labels do not overlap', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  for (const mode of ['lookup', 'train', 'sim']) {
    await t(w, `el-mode-${mode}`).click();
    if (mode === 'lookup') await t(w, 'el-onehot').click();
    expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  }
  await t(w, 'el-mode-sim').click();
  for (const [a, b] of [[1, 2], [5, 6], [0, 7], [3, 4]]) {
    await t(w, 'el-a').selectOption(String(a));
    await t(w, 'el-b').selectOption(String(b));
    const boxes = await w.locator('svg.sc text').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const p = boxes[i], q = boxes[j];
      expect(p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3], `labels ${i} and ${j} overlap`).toBe(false);
    }
    const svg = await w.locator('svg.sc').boundingBox();
    for (const p of boxes) { expect(p[0]).toBeGreaterThanOrEqual(svg!.x - 1); expect(p[2]).toBeLessThanOrEqual(svg!.x + svg!.width + 1); }
  }
});

test('P4.21: Lite Mode still shows every view without animation', async ({ page }) => {
  const w = await open(page);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; });
  await t(w, 'el-mode-train').click();
  await expect(w.locator('[data-testid="el-grad"]')).toBeVisible();
  await t(w, 'el-mode-sim').click();
  await expect(w.locator('svg.sc')).toBeVisible();
});
