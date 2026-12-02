import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { SAMPLES, NEUTRAL, apply, noiseField, betaSym, drawParams, warnings, flipH, rotate } from '../src/widgets/neural-networks/augmentFns';
import { mulberry32 } from '../src/widgets/probability/dice';

const URL = '/neural-networks/data-augmentation/';
// NumPy implementation of the same transformations (tests/data/P4.18-reference.py).
const REF = JSON.parse(readFileSync('tests/data/P4.18-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="aug-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const px = async (l: Locator) => ((await l.getAttribute('data-pixels')) ?? '').split(',').map(Number);
const sample = (id: string) => SAMPLES.find((s) => s.id === id)!;
const r3 = (a: number[]) => a.map((v) => Math.round(v * 1000) / 1000);

test('P4.18 logic: samples and every transformation match the NumPy reference', () => {
  const six = sample('d6'), day = sample('day');
  expect(six.data).toHaveLength(64);
  six.data.forEach((v, i) => expect(v).toBeCloseTo(REF.six[i], 12));
  day.data.forEach((v, i) => expect(v).toBeCloseTo(REF.day[i], 12));
  const z8 = noiseField(5, 64), z16 = noiseField(5, 768);
  z8.forEach((v, i) => expect(v).toBeCloseTo(REF.z8[i], 9));
  z16.forEach((v, i) => expect(v).toBeCloseTo(REF.z16[i], 9));
  for (const c of REF.cases) {
    const a = c.img === 'six' ? six : day;
    const k = c.kw;
    const p = { ...NEUTRAL, flip: !!k.flip, angle: k.angle ?? 0, dx: k.dx ?? 0, dy: k.dy ?? 0, saturation: k.sat ?? 1, contrast: k.contrast ?? 1,
      brightness: k.bright ?? 0, sigma: k.sigma ?? 0, cutSize: k.cut ? k.cut[0] : 0, cutRow: k.cut ? k.cut[1] : 0, cutCol: k.cut ? k.cut[2] : 0 };
    const z = k.z === 'z8' ? z8 : k.z === 'z16' ? z16 : null;
    const r = apply(a, null, p, z).data;
    expect(r).toHaveLength(c.out.length);
    r.forEach((v, i) => expect(v, `${c.name} pixel ${i}`).toBeCloseTo(c.out[i], 9));
  }
});

test('P4.18 logic: mixup blends pixels and labels with the same lambda', () => {
  const six = sample('d6'), nine = sample('d9');
  const r = apply(six, nine, { ...NEUTRAL, lambda: 0.3 }, null);
  r.data.forEach((v, i) => expect(v).toBeCloseTo(REF.mix.out[i], 12));
  expect(r.labels).toEqual([{ cls: '6', weight: 0.7 }, { cls: '9', weight: 0.3 }]);
  expect(apply(six, nine, NEUTRAL, null).labels).toEqual([{ cls: '6', weight: 1 }]);
});

test('P4.18 logic: flip twice is the identity, 180 degrees is flip plus upside down, Beta(0.4, 0.4) is U-shaped, seeds repeat', () => {
  const s = sample('d6');
  expect(flipH(flipH(s.data, 8, 8, 1), 8, 8, 1)).toEqual(s.data);
  const turned = rotate(s.data, 8, 8, 1, 180);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) expect(turned[y * 8 + x]).toBe(s.data[(7 - y) * 8 + (7 - x)]);
  const r = mulberry32(1);
  const draws = Array.from({ length: 20000 }, () => betaSym(r, 0.4));
  const mean = draws.reduce((a, b) => a + b, 0) / draws.length;
  expect(mean).toBeGreaterThan(0.48); expect(mean).toBeLessThan(0.52);
  const ends = draws.filter((v) => v < 0.1 || v > 0.9).length / draws.length;
  expect(ends).toBeGreaterThan(0.4);
  const policy = { flip: true, rotate: true, shift: true, colour: true, noise: true, cutout: true, mixup: true };
  expect(drawParams(mulberry32(3), policy, s)).toEqual(drawParams(mulberry32(3), policy, s));
  expect(noiseField(5, 64)).toEqual(noiseField(5, 64));
});

test('P4.18 logic: label warnings', () => {
  const six = sample('d6'), zero = sample('d0');
  const rot = { ...NEUTRAL, angle: 180 };
  expect(warnings(six, null, rot, apply(six, null, rot, null)).join(' ')).toContain('looks like a 9');
  const fl = { ...NEUTRAL, flip: true };
  expect(warnings(six, null, fl, apply(six, null, fl, null)).length).toBe(1);
  expect(warnings(zero, null, fl, apply(zero, null, fl, null))).toEqual([]);
  expect(warnings(six, null, NEUTRAL, apply(six, null, NEUTRAL, null))).toEqual([]);
});

test('P4.18 widget: result pixels equal the TypeScript transformation, flip button is aria-pressed', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const six = sample('d6');
  expect(await px(t(w, 'aug-result'))).toEqual(r3(six.data));
  const flip = t(w, 'aug-flip');
  await expect(flip).toHaveAttribute('aria-pressed', 'false');
  await flip.click();
  await expect(flip).toHaveAttribute('aria-pressed', 'true');
  expect(await px(t(w, 'aug-result'))).toEqual(r3(flipH(six.data, 8, 8, 1)));
  await expect(t(w, 'aug-warnings')).toContainText('mirrored 6');
  await t(w, 'aug-reset').click();
  await expect(t(w, 'aug-warnings')).toContainText('No warning');
  expect(errors).toEqual([]);
});

