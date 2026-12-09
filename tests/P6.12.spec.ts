import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { decodeAttnModel, encode, attnDecode, sourceIds, translate, ruleSource, RECORDED_ATTN } from '../src/widgets/sequences/attnFns';
import { RECORDED } from '../src/widgets/sequences/s2sFns';
import { PHONE_MS } from './phone-budget';

const URL = '/sequences/attention-bahdanau-and-luong/';
// PyTorch reference (tests/data/P6.12-expected.json), built from the shipped weights: for 5 sources the scores, the
// attention weights, the context vector and the logits of the output steps (all of them for short sources, 5 for the
// longest), the greedy output and its log-probability, and greedy outputs for 150 more sources.
const EXP = JSON.parse(readFileSync('tests/data/P6.12-expected.json', 'utf8')) as Record<string, any>;
const model = decodeAttnModel(JSON.parse(readFileSync('src/widgets/sequences/attnModel.json', 'utf8')));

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
  const w = page.locator('[data-testid="ah-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-ready', '1', { timeout: 15000 });
  return w;
}

const run = (words: string[]) => {
  const ids = (sourceIds(model, words) as { ids: number[] }).ids;
  const st = encode(model, ids);
  return attnDecode(model, st);
};

test('P6.12: the TypeScript forward pass equals PyTorch', () => {
  let worst = 0;
  for (const [s, ref] of Object.entries(EXP)) {
    if (s === '_many') continue;
    const dec = run(s.split(' '));
    expect(dec.steps.length).toBe(ref.n_steps);
    ref.step_index.forEach((si: number, q: number) => {
      const got = dec.steps[si];
      const exp = ref.steps[q];
      for (let i = 0; i < exp.scores.length; i++) {
        worst = Math.max(worst, Math.abs(got.scores[i] - exp.scores[i]), Math.abs(got.weights[i] - exp.weights[i]));
      }
      for (let i = 0; i < 64; i++) worst = Math.max(worst, Math.abs(got.context[i] - exp.context[i]));
    });
    expect(dec.ids).toEqual(ref.greedy);
    expect(Math.abs(dec.logp - ref.logp)).toBeLessThan(1e-4);
    for (let i = 0; i < 22; i++) worst = Math.max(worst, Math.abs(dec.firstLogits[i] - ref.steps[0].logits[i]));
    // every row of weights sums to 1
    for (const st of dec.steps) expect(Math.abs(st.weights.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-9);
  }
  expect(worst).toBeLessThan(1e-5);
  for (const e of EXP._many as { src: string; out: number[] }[]) expect(run(e.src.split(' ')).ids).toEqual(e.out);
});

test('P6.12: the reference rule, the rule positions and the numbers quoted in the lesson', () => {
  expect(translate(model, 'big dog and red cat'.split(' '))).toEqual(['perro', 'grande', 'y', 'gato', 'rojo']);
  expect(translate(model, 'dog red'.split(' '))).toBeNull();
  const out = (s: string) => run(s.split(' ')).ids.map((i) => model.tgt[i]).join(' ');
  expect(out('big dog and red cat')).toBe('perro grande y gato rojo');
  expect(out('new sun and blue fish and green fish')).toBe('sol nuevo y pez azul y pez verde');
  // the rule: output 0 (noun) from source 1, output 1 (adjective) from source 0, output 2 (y) from source 2, EOS from the last
  expect([0, 1, 2, 3, 4, 5].map((i) => ruleSource(i, 5, false))).toEqual([1, 0, 2, 4, 3, 5]);
  expect(ruleSource(5, 5, true)).toBe(5);
  // parameters: P6.11's 33,622 plus the layer W_c (64 x 128 + 64) = 41,878
  const d = model.d, H = model.h, V = 22;
  expect(2 * V * d + 2 * 3 * H * (d + H + 2) + V * H + V + (H * 2 * H + H)).toBe(41878);
  expect(RECORDED_ATTN[8][0]).toBe(1);
  expect(RECORDED[8][0]).toBe(0.008);
});

test('P6.12: the heatmap has one row per output word and one column per source word', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-words', 'red book and happy car and blue train');
  await expect(w).toHaveAttribute('data-total', '9');
  await expect(w).toHaveAttribute('data-step', '1');
  await expect(w).toHaveAttribute('data-correct', '1');
  await expect(t(w, 'ah-row')).toHaveCount(9);
  await expect(w.locator('td.c')).toHaveCount(81);
  // each row sums to 1 (cells hold the weights)
  const sums = await t(w, 'ah-row').evaluateAll((rows) => rows.map((r) => [...r.querySelectorAll('td.c')].reduce((a, c) => a + Number(c.getAttribute('data-w')), 0)));
  for (const s of sums) expect(Math.abs(s - 1)).toBeLessThan(0.002);
  // the first output word (libro) looks at the noun (source position 2), the second (rojo) at the adjective (position 1)
  const best = await t(w, 'ah-row').evaluateAll((rows) => rows.map((r) => {
    const v = [...r.querySelectorAll('td.c')].map((c) => Number(c.getAttribute('data-w')));
    return v.indexOf(Math.max(...v));
  }));
  expect(best.slice(0, 2)).toEqual([1, 0]);
  expect(errors).toEqual([]);
});

