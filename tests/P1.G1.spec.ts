import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { FORMATS, decode, encode, fmtOf, gapUp, stepPattern, notable } from '../src/widgets/numerical/bitFlipperFns';

const URL = '/math/numerical-computing/how-computers-store-numbers/';

/** Scroll a widget into view and wait until its JavaScript has loaded (Astro removes `ssr` from the island). */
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
  const w = page.locator('.bf-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const fmtBtn = (w: Locator, k: string) => t(w, `bf-fmt-${k}`).click();
const bit = (w: Locator, i: number) => t(w, `bf-bit-${i}`);

// ---------------------------------------------------------------- the decoder and encoder against NumPy / PyTorch values
const ref = JSON.parse(readFileSync('tests/data/bitflipper-reference.json', 'utf8'));
const num = (s: string) => (s === 'nan' ? NaN : s === 'inf' ? Infinity : s === '-inf' ? -Infinity : s === '-0' ? -0 : Number(s));

test('P1.G1: decoding agrees with NumPy and PyTorch for every format', () => {
  let count = 0;
  for (const f of FORMATS) {
    for (const [b, v] of ref.decode[f.key] as [string, string][]) {
      const d = decode(f, b.split('').map(Number));
      expect(Object.is(d.value, num(v)), `${f.key} ${b}: ${d.value} vs ${v}`).toBe(true);
      count++;
    }
  }
  expect(count).toBeGreaterThan(1500);
});

test('P1.G1: encoding (nearest value, ties to even) agrees with NumPy and PyTorch', () => {
  let count = 0;
  for (const f of FORMATS) {
    for (const [x, b] of ref.encode[f.key] as [string, string][]) {
      const e = encode(f, num(x));
      expect(e.bits.join(''), `${f.key} ${x}`).toBe(b);
      count++;
    }
  }
  expect(count).toBeGreaterThan(900);
});

test('P1.G1: encode then decode is stable, and notable patterns are right', () => {
  for (const f of FORMATS) {
    for (const [b] of ref.decode[f.key] as [string, string][]) {
      const bits = b.split('').map(Number);
      const d = decode(f, bits);
      if (d.cls === 'nan' || d.cls === 'zero') continue;
      expect(encode(f, d.value).bits.join('')).toBe(b);
    }
  }
  const n = (k: Parameters<typeof fmtOf>[0]) => notable(fmtOf(k));
  expect(decode(fmtOf('fp16'), n('fp16').max).value).toBe(65504);
  expect(decode(fmtOf('e4m3'), n('e4m3').max).value).toBe(448);
  expect(decode(fmtOf('e5m2'), n('e5m2').max).value).toBe(57344);
  expect(decode(fmtOf('fp32'), n('fp32').minNormal).value).toBe(2 ** -126);
  expect(decode(fmtOf('fp32'), n('fp32').minSub).value).toBe(2 ** -149);
  expect(decode(fmtOf('fp16'), n('fp16').minSub).value).toBe(2 ** -24);
  expect(n('e4m3').inf).toBeNull();
  expect(gapUp(fmtOf('fp32'), encode(fmtOf('fp32'), 16777216).bits).gap).toBe(2);
  expect(gapUp(fmtOf('fp16'), encode(fmtOf('fp16'), 2048).bits).gap).toBe(2);
  expect(gapUp(fmtOf('fp32'), encode(fmtOf('fp32'), 1).bits).gap).toBe(2 ** -23);
  expect(decode(fmtOf('int8'), stepPattern(encode(fmtOf('int8'), 127).bits, 1)).value).toBe(-128);
});

// ---------------------------------------------------------------- the widget
test('P1.G1: defaults show −6.5 in fp32 with the formula filled in, and no errors', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'bf-pattern')).toHaveText('1 10000001 10100000000000000000000');
  await expect(t(w, 'bf-hex')).toHaveText('0xC0D00000');
  await expect(t(w, 'bf-value')).toHaveText('−6.5');
  await expect(t(w, 'bf-line-exp')).toContainText('field 129 − bias 127 = 2');
  await expect(t(w, 'bf-line-sig')).toContainText('1.625');
  await expect(t(w, 'bf-line-value')).toContainText('= −6.5');
  await expect(w.locator('[data-testid^="bf-bit-"]')).toHaveCount(32);
  await expect(bit(w, 31)).toHaveAttribute('aria-label', 'bit 31, sign');
  await expect(bit(w, 31)).toHaveAttribute('aria-pressed', 'true');
  await expect(bit(w, 30)).toHaveAttribute('aria-label', 'bit 30, exponent bit 7');
  await expect(bit(w, 22)).toHaveAttribute('aria-label', 'bit 22, fraction bit 22');
  expect(errors).toEqual([]);
});

test('P1.G1: flipping a bit by click and by keyboard changes the value', async ({ page }) => {
  const w = await open(page);
  await bit(w, 31).click();                      // clear the sign bit
  await expect(t(w, 'bf-value')).toHaveText('6.5');
  await bit(w, 31).focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'bf-value')).toHaveText('−6.5');
  await page.keyboard.press('Space');
  await expect(t(w, 'bf-value')).toHaveText('6.5');
});

