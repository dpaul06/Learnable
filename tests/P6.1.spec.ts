import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/sequences/text-as-data/';
// Python reference of the widgets (tests/data/P6.1-expected.json, made with re and Counter).
const EXP = JSON.parse(readFileSync('tests/data/P6.1-expected.json', 'utf8'));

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
async function open(page: Page, root: string) {
  await page.goto(URL);
  const w = page.locator(`[data-testid="${root}"]`);
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const J = (w: Locator, attr: string) => w.getAttribute(attr).then((s) => JSON.parse(s!));

async function setMode(w: Locator, mode: string, lower: boolean, bos: boolean) {
  await t(w, `tx-mode-${mode}`).click();
  if ((await w.getAttribute('data-lower')) !== String(lower)) await t(w, 'tx-lower').click();
  if ((await w.getAttribute('data-boseos')) !== String(bos)) await t(w, 'tx-bos').click();
}

test('P6.1: tokens, ids, unknown flags and bag equal the Python reference', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'tx-root');
  expect(await J(w, 'data-v')).toBe(EXP.vocab.words.length);
  for (const c of EXP.cases) {
    await setMode(w, c.mode, c.lower, c.bosEos);
    await t(w, 'tx-input').fill(c.text);
    expect(await J(w, 'data-tokens'), JSON.stringify(c)).toEqual(c.tokens);
    expect(await J(w, 'data-ids'), JSON.stringify(c)).toEqual(c.ids);
    expect(await J(w, 'data-unk'), JSON.stringify(c)).toEqual(c.unk);
    expect(await J(w, 'data-bag'), JSON.stringify(c)).toEqual(c.bag);
    expect(await J(w, 'data-v')).toBe(EXP.vocab[c.mode].length);
  }
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P6.1: the lesson numbers: ids of the first sentence, unknown words, the same bag for swapped nouns', async ({ page }) => {
  const w = await open(page, 'tx-root');
  await t(w, 'tx-ex-0').click();
  expect(await J(w, 'data-ids')).toEqual([4, 8, 11, 10, 4, 9, 5]);
  await expect(t(w, 'tx-readout')).toContainText('T = 7');
  await t(w, 'tx-ex-2').click();
  expect(await J(w, 'data-ids')).toEqual([4, 8, 1, 4, 1, 12, 5]);
  await expect(w).toHaveAttribute('data-nunk', '2');
  await t(w, 'tx-ex-3').click();
  const bagA = await J(w, 'data-bag');
  const idsA = await J(w, 'data-ids');
  await t(w, 'tx-ex-4').click();
  expect(await J(w, 'data-bag')).toEqual(bagA);
  expect(await J(w, 'data-ids')).not.toEqual(idsA);
  // capitals: unknown with Lowercase off
  await t(w, 'tx-ex-1').click();
  expect(await J(w, 'data-nunk').then(String)).toBe('0');
  await t(w, 'tx-lower').click();
  await expect(w).toHaveAttribute('data-nunk', '3');
});

test('P6.1: one hot cell per row, rows capped at 12 and input capped at 120 characters', async ({ page }) => {
  const w = await open(page, 'tx-root');
  await t(w, 'tx-input').fill('the cat sat on the mat. '.repeat(30));
  await expect(t(w, 'tx-clipped')).toBeVisible();
  await expect(t(w, 'tx-rows')).toContainText('first 12');
  await expect(w.locator('[data-testid^="tx-row-"]')).toHaveCount(12);
  const ones = await w.locator('[data-testid^="tx-row-"]').evaluateAll((rows) => rows.map((r) => r.querySelectorAll('.cell.one').length));
  expect(ones.every((n) => n === 1)).toBe(true);
  const ids = await J(w, 'data-ids');
  expect(ids.length).toBeGreaterThan(12);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
  await t(w, 'tx-input').fill('');
  await expect(t(w, 'tx-strip')).toContainText('no tokens');
  expect(await J(w, 'data-ids')).toEqual([]);
  // odd input does not break it
  await t(w, 'tx-input').fill('\u{1F600}\u{1F44D}\u{1F3FD} <b>x</b> {{}} \\ ́');
  expect((await J(w, 'data-ids')).length).toBeGreaterThan(0);
});

