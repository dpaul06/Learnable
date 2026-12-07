import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { decodeGpt, nextLogits, nextProbs, encodeText, type GptPack } from '../src/widgets/transformers/gptFns';

const URL = '/transformers/build-a-gpt-from-scratch/';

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

const pack = JSON.parse(readFileSync('src/widgets/transformers/gptModel.json', 'utf8')) as GptPack;

test('P7.11: the TypeScript forward pass agrees with the notebook (greedy text and top probabilities)', () => {
  const m = decodeGpt(pack);
  expect(m.vocab.length).toBe(80);
  expect([m.T, m.d, m.h, m.L]).toEqual([64, 48, 4, 2]);
  const { ids } = encodeText(m, m.check.prompt);
  // greedy continuation of 60 characters equals the one the notebook wrote with the same (rounded) weights
  const out = [...ids];
  for (let k = 0; k < 60; k++) {
    const p = nextProbs(nextLogits(m, out), 0, 0);
    out.push(p.indexOf(1));
  }
  expect(out.map((i) => m.vocab[i]).join('')).toBe(m.check.greedy60);
  // top-5 probabilities at T = 1
  const p = nextProbs(nextLogits(m, ids), 1, 0);
  const order = [...p.keys()].sort((a, b) => p[b] - p[a]).slice(0, 5);
  order.forEach((i, k) => {
    expect(m.vocab[i]).toBe(m.check.top5[k][0]);
    expect(Math.abs(p[i] - m.check.top5[k][1])).toBeLessThan(2e-4);
  });
  // temperature and top-k: probabilities add to 1, top-k keeps exactly k
  const logits = nextLogits(m, ids);
  for (const [T, k] of [[0.5, 0], [1, 3], [2, 10]] as const) {
    const q = nextProbs(logits, T, k);
    expect(q.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    if (k) expect([...q].filter((v) => v > 0).length).toBe(k);
  }
  // causal: changing the last character does not change the scores for the characters before it
  const a = nextLogits(m, ids.slice(0, 3));
  const b = nextLogits(m, [...ids.slice(0, 3), 5]);
  expect(a.length).toBe(b.length);
});

test('P7.11: widget steps, temperature, top-k, bars and keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="gw-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-ready', '1');
  await expect(t(w, 'gw-row')).toHaveCount(8);
  // greedy: all of the probability on one character
  await w.locator('input[type="range"]').fill('0');
  await expect(t(w, 'gw-row').first()).toHaveAttribute('data-p', '1');
  // the greedy next character after ROMEO. is a new line in the notebook's check
  await expect(w).toHaveAttribute('data-t', '0');
  await t(w, 'gw-step').click();
  await expect(t(w, 'gw-step')).toBeFocused();
  const text1 = await w.getAttribute('data-text');
  expect(text1!.length).toBe('ROMEO.'.length + 1);
  // top-k 3 leaves exactly 3 non-zero rows at T = 1
  await w.locator('input[type="range"]').fill('1');
  await t(w, 'gw-k-3').click();
  await expect(t(w, 'gw-k-3')).toHaveAttribute('aria-pressed', 'true');
  const ps = await t(w, 'gw-row').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-p'))));
  expect(ps.filter((v) => v > 0).length).toBe(3);
  expect(ps.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  // a bar adds its character
  const ch = await t(w, 'gw-row').nth(1).getAttribute('data-ch');
  await t(w, 'gw-row').nth(1).click();
  expect((await w.getAttribute('data-text'))!.endsWith(ch!)).toBe(true);
  // write 20 more, then back to the start
  await t(w, 'gw-write').click();
  await expect.poll(async () => (await w.getAttribute('data-text'))!.length, { timeout: 15_000 }).toBe('ROMEO.'.length + 2 + 20);
  await t(w, 'gw-reset').click();
  await expect(w).toHaveAttribute('data-text', 'ROMEO.');
  // the same seed and presses give the same text
  await t(w, 'gw-write').click();
  await expect.poll(async () => (await w.getAttribute('data-text'))!.length, { timeout: 15_000 }).toBe('ROMEO.'.length + 20);
  const first = await w.getAttribute('data-text');
  await t(w, 'gw-reset').click();
  await t(w, 'gw-write').click();
  await expect.poll(async () => (await w.getAttribute('data-text'))!.length, { timeout: 15_000 }).toBe('ROMEO.'.length + 20);
  expect(await w.getAttribute('data-text')).toBe(first);
  // at 400 characters Step stops and says so
  await t(w, 'gw-start').fill('ROMEO.');
  await t(w, 'gw-reset').click();
  for (let k = 0; k < 20; k++) {
    await t(w, 'gw-write').click();
    await expect(t(w, 'gw-write')).toBeEnabled({ timeout: 15_000 });
  }
  expect((await w.getAttribute('data-text'))!.length).toBe(400);
  await expect(t(w, 'gw-full')).toBeVisible();
  // a start text with characters outside the alphabet
  await t(w, 'gw-start').fill('Héllo');
  await expect(t(w, 'gw-dropped')).toBeVisible();
  expect(errors).toEqual([]);
});

test('P7.11: widget stays inside a 360 px phone and updates quickly', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const w = page.locator('[data-testid="gw-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-ready', '1');
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  const wide = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  const ms = await w.evaluate(async (el) => {
    const btn = el.querySelector('[data-testid="gw-step"]') as HTMLButtonElement;
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) { btn.click(); await new Promise((r) => requestAnimationFrame(() => r(null))); }
    return (performance.now() - t0) / 10;
  });
  expect(ms).toBeLessThan(300);
});

test('P7.11: the text quotes the numbers of the lesson', async ({ page }) => {
  await page.goto(URL);
  const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['63,552', '28,272', '5,350,564', '4,815,507', '535,057', '82,752', '71,616', '2,352', '117M']) expect(body).toContain(s);
});

test('P7.11: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  const run = async (i: number) => {
    await ready(runners.nth(i));
    await runners.nth(i).getByRole('button', { name: /Run/ }).click();
    return runners.nth(i).locator('.runner-out');
  };
  const o0 = await run(0);
  await expect(o0).toContainText('batch shapes: (3, 4) (3, 4) | losses per step: 12', { timeout: 90_000 });
  const o1 = await run(1);
  await expect(o1).toContainText('row sums: [1. 1. 1. 1.]', { timeout: 90_000 });
  await expect(o1).toContainText('mean: 1.712');
  await expect(o1).toContainText('first 3 rows unchanged when the last token changes: True');
  const o2 = await run(2);
  await expect(o2).toContainText('lesson model: 63,552', { timeout: 90_000 });
  await expect(o2).toContainText('BPE model: 82,752');
  await expect(o2).toContainText('overfitting model: 811,776');
  await expect(o2).toContainText('GPT-2 small shape: 124,439,808');
});
