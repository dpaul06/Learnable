import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { decodeModel, logitsAfter, nameLogProb, softmaxT, sampleName } from '../src/widgets/sequences/charlmFns';
import { mulberry32 } from '../src/widgets/probability/dice';
import { PHONE_MS } from './phone-budget';

const URL = '/sequences/character-level-language-model/';
// PyTorch reference (tests/data/P6.10-expected.json): logits for 12 prefixes, log-probabilities of 5 names, and the
// temperature probabilities after "ma", all from the PyTorch model built from the shipped weights.
const EXP = JSON.parse(readFileSync('tests/data/P6.10-expected.json', 'utf8')) as {
  logits: Record<string, number[]>; logp: Record<string, number>; temp_ma: Record<string, number[]>;
};
const model = decodeModel(JSON.parse(readFileSync('src/widgets/sequences/charlmModel.json', 'utf8')));
const ids = (s: string) => [...s].map((c) => model.vocab.indexOf(c));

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
const names = async (w: Locator) => JSON.parse((await w.getAttribute('data-names'))!) as string[];

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="cl-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-ready', '1', { timeout: 15000 });
  return w;
}

test('P6.10: the TypeScript forward pass equals PyTorch', () => {
  for (const [p, ref] of Object.entries(EXP.logits)) {
    const out = logitsAfter(model, ids(p));
    for (let i = 0; i < 27; i++) expect(Math.abs(out[i] - ref[i])).toBeLessThan(1e-5);
  }
  for (const [w, ref] of Object.entries(EXP.logp)) expect(Math.abs(nameLogProb(model, w) - ref)).toBeLessThan(1e-4);
  for (const [T, ref] of Object.entries(EXP.temp_ma)) {
    const p = softmaxT(logitsAfter(model, ids('ma')), Number(T));
    for (let i = 0; i < 27; i++) expect(Math.abs(p[i] - ref[i])).toBeLessThan(1e-5);
  }
  // the numbers quoted in the lesson
  const p0 = softmaxT(logitsAfter(model, []), 1);
  expect(p0[1]).toBeCloseTo(0.124, 3);
  expect(nameLogProb(model, 'ameli')).toBeCloseTo(Math.log(1 / 17858.78), 3);
  const greedy = Array.from({ length: 3 }, () => sampleName(model, 0, mulberry32(7)).name);
  expect(greedy).toEqual(['amaria', 'amaria', 'amaria']);
  // the temperature table of the lesson on the scores (2, 1, 0)
  const tab = softmaxT([2, 1, 0], 0.5);
  expect(tab[0]).toBeCloseTo(0.867, 3);
  expect(softmaxT([2, 1, 0], 2)[2]).toBeCloseTo(0.186, 3);
  expect(softmaxT([2, 1, 0], 0)[0]).toBe(1);
});

test('P6.10: the same seed and temperature give the same names, and the lesson examples appear', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const a = await names(w);
  expect(a).toHaveLength(10);
  expect(a).toEqual(['manzy', 'mikya', 'blaheel', 'elanie', 'denolla', 'zaraed', 'bribe', 'mohyon', 'mutttiy', 'audrion']);
  await page.reload();
  const w2 = page.locator('[data-testid="cl-root"]');
  await ready(w2);
  await expect(w2).toHaveAttribute('data-ready', '1', { timeout: 15000 });
  expect(await names(w2)).toEqual(a);
  await t(w2, 'cl-t-1.5').click();
  expect(await names(w2)).toEqual(['manzy', 'mikyah', 'jaelaira', 'alixa', 'nishkamy', 'raileah', 'beartazle', 'nyvitry', 'avetosi', 'nyaz']);
  await t(w2, 'cl-t-0').click();
  expect(new Set(await names(w2))).toEqual(new Set(['amaria']));
  await expect(w2.locator('.slider output')).toHaveText('0 (greedy)');
  expect(errors).toEqual([]);
});

test('P6.10: New samples changes the names and keeps focus; the seed box works', async ({ page }) => {
  const w = await open(page);
  const a = await names(w);
  await t(w, 'cl-new').click();
  await expect(w).toHaveAttribute('data-seed', '2');
  expect(await names(w)).not.toEqual(a);
  await expect(t(w, 'cl-new')).toBeFocused();
  await t(w, 'cl-seed').fill('1');
  await t(w, 'cl-seed').press('Tab');
  await expect(w).toHaveAttribute('data-seed', '1');
  expect(await names(w)).toEqual(a);
});