test('P6.1: the vocabulary list shows used entries and the specials', async ({ page }) => {
  const w = await open(page, 'tx-root');
  await t(w, 'tx-ex-0').click();
  await expect(t(w, 'tx-vocab').locator('li.used')).toHaveCount(6); // the, cat, sat, on, mat and the full stop
});

test('P6.1: vocabulary cut-off readouts equal the Python reference', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'vc-root');
  const slider = w.locator('input[type="range"]');
  for (const m of Object.keys(EXP.cuts)) {
    await slider.fill(m);
    const e = EXP.cuts[m];
    expect(await w.getAttribute('data-v')).toBe(String(e.V));
    expect(Math.abs(parseFloat((await w.getAttribute('data-covered'))!) - e.covered)).toBeLessThan(1e-9);
    expect(Math.abs(parseFloat((await w.getAttribute('data-unknew'))!) - e.unkNew)).toBeLessThan(1e-9);
  }
  await slider.fill('2');
  await expect(t(w, 'vc-v')).toHaveText('1,282');
  await expect(t(w, 'vc-cov')).toHaveText('96.4%');
  await expect(t(w, 'vc-new')).toHaveText('9.1%');
  await slider.fill('1');
  await expect(t(w, 'vc-new')).toHaveText('6.4%');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P6.1: buttons use aria-pressed, work by keyboard, keep focus; one update is fast', async ({ page }) => {
  const w = await open(page, 'tx-root');
  const pressed = async () => w.locator('button[aria-pressed="true"]').allInnerTexts();
  expect(await pressed()).toEqual(['Words', 'Lowercase']);
  await t(w, 'tx-mode-chars').focus();
  await page.keyboard.press('Enter');
  expect(await pressed()).toEqual(['Characters', 'Lowercase']);
  await expect(t(w, 'tx-mode-chars')).toBeFocused();
  await t(w, 'tx-bos').focus();
  await page.keyboard.press('Space');
  await expect(t(w, 'tx-bos')).toBeFocused();
  const g = await open(page, 'vc-root');
  const slider = g.locator('input[type="range"]');
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(g).toHaveAttribute('data-m', '3');
  await t(g, 'vc-guide').focus();
  await page.keyboard.press('Enter');
  await expect(g).toHaveAttribute('data-guide', 'false');
  const ms = await page.evaluate(async () => {
    const i = document.querySelector('[data-testid="tx-input"]') as HTMLInputElement;
    const t0 = performance.now();
    i.value = 'the dog ran to the mat.';
    i.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    return performance.now() - t0;
  });
  expect(ms).toBeLessThan(400);
});

test('P6.1: no horizontal overflow at 360 px, labels and cells do not overlap', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page, 'tx-root');
  for (const mode of ['words', 'chars']) {
    await t(w, `tx-mode-${mode}`).click();
    await t(w, 'tx-input').fill('the cat sat on the mat. a dog ran');
    expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    const tight = await w.locator('.hd, .cell').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 0.5).length);
    expect(tight).toBe(0);
    const bad = await w.locator('.mrow').evaluateAll((rows) => {
      const out: string[] = [];
      for (const r of rows) {
        const cells = [...r.children].map((c) => c.getBoundingClientRect());
        for (let i = 1; i < cells.length; i++) if (cells[i].left < cells[i - 1].right - 0.5) out.push('overlap');
        const box = r.getBoundingClientRect();
        for (const c of cells) if (c.right > box.right + 1) out.push('outside');
      }
      return out;
    });
    expect(bad).toEqual([]);
  }
  const g = await open(page, 'vc-root');
  expect(await g.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  const boxes = await g.locator('svg.pl text').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const p = boxes[i], q = boxes[j];
    expect(p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3], `labels ${i} and ${j} overlap`).toBe(false);
  }
});

test('P6.1: Lite Mode still shows everything', async ({ page }) => {
  const w = await open(page, 'tx-root');
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; });
  await t(w, 'tx-ex-3').click();
  await expect(t(w, 'tx-matrix')).toBeVisible();
  await expect(t(w, 'tx-bag')).toBeVisible();
});
