import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { decodeModel, encode, greedyDecode, sourceIds, translate, RECORDED } from '../src/widgets/sequences/s2sFns';
import { PHONE_MS } from './phone-budget';

const URL = '/sequences/sequence-to-sequence-models/';
// PyTorch reference (tests/data/P6.11-expected.json), built from the shipped weights: the context vector, the scores at
// the first decoder step, the greedy output and its log-probability for 5 sources, and greedy outputs for 125 more.
const EXP = JSON.parse(readFileSync('tests/data/P6.11-expected.json', 'utf8')) as Record<string, any>;
const model = decodeModel(JSON.parse(readFileSync('src/widgets/sequences/s2sModel.json', 'utf8')));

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
  const w = page.locator('[data-testid="sq-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-ready', '1', { timeout: 15000 });
  return w;
}

const run = (words: string[]) => {
  const ids = (sourceIds(model, words) as { ids: number[] }).ids;
  const st = encode(model, ids);
  return { st, dec: greedyDecode(model, st[st.length - 1]) };
};

test('P6.11: the TypeScript forward pass equals PyTorch', () => {
  let worst = 0;
  for (const [s, ref] of Object.entries(EXP)) {
    if (s === '_many') continue;
    const { st, dec } = run(s.split(' '));
    const ctx = st[st.length - 1];
    for (let i = 0; i < 64; i++) worst = Math.max(worst, Math.abs(ctx[i] - ref.ctx[i]));
    for (let i = 0; i < 22; i++) worst = Math.max(worst, Math.abs(dec.firstLogits[i] - ref.first[i]));
    expect(dec.ids).toEqual(ref.greedy);
    expect(Math.abs(dec.logp - ref.logp)).toBeLessThan(1e-4);
  }
  expect(worst).toBeLessThan(1e-5);
  for (const e of EXP._many as { src: string; out: number[] }[]) expect(run(e.src.split(' ')).dec.ids).toEqual(e.out);
});

test('P6.11: the reference rule and the numbers quoted in the lesson', () => {
  expect(translate(model, 'big dog and red cat'.split(' '))).toEqual(['perro', 'grande', 'y', 'gato', 'rojo']);
  expect(translate(model, 'red dog big'.split(' '))).toBeNull();
  expect(translate(model, 'dog red'.split(' '))).toBeNull();
  const out = (s: string) => run(s.split(' ')).dec.ids.map((i) => model.tgt[i]).join(' ');
  expect(out('big dog and red cat')).toBe('perro grande y gato rojo');
  expect(out('happy fish')).toBe('pez feliz');
  expect(out('red book and happy car and blue train')).toBe('libro rojo y coche feliz y tren azul');
  // the encoder takes 8 words + EOS = 9 steps and the decoder 8 words + EOS = 9 steps
  const { st, dec } = run('red book and happy car and blue train'.split(' '));
  expect(st.length - 1).toBe(9);
  expect(dec.states.length).toBe(9);
  // recorded accuracy (notebook, section 6)
  expect(RECORDED[5][0]).toBe(0.938);
  expect(RECORDED[7][0]).toBe(0.192);
  expect(RECORDED[8][1]).toBe(0.787);
  expect(RECORDED[3][1]).toBe(0.9995); // 3998 of 4000 words
  // 22 words in each vocabulary, 33,622 parameters
  expect(model.src.length).toBe(22);
  expect(model.tgt.length).toBe(22);
  const d = model.d, H = model.h, V = 22;
  expect(2 * V * d + 2 * 3 * H * (d + H + 2) + V * H + V).toBe(33622);
});