test('P6.12: stepping selects a row and shows the weighted sum', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'ah-row').nth(0)).toHaveAttribute('data-sel', '1');
  await expect(t(w, 'ah-caption')).toContainText('Output step 1 of 9');
  await expect(t(w, 'ah-caption')).toContainText('“libro”');
  await expect(t(w, 'ah-caption')).toContainText('“book”');
  await expect(t(w, 'ah-term').first()).toContainText('book');
  await expect(t(w, 'ah-context').locator('.cell')).toHaveCount(64);
  await t(w, 'ah-next').click();
  await expect(w).toHaveAttribute('data-step', '2');
  await expect(t(w, 'ah-row').nth(1)).toHaveAttribute('data-sel', '1');
  await expect(t(w, 'ah-row').nth(0)).toHaveAttribute('data-sel', '0');
  await expect(t(w, 'ah-caption')).toContainText('“red”');
  await t(w, 'ah-last').click();
  await expect(w).toHaveAttribute('data-step', '9');
  await expect(t(w, 'ah-next')).toBeDisabled();
  await t(w, 'ah-back').click();
  await expect(w).toHaveAttribute('data-step', '8');
  await t(w, 'ah-first').click();
  await expect(w).toHaveAttribute('data-step', '1');
  // a row button selects its row
  await t(w, 'ah-rowbtn').nth(4).click();
  await expect(w).toHaveAttribute('data-step', '5');
  await expect(t(w, 'ah-row').nth(4)).toHaveAttribute('data-sel', '1');
  await expect(t(w, 'ah-model')).toHaveText('libro rojo y coche feliz y tren azul');
  await expect(t(w, 'ah-verdict')).toContainText('exactly right');
});

test('P6.12: the sliders work by keyboard, and New source keeps focus', async ({ page }) => {
  const w = await open(page);
  const sliders = w.locator('input[type="range"]');
  await sliders.first().focus();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-k', '8');
  expect((await w.getAttribute('data-words'))!.split(' ')).toHaveLength(23);
  await expect(t(w, 'ah-rec')).toContainText('100.0%');
  await expect(t(w, 'ah-rec')).toContainText('0.8%');
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-k', '1');
  const a = await w.getAttribute('data-words');
  await t(w, 'ah-new').click();
  expect(await w.getAttribute('data-words')).not.toEqual(a);
  await expect(t(w, 'ah-new')).toBeFocused();
  await sliders.nth(1).focus();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-step', String(await w.getAttribute('data-total')));
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-step', '1');
});

test('P6.12: a typed source is translated, and bad input gets a message', async ({ page }) => {
  const w = await open(page);
  const input = t(w, 'ah-input');
  await input.fill('Big dog and red cat');
  await input.press('Enter');
  await expect(w).toHaveAttribute('data-words', 'big dog and red cat');
  await expect(w).toHaveAttribute('data-k', '2');
  await expect(t(w, 'ah-ref')).toHaveText('perro grande y gato rojo');
  await expect(t(w, 'ah-model')).toHaveText('perro grande y gato rojo');
  await input.fill('big banana');
  await input.press('Enter');
  await expect(t(w, 'ah-msg')).toContainText('banana');
  await expect(w).toHaveAttribute('data-words', 'big dog and red cat');
  await input.fill('dog big');
  await input.press('Enter');
  await expect(t(w, 'ah-msg')).toContainText('adjective noun');
  const nine = Array.from({ length: 9 }, () => 'big dog').join(' and ');
  await input.fill(nine);
  await input.press('Enter');
  await expect(w).toHaveAttribute('data-k', '9');
  await expect(t(w, 'ah-rec')).toContainText('no accuracy was recorded');
  await expect(t(w, 'ah-row')).not.toHaveCount(0);
  const eleven = Array.from({ length: 11 }, () => 'big dog').join(' and ');
  await input.fill(eleven);
  await input.press('Enter');
  await expect(t(w, 'ah-msg')).toContainText('At most 10');
});

