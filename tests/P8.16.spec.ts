import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import {
  greenTable, cumulative, generate, edit, score, zScore, detectionRate, sample, entropyBits, V, TRIALS, type Dist,
} from '../src/widgets/generative/watermarkFns';
import { PHONE_MS } from './phone-budget';

const URL = '/generative/ethics-of-generative-media/';
const ref = JSON.parse(readFileSync('tests/data/P8.16-reference.json', 'utf8')) as {
  green: Record<string, Record<string, number[]>>;
  sample: { raw: number[]; edited: number[]; raw_score: [number, number]; edited_score: [number, number] };
  rates: { T: number; delta: number; edit: number; gamma: number; dist: Dist; seed: number; hit: number; meanZ: number }[];
  longrun: { delta: number; gamma: number; dist: Dist; frac: number }[];
};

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

test('P8.16: green lists and the sample match the NumPy reference', () => {
  for (const g of ['0.25', '0.5']) {
    const tab = greenTable(Number(g));
    for (const [prev, ids] of Object.entries(ref.green[g])) {
      const mine = Array.from({ length: V }, (_, k) => k).filter((k) => tab[Number(prev) * V + k] === 1);
      expect(mine).toEqual(ids);
    }
  }
  const cum = cumulative('varied', 0.5, 2), plain = cumulative('varied', 0.5, 0);
  const raw = generate(60, cum, 12345);
  expect(raw).toEqual(ref.sample.raw);
  expect(edit(raw, 0.2, plain, 12345).tokens).toEqual(ref.sample.edited);
  const s = score(raw, 0.5);
  expect(s.green).toBe(ref.sample.raw_score[0]);
  expect(s.z).toBeCloseTo(ref.sample.raw_score[1], 9);
});

test('P8.16: detection rates over 200 seeded samples match the NumPy reference', () => {
  expect(TRIALS).toBe(200);
  for (const r of ref.rates) {
    const d = detectionRate({ T: r.T, delta: r.delta, edit: r.edit, gamma: r.gamma, dist: r.dist }, r.seed);
    expect(Math.abs(d.hit - r.hit)).toBeLessThanOrEqual(1);
    expect(d.meanZ).toBeCloseTo(r.meanZ, 1);
  }
});

test('P8.16: long-run green share equals the exact Markov-chain value from NumPy', () => {
  for (const r of ref.longrun) {
    const cum = cumulative(r.dist, r.gamma, r.delta);
    const toks = generate(60000, cum, 99);
    const g = score(toks, r.gamma).green / 60000;
    expect(Math.abs(g - r.frac)).toBeLessThan(0.01);
  }
});

test('P8.16: the numbers quoted in the lesson', () => {
  expect(zScore(70, 100, 0.5)).toBeCloseTo(4, 12);
  expect(zScore(55, 100, 0.5)).toBeCloseTo(1, 12);
  expect(zScore(16, 16, 0.5)).toBeCloseTo(4, 12);
  expect(zScore(118, 200, 0.5)).toBeCloseTo(2.5456, 3);
  expect(zScore(0, 0, 0.5)).toBe(0);
  expect(entropyBits('predictable')).toBeLessThan(entropyBits('varied'));
  const s = sample({ T: 100, delta: 2, edit: 0, gamma: 0.5, dist: 'varied' }, 3);
  expect(s.tokens).toHaveLength(100);
  expect(Number.isFinite(s.z)).toBe(true);
  // 30% edits at T = 100: about a third of samples flagged; no edits: all flagged; plain text: none
  expect(detectionRate({ T: 100, delta: 2, edit: 0, gamma: 0.5, dist: 'varied' }, 7).hit).toBeGreaterThan(190);
  const e30 = detectionRate({ T: 100, delta: 2, edit: 0.3, gamma: 0.5, dist: 'varied' }, 7).rate;
  expect(e30).toBeGreaterThan(0.25);
  expect(e30).toBeLessThan(0.5);
  expect(detectionRate({ T: 100, delta: 0, edit: 0, gamma: 0.5, dist: 'varied' }, 7).hit).toBe(0);
  expect(detectionRate({ T: 100, delta: 2, edit: 0, gamma: 0.5, dist: 'predictable' }, 7).rate).toBeLessThan(0.2);
});

test('P8.16: the watermark widget responds to its controls', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="wm-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-t', '100');
  await expect(t(w, 'wm-verdict')).toContainText('Flagged');
  await expect(t(w, 'wm-hit')).toContainText('of 200');
  await expect(t(w, 'wm-plain-hit')).toHaveText('0 of 200');
  const z1 = Number(await w.getAttribute('data-z'));
  expect(z1).toBeGreaterThan(4);
  await t(w, 'wm-delta').fill('0');
  await expect(t(w, 'wm-truth')).toContainText('no watermark');
  await expect(t(w, 'wm-verdict')).toContainText('Not flagged');
  await t(w, 'wm-delta').fill('2');
  await t(w, 'wm-e').fill('60');
  await expect(t(w, 'wm-e-out')).toHaveText('60%');
  await expect(t(w, 'wm-hit')).toHaveText(/^[0-5] of 200$/);
  await t(w, 'wm-e').fill('0');
  await t(w, 'wm-dist-predictable').click();
  await expect(t(w, 'wm-dist-predictable')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'wm-gamma-0.25').click();
  await expect(w).toHaveAttribute('data-t', '100');
  await t(w, 'wm-t').fill('400');
  await expect(t(w, 'wm-t-out')).toHaveText('400');
  expect(await w.locator('svg.strip rect').count()).toBe(400);
  expect(await page.locator('body').innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P8.16: widgets fit a phone and update quickly under CPU throttling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const w = page.locator('[data-testid="wm-root"]');
  await ready(w);
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await t(w, 'wm-t').fill('400');
  await t(w, 'wm-e').fill('30');
  const ms = await page.evaluate(async () => {
    const el = document.querySelector('[data-testid="wm-new"]') as HTMLButtonElement;
    const t0 = performance.now();
    el.click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t0;
  });
  console.log('P8.16 watermark update at 4x throttle (T=400):', Math.round(ms), 'ms');
  expect(ms).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const m = page.locator('[data-testid="hm-root"]');
  await ready(m);
  expect(await m.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});

test('P8.16: the harms map shows a card for each harm, by keyboard too', async ({ page }) => {
  await page.goto(URL);
  const m = page.locator('[data-testid="hm-root"]');
  await ready(m);
  await expect(m).toHaveAttribute('data-harm', 'intimate');
  for (const id of ['fraud', 'trust', 'bias', 'privacy', 'work']) {
    await t(m, `hm-${id}`).click();
    await expect(m).toHaveAttribute('data-harm', id);
    await expect(t(m, 'hm-card')).toContainText('What they cannot do');
  }
  await t(m, 'hm-bias').focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(m).toHaveAttribute('data-harm', 'privacy');
});

test('P8.16 Python cells run in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  const expected = ['T= 16 green= 16 z= 4.00 p=3.2e-05', 'T=100 0.35', 'fake   1.0%: caught   99.0, false   99.0, right  50.0%'];
  for (let i = 0; i < 3; i++) {
    await ready(runners.nth(i));
    await runners.nth(i).getByRole('button', { name: /Run/ }).click();
    const out = runners.nth(i).locator('.runner-out');
    if (i === 1) await expect(out).toContainText('100  ', { timeout: 90_000 });
    else await expect(out).toContainText(expected[i], { timeout: 90_000 });
  }
});
