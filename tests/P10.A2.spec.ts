import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { train, segmentation, encodeText, detokenize, normalise, vocabularySize } from '../src/widgets/llm/bpeEngine';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/building-blocks/tokenization-deep-dive/';
const REF = JSON.parse(readFileSync('tests/data/P10.A2-reference.json', 'utf8'));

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
const lab = (page: Page) => page.locator('[data-testid="bpe-root"]');
const num = async (w: Locator, attr: string) => Number(await w.getAttribute(attr));

test('P10.A2: the TypeScript engine reproduces the Python reference (merges, counts, token counts, encodings)', () => {
  for (const [name, r] of Object.entries<any>(REF)) {
    const m = train(r.text, r.marker, r.base, 500);
    expect(m.alphabet, `${name} alphabet`).toEqual(r.alphabet);
    expect(m.merges.map((x) => [x.a, x.b, x.count]), `${name} merges`).toEqual(r.merges);
    expect(m.tokens, `${name} tokens`).toEqual(r.tokens);
    const K = m.merges.length;
    const k8 = Math.min(8, K);
    for (const [txt, encs] of Object.entries<any>(r.encode)) {
      [0, k8, K].forEach((kk, i) => expect(encodeText(txt, m, kk), `${name} "${txt}" k=${kk}`).toEqual(encs[i]));
    }
  }
});

test('P10.A2: the lesson numbers for the four words of Sennrich et al. (counts 5, 2, 6, 3)', () => {
  const r = REF.sennrich;
  const m = train(r.text, 'end', 'chars', 500);
  expect(m.merges.slice(0, 9).map((x) => `${x.a} ${x.b} ${x.count}`)).toEqual([
    'e s 9', 'es t 9', 'est </w> 9', 'l o 7', 'lo w 7', 'n e 6', 'ne w 6', 'new est</w> 6', 'low </w> 5',
  ]);
  expect(m.alphabet.length).toBe(11);
  expect(m.tokens[0]).toBe(95);
  expect(m.tokens[3]).toBe(68);
  expect(m.tokens[m.merges.length]).toBe(16);
  expect(vocabularySize(m, 9)).toBe(20);
  // the unseen word "lowest" becomes two tokens
  expect(encodeText('lowest', m, 9).flat()).toEqual(['low', 'est</w>']);
  expect(encodeText('lowest', m, 4).flat()).toEqual(['lo', 'w', 'est</w>']);
});

test('P10.A2: decoding the tokens gives the text back, in every mode and at every step', () => {
  const texts = ['A tokenizer splits text. Tokens: 2024, 3.14!', 'café naïve ☃ emoji 😀 日本語', 'x', 'aaa aaaa  aa'];
  for (const txt of texts) for (const marker of ['start', 'end'] as const) for (const base of ['chars', 'bytes'] as const) {
    const m = train(txt, marker, base);
    for (const k of [0, 1, 3, m.merges.length]) {
      expect(detokenize(segmentation(m, k), marker, base), `${txt} ${marker} ${base} k=${k}`).toBe(normalise(txt));
    }
  }
});

test('P10.A2: bytes never give an unknown token, characters do', () => {
  const m = train('hello world', 'start', 'chars');
  expect(encodeText('héllo', m, m.merges.length).flat()).toContain('<unk>');
  const b = train('hello world', 'start', 'bytes');
  const toks = encodeText('héllo ☃ 😀', b, b.merges.length).flat();
  expect(toks).not.toContain('<unk>');
  expect(detokenize([toks], 'start', 'bytes')).toBe('h\u00e9llo \u2603 \ud83d\ude00');
});