test('P6.12: the toggle shows the P6.11 model without attention on the same source', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'ah-base-out')).toHaveCount(0);
  const input = t(w, 'ah-input');
  const eight = 'big dog and red cat and green book and old fish and new car and happy sun and blue wolf and small train';
  await input.fill(eight);
  await input.press('Enter');
  await expect(w).toHaveAttribute('data-k', '8');
  await t(w, 'ah-compare').click();
  await expect(w).toHaveAttribute('data-compare', '1');
  await expect(t(w, 'ah-base-out')).toBeVisible({ timeout: 15000 });
  const ref = await t(w, 'ah-ref').innerText();
  // the model with attention is right on this source
  await expect(t(w, 'ah-model')).toHaveText(ref);
  await expect(t(w, 'ah-rec')).toContainText('0.8%');
  await t(w, 'ah-compare').click();
  await expect(w).toHaveAttribute('data-compare', '0');
  await expect(t(w, 'ah-base-out')).toHaveCount(0);
});

test('P6.12: the widget fits a phone (the heatmap scrolls inside its own box), light and dark; Lite Mode has no Play', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dark of [false, true]) {
    await page.addInitScript((d) => localStorage.setItem('lml-theme', d ? 'dark' : 'light'), dark);
    const w = await open(page);
    await w.locator('input[type="range"]').first().focus();
    await page.keyboard.press('End');
    await t(w, 'ah-last').click();
    const over = await w.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const wrap = el.querySelector('[data-testid="ah-wrap"]')!;
      const bad: string[] = [];
      el.querySelectorAll('*').forEach((c) => {
        if (wrap.contains(c)) return; // inside the scroll box
        const b = c.getBoundingClientRect();
        if (b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1)) bad.push(c.tagName + ':' + (c.textContent ?? '').slice(0, 20));
      });
      const wb = wrap.getBoundingClientRect();
      return { bad, wrapFits: wb.right <= r.right + 1 && wb.left >= r.left - 1, scrolls: wrap.scrollWidth > wrap.clientWidth };
    });
    expect(over.bad).toEqual([]);
    expect(over.wrapFits).toBe(true);
    expect(over.scrolls).toBe(true); // 24 source words need more than 296 px: the box scrolls
  }
  await expect(t(page.locator('[data-testid="ah-root"]'), 'ah-play')).toHaveCount(1);
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-lite', 'true');
    window.dispatchEvent(new Event('lml-lite-change'));
  });
  const w = page.locator('[data-testid="ah-root"]');
  await expect(t(w, 'ah-play')).toHaveCount(0);
  await t(w, 'ah-first').click();
  await t(w, 'ah-next').click();
  await expect(w).toHaveAttribute('data-step', '2');
});

test('P6.12: Play advances the steps and stops at the end', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ah-play').click();
  await expect(w).not.toHaveAttribute('data-step', '1', { timeout: 5000 });
  await t(w, 'ah-play').click(); // pause
  const s = await w.getAttribute('data-step');
  await page.waitForTimeout(900);
  expect(await w.getAttribute('data-step')).toBe(s);
});

test('P6.12: a new source of 8 phrases is fast enough on a throttled phone', async ({ page }) => {
  const w = await open(page);
  await w.locator('input[type="range"]').first().focus();
  await page.keyboard.press('End');
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    const btn = document.querySelector('[data-testid="ah-new"]') as HTMLButtonElement;
    const t0 = performance.now();
    btn.click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t0;
  });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P6.12 new source of 8 phrases, 4x throttled: ' + ms.toFixed(0) + ' ms');
  expect(ms).toBeLessThan(PHONE_MS);
  await expect(w).toHaveAttribute('data-k', '8');
});

test('P6.12: Python cell prints the attention weights with and without the mask', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out = runners.nth(0).locator('.runner-out');
  await expect(out).toContainText('weights [0.245 0.665 0.09 0. 0. ]', { timeout: 90_000 });
  await expect(out).toContainText('context [1.0752 0.5 ]');
  await expect(out).toContainText('on padding 0.153');
});