test('P4.18 widget: rotating a 6 by 180 warns, mixup shows two bars', async ({ page }) => {
  const w = await open(page);
  const rot = w.getByRole('slider', { name: /Rotate/ });
  await rot.fill('180');
  await expect(t(w, 'aug-warnings')).toContainText('looks like a 9');
  await t(w, 'aug-reset').click();
  const lam = w.getByRole('slider', { name: /Mixup lambda/ });
  await lam.fill('0.3');
  await expect(t(w, 'aug-bar-0')).toHaveText('0.70');
  await expect(t(w, 'aug-bar-1')).toHaveText('0.30');
  await expect(t(w, 'aug-bars')).toContainText('6 (A)');
  await expect(t(w, 'aug-bars')).toContainText('9 (B)');
});

test('P4.18 widget: random copies repeat for the same seed and draw, and change with the seed', async ({ page }) => {
  const w = await open(page);
  const grab = async () => Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map((i) => px(t(w, `aug-copy-${i}`))));
  await expect(t(w, 'aug-draw')).toHaveText('seed 7, draw 1');
  const first = await grab();
  await t(w, 'aug-again').click();
  await expect(t(w, 'aug-draw')).toHaveText('seed 7, draw 2');
  expect(await grab()).not.toEqual(first);
  await t(w, 'aug-seed').fill('8');
  await t(w, 'aug-seed').blur();
  await expect(t(w, 'aug-draw')).toHaveText('seed 8, draw 1');
  await t(w, 'aug-seed').fill('7');
  await t(w, 'aug-seed').blur();
  await expect(t(w, 'aug-draw')).toHaveText('seed 7, draw 1');
  expect(await grab()).toEqual(first);
  // With nothing allowed, every copy is the original.
  for (const k of ['rotate', 'shift', 'colour', 'noise']) await t(w, `aug-pol-${k}`).click();
  for (const c of await grab()) expect(c).toEqual(r3(sample('d6').data));
});

test('P4.18 widget: flip allowed in the random draw marks copies with a warning', async ({ page }) => {
  const w = await open(page);
  await t(w, 'aug-pol-flip').click();
  await expect(t(w, 'aug-pol-flip')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'aug-flagged')).toContainText('mirrored 6');
});

test('P4.18 widget: colour picture, saturation 0 gives grey, no overflow at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const w = await open(page);
  await t(w, 'aug-pick-day').click();
  await expect(t(w, 'aug-pick-day')).toHaveAttribute('aria-pressed', 'true');
  await w.getByRole('slider', { name: /Saturation/ }).fill('0');
  const p = await px(t(w, 'aug-result'));
  for (let i = 0; i < p.length; i += 3) {
    expect(Math.abs(p[i] - p[i + 1])).toBeLessThan(0.002);
    expect(Math.abs(p[i + 1] - p[i + 2])).toBeLessThan(0.002);
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
});