test('P10.A2: stepping, slider, presets and options of the widget', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = lab(page);
  await ready(w);
  await page.locator('[data-testid="bpe-preset-sennrich"]').click();
  await expect(w).toHaveAttribute('data-k', '0');
  expect(await num(w, 'data-start-tokens')).toBe(95);
  expect(await num(w, 'data-tokens')).toBe(95);
  expect(await num(w, 'data-vocab')).toBe(11);
  await t(w, 'bpe-next').click();
  await expect(w).toHaveAttribute('data-k', '1');
  await expect(t(w, 'bpe-status')).toContainText('e + s → es');
  expect(await num(w, 'data-tokens')).toBe(86);
  await expect(t(w, 'bpe-next')).toBeFocused();
  for (let i = 0; i < 3; i++) await t(w, 'bpe-next').click();
  expect(await num(w, 'data-tokens')).toBe(61);
  await t(w, 'bpe-back').click();
  await expect(w).toHaveAttribute('data-k', '3');
  expect(await num(w, 'data-tokens')).toBe(68);
  await t(w, 'bpe-end').click();
  expect(await num(w, 'data-tokens')).toBe(16);
  await expect(w).toHaveAttribute('data-done', 'true');
  await expect(t(w, 'bpe-tok')).toHaveCount(16);
  await t(w, 'bpe-next').click({ force: true }); // at the end: nothing happens and focus stays
  await expect(t(w, 'bpe-next')).toBeFocused();
  await t(w, 'bpe-start').click();
  await expect(w).toHaveAttribute('data-k', '0');
  // keyboard: the slider moves with arrow keys
  const slider = w.locator('input[type="range"]');
  await slider.focus();
  await slider.press('ArrowRight');
  await slider.press('ArrowRight');
  await expect(w).toHaveAttribute('data-k', '2');
  // the probe word "lowest" at k = 9 is two tokens
  await t(w, 'bpe-end').click();
  await expect(t(w, 'bpe-probe-tok')).toHaveCount(2);
  // options
  await t(w, 'bpe-marker-start').click();
  await expect(w).toHaveAttribute('data-marker', 'start');
  await t(w, 'bpe-base-bytes').click();
  await expect(w).toHaveAttribute('data-base', 'bytes');
  expect(errors).toEqual([]);
});

test('P10.A2: your own text, unknown characters and bytes', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = lab(page);
  await ready(w);
  await t(w, 'bpe-text').fill('the cat and the hat and the bat');
  const start = await num(w, 'data-start-tokens');
  expect(start).toBe(31); // 31 characters: the first word has no leading space symbol
  await t(w, 'bpe-end').click();
  const K = await num(w, 'data-big-k');
  expect(K).toBeGreaterThan(5);
  await t(w, 'bpe-probe').fill('héllo');
  await expect(t(w, 'bpe-probe-note')).toContainText('<unk>');
  await t(w, 'bpe-base-bytes').click();
  await expect(t(w, 'bpe-probe-note')).not.toContainText('<unk>');
  await t(w, 'bpe-text').fill('');
  await expect(w).toHaveAttribute('data-big-k', '0');
  await expect(t(w, 'bpe-tok')).toHaveCount(0);
  await t(w, 'bpe-text').fill('a');
  await expect(t(w, 'bpe-status')).toContainText('Type some text');
  expect(errors).toEqual([]);
});

test('P10.A2: Play steps by itself, and jumps to the end in Lite Mode', async ({ page }) => {
  await page.goto(URL);
  const w = lab(page);
  await ready(w);
  await t(w, 'bpe-preset-banana').click();
  await t(w, 'bpe-start').click();
  await t(w, 'bpe-play').click();
  await expect(t(w, 'bpe-play')).toHaveText('Pause');
  await expect(w).toHaveAttribute('data-done', 'true', { timeout: 8000 });
  await expect(w).toHaveAttribute('data-k', '7');
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await t(w, 'bpe-start').click();
  await t(w, 'bpe-play').click();
  await expect(w).toHaveAttribute('data-k', '7');
  await expect(t(w, 'bpe-play')).toHaveText('Play');
});

test('P10.A2: widget at 360 px has no sideways overflow, and an update is fast with a 4x slower CPU', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const w = lab(page);
  await ready(w);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollW).toBeLessThanOrEqual(360);
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const long = 'The tokenizer splits text into pieces; common pieces become single tokens, rare words stay split into smaller parts. '.repeat(7).slice(0, 800);
    const ms = await page.evaluate(async (txt) => {
      const ta = document.querySelector('[data-testid="bpe-text"]') as HTMLTextAreaElement;
      const t0 = performance.now();
      ta.value = txt;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return performance.now() - t0;
    }, long);
    console.log(`P10.A2 timing: training on ${long.length} characters with 4x CPU throttling: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(PHONE_MS);
    const ms2 = await page.evaluate(async () => {
      const b = document.querySelector('[data-testid="bpe-next"]') as HTMLButtonElement;
      const t0 = performance.now();
      b.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return performance.now() - t0;
    });
    console.log(`P10.A2 timing: one Next press: ${ms2.toFixed(0)} ms`);
    expect(ms2).toBeLessThan(PHONE_MS);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
});