test('P1.G1: 0.1 in fp32 and the typed-number box', async ({ page }) => {
  const w = await open(page);
  await t(w, 'bf-jump-tenth').click();
  await expect(t(w, 'bf-pattern')).toHaveText('0 01111011 10011001100110011001101');
  await expect(t(w, 'bf-value')).toHaveText('0.10000000149');
  await expect(t(w, 'bf-nearest')).toContainText('0.10000000149');
  await expect(t(w, 'bf-error')).toContainText('1.49e-9'.replace('e-9', '×10⁻⁹'));
  await t(w, 'bf-input').fill('0.5');
  await expect(t(w, 'bf-error')).toHaveText('exact: no rounding error');
  await t(w, 'bf-input').fill('70000');
  await fmtBtn(w, 'fp16');
  await t(w, 'bf-input').fill('70000');
  await expect(t(w, 'bf-nearest')).toContainText('rounds to ∞');
  await fmtBtn(w, 'bf16');
  await expect(t(w, 'bf-nearest')).toContainText('70144');
  await t(w, 'bf-apply').click();
  await expect(t(w, 'bf-value')).toHaveText('70144');
  await fmtBtn(w, 'e4m3');
  await t(w, 'bf-input').fill('70000');
  await expect(t(w, 'bf-nearest')).toContainText('no infinity');
});

test('P1.G1: gap, pattern + 1, subnormals and special values', async ({ page }) => {
  const w = await open(page);
  await t(w, 'bf-jump-one').click();
  await expect(t(w, 'bf-gap')).toContainText('1.19×10⁻⁷');
  await t(w, 'bf-next').click();
  await expect(t(w, 'bf-value')).toHaveText('1.0000001192');
  await fmtBtn(w, 'fp16');
  await t(w, 'bf-jump-one').click();
  await t(w, 'bf-next').click();
  await expect(t(w, 'bf-value')).toHaveText('1.000977');
  await fmtBtn(w, 'e4m3');
  await t(w, 'bf-jump-one').click();
  await t(w, 'bf-next').click();
  await expect(t(w, 'bf-value')).toHaveText('1.125');
  await t(w, 'bf-jump-max').click();
  await expect(t(w, 'bf-value')).toHaveText('448');
  await expect(t(w, 'bf-gap')).toContainText('largest finite');
  await expect(t(w, 'bf-jump-inf')).toHaveCount(0);
  await t(w, 'bf-jump-nan').click();
  await expect(t(w, 'bf-status')).toContainText('NaN');
  await fmtBtn(w, 'fp32');
  await t(w, 'bf-jump-min-normal').click();
  await t(w, 'bf-prev').click();
  await expect(t(w, 'bf-status')).toContainText('subnormal');
  await expect(t(w, 'bf-line-sig')).toContainText('no leading 1');
  await t(w, 'bf-jump-inf').click();
  await expect(t(w, 'bf-value')).toHaveText('∞');
  await t(w, 'bf-jump-neg-zero').click();
  await expect(t(w, 'bf-value')).toHaveText('−0');
});

test('P1.G1: int8 shows weights and wraps around', async ({ page }) => {
  const w = await open(page);
  await fmtBtn(w, 'int8');
  await expect(w.locator('[data-testid^="bf-bit-"]')).toHaveCount(8);
  await t(w, 'bf-jump-max').click();
  await expect(t(w, 'bf-pattern')).toHaveText('01111111');
  await t(w, 'bf-next').click();
  await expect(t(w, 'bf-value')).toHaveText('−128');
  await t(w, 'bf-input').fill('10');
  await t(w, 'bf-input').fill('300');
  await expect(t(w, 'bf-nearest')).toContainText('Out of range');
  await t(w, 'bf-input').fill('−109');
  await t(w, 'bf-apply').click();
  await expect(t(w, 'bf-pattern')).toHaveText('10010011');
  await expect(t(w, 'bf-line-sig')).toContainText('−128 + 16 + 2 + 1');
});

test('P1.G1: switching format keeps the nearest value', async ({ page }) => {
  const w = await open(page);
  await t(w, 'bf-jump-tenth').click();
  await fmtBtn(w, 'fp16');
  await expect(t(w, 'bf-value')).toHaveText('0.09997559');
  await fmtBtn(w, 'bf16');
  await expect(t(w, 'bf-value')).toHaveText('0.100098');
  await fmtBtn(w, 'e5m2');
  await expect(t(w, 'bf-value')).toHaveText('0.09375');
});

test('P1.G1: 32 bit cells fit the widget, and nothing is wider than the screen', async ({ page }) => {
  const w = await open(page);
  const box = await w.boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 0.5);
  for (const k of ['fp32', 'fp16', 'int8']) {
    await fmtBtn(w, k);
    const cells = await w.locator('[data-testid^="bf-bit-"]').all();
    for (const c of cells) {
      const b = (await c.boundingBox())!;
      expect(b.x + b.width).toBeLessThanOrEqual(box!.x + box!.width + 0.5);
      expect(b.width).toBeGreaterThanOrEqual(30);
      expect(b.height).toBeGreaterThanOrEqual(44);
    }
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('P1.G1: the lesson page itself has no horizontal overflow, even with every Go-deeper box open', async ({ page }) => {
  await page.goto(URL);
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  const vw = page.viewportSize()!.width;
  const wide = await page.evaluate((limit) => {
    const bad: string[] = [];
    document.querySelectorAll('main *').forEach((el) => {
      if (el.closest('pre, .table-wrap, .katex-display, .katex-mathml, .visually-hidden')) return;
      const r = (el as HTMLElement).getBoundingClientRect();
      if (r.width > 0 && r.right > limit + 1) bad.push(`${el.tagName}.${(el as HTMLElement).className}`);
    });
    return bad.slice(0, 5);
  }, vw);
  expect(wide).toEqual([]);
});

test('P1.G1: the lesson has its two code cells', async ({ page }) => {
  await page.goto(URL);
  await expect(page.locator('.runner')).toHaveCount(2);
});
