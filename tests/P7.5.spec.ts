import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

// the widget data, read directly (the widget module imports the JSON, which plain node cannot do)
const data = JSON.parse(readFileSync('src/widgets/transformers/multiheadSentences.json', 'utf8'));
interface Sentence { tokens: string[]; weights: number[][][] }
const SENTENCES: Sentence[] = data.sentences;
const topKeys = (s: Sentence, head: number, query: number, n = 2) =>
  s.weights[head][query].map((w, key) => ({ key, w })).sort((a, b) => b.w - a.w || a.key - b.key).slice(0, n);
const pct = (w: number) => (w * 100 < 0.5 ? '< 1' : String(Math.round(w * 100)));

const URL = '/transformers/multi-head-attention/';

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

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="mh-root"]');
  await ready(w);
  return w;
}

test('P7.5: the data the lesson quotes', () => {
  expect(SENTENCES.length).toBe(4);
  for (const s of SENTENCES) {
    expect(s.weights.length).toBe(4);
    for (const head of s.weights) {
      expect(head.length).toBe(s.tokens.length);
      for (const row of head) {
        expect(row.length).toBe(s.tokens.length);
        expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 1);
      }
    }
  }
  const s = SENTENCES[0];
  expect(s.tokens[2]).toBe('rabbit');
  const best = [0, 1, 2, 3].map((h) => topKeys(s, h, 2, 1)[0]);
  expect(best.map((b) => s.tokens[b.key])).toEqual(['hall', 'white', 'ran', 'the']);
  expect(best.map((b) => pct(b.w))).toEqual(['22', '100', '100', '57']);
  // head 1 never concentrates: the largest weight of any row stays between 0.16 and 0.41
  const maxes = SENTENCES.flatMap((x) => x.weights[0].map((r) => Math.max(...r)));
  expect(Math.min(...maxes)).toBeGreaterThanOrEqual(0.155);
  expect(Math.max(...maxes)).toBeLessThanOrEqual(0.415);
  expect(SENTENCES[0].weights[1][0][1]).toBeCloseTo(0.46, 2);
});

test('P7.5: head selector, sentences, query token, keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'mh-status')).toContainText('Head 2');
  await expect(t(w, 'mh-status')).toContainText('white');
  await t(w, 'mh-head-3').click();
  await expect(t(w, 'mh-head-3')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'mh-head-1')).toHaveAttribute('aria-pressed', 'false');
  await expect(t(w, 'mh-status')).toContainText('Head 4');
  await expect(t(w, 'mh-status')).toContainText('57');
  await expect(t(w, 'mh-fact')).toContainText('two places before');
  // the small grid selects too
  await t(w, 'mh-mini-1').click();
  await expect(t(w, 'mh-head-1')).toHaveAttribute('aria-pressed', 'true');
  // table: four heads for the chosen token
  const rows = t(w, 'mh-table').locator('tbody tr');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('hall');
  await expect(rows.nth(1)).toContainText('white');
  await expect(rows.nth(2)).toContainText('ran');
  // query token by keyboard
  await t(w, 'mh-q-4').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'mh-q-4')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'mh-q-4')).toBeFocused();
  // another sentence keeps a valid query and shows the shapes
  await t(w, 'mh-sent-3').click();
  await expect(t(w, 'mh-sent-3')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'mh-strip')).toContainText('(11, 4·16) = (11, 64)');
  await expect(t(w, 'mh-strip')).toContainText('(11, 64), one vector of 64 numbers per token');
  await expect(w.locator('[data-testid^="mh-cell-"]')).toHaveCount(121);
  expect(errors).toEqual([]);
});

test('P7.5: widget fits 360 px and shows no NaN', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity/);
});

test('P7.5: the lesson text quotes the counts', async ({ page }) => {
  await page.goto(URL);
  const body = await page.locator('main').innerText();
  expect(body).toContain('1,048,576');
  expect(body).toContain('786,432');
  expect(body).toContain('31,334,400');
});

test('P7.5: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out0 = runners.nth(0).locator('.runner-out');
  await expect(out0).toContainText('sum over heads equals it: True', { timeout: 90_000 });
  await expect(out0).toContainText('0.045 0.768 0.187');
  await expect(out0).toContainText('0.09  0.245 0.665');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const out1 = runners.nth(1).locator('.runner-out');
  await expect(out1).toContainText('batch 0 equals the unbatched run: True', { timeout: 90_000 });
  await expect(out1).toContainText('512, 8 heads of 64: 1048576');
  await expect(out1).toContainText('768, 12 heads of 64: 2359296');
});