test('P6.11: the default source steps through reading, hand-over and writing', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-words', 'red book and happy car and blue train');
  await expect(w).toHaveAttribute('data-total', '18');
  await expect(w).toHaveAttribute('data-step', '0');
  await expect(w).toHaveAttribute('data-phase', 'start');
  await expect(w).toHaveAttribute('data-correct', '1');
  await expect(t(w, 'sq-strip').locator('.cell')).toHaveCount(64);
  await t(w, 'sq-next').click();
  await expect(w).toHaveAttribute('data-phase', 'read');
  await expect(t(w, 'sq-caption')).toContainText('word 1 of 8, “red”');
  await expect(t(w, 'sq-source').locator('[aria-current="step"]')).toHaveText('red');
  for (let i = 0; i < 8; i++) await t(w, 'sq-next').click();
  await expect(w).toHaveAttribute('data-step', '9');
  await expect(t(w, 'sq-caption')).toContainText('context vector');
  await t(w, 'sq-next').click();
  await expect(w).toHaveAttribute('data-phase', 'write');
  await expect(t(w, 'sq-out')).toHaveCount(1);
  await expect(t(w, 'sq-out').first()).toContainText('libro');
  await t(w, 'sq-end').click();
  await expect(w).toHaveAttribute('data-step', '18');
  await expect(t(w, 'sq-out')).toHaveCount(9);
  await expect(t(w, 'sq-verdict')).toContainText('exactly right');
  await expect(t(w, 'sq-model')).toHaveText('libro rojo y coche feliz y tren azul');
  await t(w, 'sq-back').click();
  await expect(w).toHaveAttribute('data-step', '17');
  await t(w, 'sq-reset').click();
  await expect(w).toHaveAttribute('data-step', '0');
  await expect(t(w, 'sq-out')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('P6.11: the sliders work by keyboard, and New source keeps focus', async ({ page }) => {
  const w = await open(page);
  const sliders = w.locator('input[type="range"]');
  await sliders.first().focus();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-k', '8');
  expect((await w.getAttribute('data-words'))!.split(' ')).toHaveLength(23);
  await expect(t(w, 'sq-rec')).toContainText('0.8%');
  await page.keyboard.press('ArrowLeft');
  await expect(w).toHaveAttribute('data-k', '7');
  await expect(t(w, 'sq-rec')).toContainText('19.2%');
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-k', '1');
  await expect(t(w, 'sq-rec')).toContainText('100.0%');
  const a = await w.getAttribute('data-words');
  await t(w, 'sq-new').click();
  expect(await w.getAttribute('data-words')).not.toEqual(a);
  await expect(t(w, 'sq-new')).toBeFocused();
  // the Step slider
  await sliders.nth(1).focus();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-step', String(await w.getAttribute('data-total')));
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-step', '0');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-step', '1');
});

test('P6.11: a typed source is translated, and bad input gets a message', async ({ page }) => {
  const w = await open(page);
  const input = t(w, 'sq-input');
  await input.fill('Big dog and red cat');
  await input.press('Enter');
  await expect(w).toHaveAttribute('data-words', 'big dog and red cat');
  await expect(w).toHaveAttribute('data-k', '2');
  await expect(t(w, 'sq-ref')).toHaveText('perro grande y gato rojo');
  await expect(t(w, 'sq-model')).toHaveCount(0); // the model's output is shown at the last step
  await t(w, 'sq-end').click();
  await expect(t(w, 'sq-model')).toHaveText('perro grande y gato rojo');
  await input.fill('big banana');
  await input.press('Enter');
  await expect(t(w, 'sq-msg')).toContainText('banana');
  await expect(w).toHaveAttribute('data-words', 'big dog and red cat');
  await input.fill('dog big');
  await input.press('Enter');
  await expect(t(w, 'sq-msg')).toContainText('adjective noun');
  // nine phrases are allowed (beyond the training lengths); no recorded accuracy
  const nine = Array.from({ length: 9 }, () => 'big dog').join(' and ');
  await input.fill(nine);
  await input.press('Enter');
  await expect(w).toHaveAttribute('data-k', '9');
  await expect(t(w, 'sq-rec')).toContainText('no accuracy was recorded');
  const eleven = Array.from({ length: 11 }, () => 'big dog').join(' and ');
  await input.fill(eleven);
  await input.press('Enter');
  await expect(t(w, 'sq-msg')).toContainText('At most 10');
});

test('P6.11: the widget fits a phone, light and dark, and Lite Mode shows no Play button', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dark of [false, true]) {
    await page.addInitScript((d) => localStorage.setItem('lml-theme', d ? 'dark' : 'light'), dark);
    const w = await open(page);
    await w.locator('input[type="range"]').first().focus();
    await page.keyboard.press('End');
    await t(w, 'sq-end').click();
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
  await expect(t(page.locator('[data-testid="sq-root"]'), 'sq-play')).toHaveCount(1);
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-lite', 'true');
    window.dispatchEvent(new Event('lml-lite-change'));
  });
  const w = page.locator('[data-testid="sq-root"]');
  await expect(t(w, 'sq-play')).toHaveCount(0);
  await t(w, 'sq-new').click();
  await expect(w).toHaveAttribute('data-step', String(await w.getAttribute('data-total'))); // Lite Mode: the whole result at once
  await t(w, 'sq-reset').click();
  await t(w, 'sq-next').click();
  await expect(w).toHaveAttribute('data-step', '1');
});

test('P6.11: Play advances the steps and stops at the end', async ({ page }) => {
  const w = await open(page);
  await t(w, 'sq-play').click();
  await expect(w).not.toHaveAttribute('data-step', '0', { timeout: 5000 });
  await t(w, 'sq-play').click(); // pause
  const s = await w.getAttribute('data-step');
  await page.waitForTimeout(900);
  expect(await w.getAttribute('data-step')).toBe(s);
});

test('P6.11: a new source of 8 phrases is fast enough on a throttled phone', async ({ page }) => {
  const w = await open(page);
  await w.locator('input[type="range"]').first().focus();
  await page.keyboard.press('End');
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    const btn = document.querySelector('[data-testid="sq-new"]') as HTMLButtonElement;
    const t0 = performance.now();
    btn.click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t0;
  });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P6.11 new source of 8 phrases, 4x throttled: ' + ms.toFixed(0) + ' ms');
  expect(ms).toBeLessThan(PHONE_MS);
  await expect(w).toHaveAttribute('data-k', '8');
});

test('P6.11: Python cell prints the beam search results', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out = runners.nth(0).locator('.runner-out');
  await expect(out).toContainText('width 1 [\'a\', \'c\'] prob 0.240', { timeout: 90_000 });
  await expect(out).toContainText('width 2 [\'b\', \'c\'] prob 0.360');
  await expect(out).toContainText('-0.513 -0.446');
});
