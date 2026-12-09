import { test, expect, type Page, type Locator } from '@playwright/test';
import { WORDS, rnnSteps, attnSteps, rnnDone, attnDone, rnnHops, attnHops, ordered, attnPairs, rnnState } from '../src/widgets/transformers/whyFns';
import { PHONE_MS } from './phone-budget';

const URL = '/transformers/why-transformers/';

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
  const w = page.locator('[data-testid="why-root"]');
  await ready(w);
  return w;
}

test('P7.1: the counting the lesson quotes', () => {
  expect(WORDS.length).toBe(7);
  expect(WORDS[1]).toBe('dog');
  expect(WORDS[5]).toBe('was');
  expect(rnnHops(1, 5)).toBe(4);                       // dog to was
  expect(rnnHops(0, 6)).toBe(6);                       // The to tired
  expect(rnnHops(0, 99)).toBe(99);                     // first to last of a 100-word paragraph
  expect(attnHops(1, 5)).toBe(1);
  expect(attnHops(3, 3)).toBe(0);
  expect(rnnSteps(7)).toBe(7);
  expect(attnSteps(7)).toBe(1);
  expect(attnPairs(7)).toBe(49);
  expect(ordered(5, 1)).toEqual([1, 5]);
  expect([0, 1, 3, 7, 9].map((s) => rnnDone(s, 7))).toEqual([0, 1, 3, 7, 7]);
  expect([0, 1, 3, 7].map((s) => attnDone(s, 7))).toEqual([0, 7, 7, 7]);
  expect([1, 2, 3].map((i) => rnnState(i, 2))).toEqual(['done', 'now', 'wait']);
});

test('P7.1: the numbers of Table 1 and the exercises', () => {
  const d = 512;
  expect(2000 * 2000 * d).toBe(2_048_000_000);
  expect(2000 * d * d).toBe(524_288_000);
  expect(100 * 100 * d).toBe(5_120_000);
  expect(100 * d * d).toBe(26_214_400);
  expect(512 * 512 * d).toBe(512 * d * d);             // equal at n = d = 512
  expect(10000 * 10000 * d / (10000 * d * d)).toBeCloseTo(19.531, 3);
  // convolution layers: contiguous k = 3 and dilations 1, 3, 9, ...
  expect(Math.ceil(999 / 2)).toBe(500);
  const field = (k: number, L: number) => 1 + (k - 1) * Array.from({ length: L }, (_, i) => k ** i).reduce((a, b) => a + b, 0);
  expect(field(3, 6)).toBe(729);
  expect(field(3, 7)).toBe(2187);
  expect(field(2, 7)).toBe(128);
  // restricted attention
  expect(64 * 4096 * 512).toBe(134_217_728);
  expect(4096 * 4096 * 512).toBe(8_589_934_592);
});

test('P7.1: the widget steps through both layers and counts the hops', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-step', '0');
  await expect(w).toHaveAttribute('data-rnn-hops', '4');          // dog to was
  await expect(w).toHaveAttribute('data-attn-hops', '1');
  await expect(t(w, 'why-rdone')).toHaveText('0 of 7');
  await t(w, 'why-next').click();
  await expect(w).toHaveAttribute('data-step', '1');
  await expect(t(w, 'why-rdone')).toHaveText('1 of 7');
  await expect(t(w, 'why-adone')).toHaveText('7 of 7');           // every word in step 1
  await t(w, 'why-next').click();
  await t(w, 'why-next').click();
  await expect(t(w, 'why-rdone')).toHaveText('3 of 7');
  await expect(t(w, 'why-adone')).toHaveText('7 of 7');
  for (let i = 0; i < 6; i++) await t(w, 'why-next').click();
  await expect(w).toHaveAttribute('data-step', '7');              // clamped
  await expect(t(w, 'why-total')).toContainText('7 against 1');
  await expect(t(w, 'why-pairs')).toHaveText('49');
  await t(w, 'why-back').click();
  await expect(w).toHaveAttribute('data-step', '6');
  await t(w, 'why-reset').click();
  await expect(w).toHaveAttribute('data-step', '0');
  // choose The and tired, in the opposite order: the pair is ordered
  await t(w, 'why-from').selectOption('6');
  await t(w, 'why-to').selectOption('0');
  await expect(w).toHaveAttribute('data-rnn-hops', '6');
  await expect(t(w, 'why-rhops')).toHaveText('6 hops');
  await expect(t(w, 'why-ahops')).toHaveText('1 hop');
  await t(w, 'why-to').selectOption('6');
  await expect(t(w, 'why-rhops')).toHaveText('0 hops');
  await expect(t(w, 'why-ahops')).toHaveText('0 hops');
  expect(errors).toEqual([]);
});

test('P7.1: the buttons keep focus, and Play runs to the end then stops', async ({ page }) => {
  const w = await open(page);
  await t(w, 'why-next').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-step', '1');
  await expect(t(w, 'why-next')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-step', '2');
  await t(w, 'why-reset').click();
  await t(w, 'why-play').click();
  await expect(w).toHaveAttribute('data-step', '2', { timeout: 4000 });
  await t(w, 'why-play').click();                                  // pause
  const s = await w.getAttribute('data-step');
  await page.waitForTimeout(1000);
  expect(await w.getAttribute('data-step')).toBe(s);
  await t(w, 'why-play').click();
  await expect(w).toHaveAttribute('data-step', '7', { timeout: 8000 });
  await expect(t(w, 'why-play')).toHaveText('Play');
});

test('P7.1: Lite Mode starts at the end state and has no Play', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(w).toHaveAttribute('data-lite', 'true');
  await expect(w).toHaveAttribute('data-step', '7');
  await expect(t(w, 'why-play')).toHaveCount(0);
  await t(w, 'why-reset').click();
  await expect(w).toHaveAttribute('data-step', '0');
});

test('P7.1: the widget fits a phone in light and dark, and updates fast when throttled', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dark of [false, true]) {
    await page.addInitScript((d) => localStorage.setItem('lml-theme', d ? 'dark' : 'light'), dark);
    const w = await open(page);
    await t(w, 'why-next').click();
    await t(w, 'why-next').click();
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
  const w = page.locator('[data-testid="why-root"]');
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    const btn = document.querySelector('[data-testid="why-next"]') as HTMLButtonElement;
    const t0 = performance.now();
    btn.click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t0;
  });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P7.1 step update, 4x throttled: ' + ms.toFixed(0) + ' ms');
  expect(ms).toBeLessThan(PHONE_MS);
  await expect(w).toHaveAttribute('data-step', '3');
});

test('P7.1: the page shows Table 1 as the lesson states it', async ({ page }) => {
  await page.goto(URL);
  const body = page.locator('article, main').first();
  await expect(body).toContainText('Table 1 of the transformer paper');
  await expect(body).toContainText('Self-attention (restricted)');
});

test('P7.1: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out0 = runners.nth(0).locator('.runner-out');
  await expect(out0).toContainText('n = 100', { timeout: 90_000 });
  await expect(out0).toContainText('recurrent steps   99');
  await expect(out0).toContainText('conv k=3 layers   50');
  await expect(out0).toContainText('dilated k=2       7');
  await expect(out0).toContainText('self-attention    1');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const out1 = runners.nth(1).locator('.runner-out');
  await expect(out1).toContainText('512       134217728        134217728', { timeout: 90_000 });
  await expect(out1).toContainText('ratio attention / recurrent = 19.531');
});