test('P6.10: the slider moves by keyboard and the next-letter bars follow the temperature', async ({ page }) => {
  const w = await open(page);
  const slider = w.locator('input[type="range"]');
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-t', '0');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-t', '0.1');
  await t(w, 'cl-t-1').click();
  await expect(w).toHaveAttribute('data-t', '1');
  // bars after "ma": r .219, l .115, k .092 at T = 1
  const rows = t(w, 'cl-row');
  await t(w, 'cl-prefix').fill('ma');
  await expect(w).toHaveAttribute('data-prefix', 'ma');
  const top = async () => rows.evaluateAll((els) => els.slice(0, 3).map((e) => [e.getAttribute('data-ch'), Number(e.getAttribute('data-p'))] as [string, number]));
  let tr = await top();
  expect(tr.map((x) => x[0])).toEqual(['r', 'l', 'k']);
  expect(tr[0][1]).toBeCloseTo(0.219, 3);
  await t(w, 'cl-t-0.5').click();
  tr = await top();
  expect(tr[0][1]).toBeCloseTo(0.499, 3);
  await t(w, 'cl-t-0').click();
  tr = await top();
  expect(tr[0][1]).toBe(1);
  // a bar adds its letter; the typed name shows its probability
  await t(w, 'cl-t-1').click();
  await rows.first().click();
  await expect(w).toHaveAttribute('data-prefix', 'mar');
  await t(w, 'cl-prefix').fill('AMELI!');
  await expect(w).toHaveAttribute('data-prefix', 'ameli');
  await expect(t(w, 'cl-typed')).toContainText('17,859');
});

test('P6.10: the name lists mark names and the 1,000-sample count is near the notebook', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await t(w, 'cl-load').click();
  await expect(w).toHaveAttribute('data-lists', '1', { timeout: 15000 });
  const tags = await w.locator('[data-testid="cl-name"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-tag')));
  expect(tags).toEqual(['new', 'train', 'new', 'train', 'new', 'new', 'new', 'new', 'new', 'new']);
  await expect(t(w, 'cl-chip').first()).toContainText('not in either list');
  await t(w, 'cl-t-0').click();
  await expect(w.locator('[data-testid="cl-name"]').first()).toHaveAttribute('data-tag', 'train');
  const check = async (T: string, train: number) => {
    await t(w, `cl-t-${T}`).click();
    await t(w, 'cl-count').click();
    await expect(t(w, 'cl-big')).toBeVisible({ timeout: 20000 });
    const tr = parseFloat((await t(w, 'cl-big-train').innerText()).replace('%', ''));
    const ho = parseFloat((await t(w, 'cl-big-held').innerText()).replace('%', ''));
    const nw = parseFloat((await t(w, 'cl-big-new').innerText()).replace('%', ''));
    expect(Math.abs(tr - train)).toBeLessThan(5); // notebook, 5,000 samples: 52.7, 15.4, 6.1 (a different random generator)
    expect(Math.abs(tr + ho + nw - 100)).toBeLessThan(0.3);
  };
  await check('0.5', 52.7);
  await check('1', 15.4);
  await check('1.5', 6.1);
  expect(errors).toEqual([]);
});

test('P6.10: the widget fits a phone, light and dark, in Lite Mode too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dark of [false, true]) {
    await page.addInitScript((d) => localStorage.setItem('lml-theme', d ? 'dark' : 'light'), dark);
    const w = await open(page);
    await t(w, 'cl-load').click();
    await expect(w).toHaveAttribute('data-lists', '1', { timeout: 15000 });
    await t(w, 'cl-t-1.5').click();
    await t(w, 'cl-prefix').fill('maxim');
    const over = await w.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const bad: string[] = [];
      el.querySelectorAll('*').forEach((c) => {
        const b = c.getBoundingClientRect();
        if (b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1)) bad.push(c.tagName + ':' + (c.textContent ?? '').slice(0, 20));
      });
      return bad;
    });
    expect(over).toEqual([]);
  }
  await page.evaluate(() => document.documentElement.setAttribute('data-lite', 'true'));
  const w = page.locator('[data-testid="cl-root"]');
  await t(w, 'cl-new').click();
  expect(await names(w)).toHaveLength(10);
});

test('P6.10: ten names are fast enough on a throttled phone', async ({ page }) => {
  const w = await open(page);
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  // The fastest of three clicks: a busy test machine (many workers) can slow one run without the widget being slow.
  const ms = await page.evaluate(async () => {
    const btn = document.querySelector('[data-testid="cl-new"]') as HTMLButtonElement;
    let best = Infinity;
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      btn.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      best = Math.min(best, performance.now() - t0);
    }
    return best;
  });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P6.10 ten names, 4x throttled: ' + ms.toFixed(0) + ' ms');
  expect(ms).toBeLessThan(PHONE_MS);
  await expect(w).toHaveAttribute('data-seed', '4');
});

test('P6.10: Python cell prints the temperature table', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out = runners.nth(0).locator('.runner-out');
  await expect(out).toContainText('0.867', { timeout: 90_000 });
  await expect(out).toContainText('0.665');
  await expect(out).toContainText('entropy 1 0.832');
});
