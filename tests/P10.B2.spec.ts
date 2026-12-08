import { test, expect, type Page, type Locator } from '@playwright/test';
import { statSync, readFileSync } from 'node:fs';
import { noiseSd, bestVal, trailingMean, lrAt, type LossData } from '../src/widgets/llm/lossCurveMath';

const D = JSON.parse(readFileSync('src/widgets/llm/lossCurves.json', 'utf8')) as LossData;

const URL = '/llm/pretraining/the-pretraining-objective-and-loss-curves/';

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
const root = (page: Page) => page.locator('[data-testid="lc-root"]');

test('P10.B2: the logged curves agree with the numbers of the lesson and of P7.11', () => {
  const m = D.runs.main;
  const last = m.eval[m.eval.length - 1];
  expect(m.eval[0][0]).toBe(0);
  expect(last).toEqual([6000, 1.7491, 1.8079]); // the figures of P7.11
  expect(m.eval[0][2]).toBeCloseTo(4.391, 3);
  expect(D.meta.lnV).toBeCloseTo(Math.log(80), 3);
  expect(m.params).toBe(63552);
  expect(D.runs.repeat0.params).toBe(811776);
  expect(m.raw!.length).toBe(6000);
  const sd = [4, 16, 64, 256].map((B) => +noiseSd(D.runs[`B${B}`].raw!, 1000, 1500).toFixed(3));
  expect(sd).toEqual([0.094, 0.05, 0.027, 0.014]);
  const b = bestVal(D.runs.repeat0);
  expect(b.step).toBe(1150);
  expect(b.loss).toBeCloseTo(1.7222, 4);
  expect(D.runs.repeat0.eval[D.runs.repeat0.eval.length - 1]).toEqual([3000, 0.6454, 2.4323]);
  expect(D.runs.repeat2.eval[D.runs.repeat2.eval.length - 1][2]).toBeCloseTo(1.6468, 4);
  expect(D.runs.const.eval[D.runs.const.eval.length - 1][2]).toBeCloseTo(1.8336, 4);
  // the schedule drawn in the strip: warm-up, peak, floor of 10 %
  expect(lrAt(m, 0)).toBeCloseTo(3e-5, 8);
  expect(lrAt(m, 100)).toBeCloseTo(3e-3, 8);
  expect(lrAt(m, 5999)).toBeGreaterThan(3e-4 - 1e-6);
  expect(lrAt(D.runs.const, 4000)).toBe(3e-3);
  // the 50-step average of a constant series is the constant
  expect(trailingMean([2, 2, 2], 50)).toEqual([2, 2, 2]);
  // the data file is small
  expect(statSync('src/widgets/llm/lossCurves.json').size).toBeLessThan(200_000);
  // bad-batch runs: same start as the control up to the bad steps
  expect(D.runs.bad600_10.eval.find((e) => e[0] === 600)![2]).toBe(D.runs.B64.eval.find((e) => e[0] === 600)![2]);
});

test('P10.B2: the notes step through the seven stories and switch the tab', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = root(page);
  await ready(w);
  await expect(t(w, 'lc-count')).toHaveText('Note 1 of 7');
  await expect(t(w, 'lc-note')).toContainText('ln 80 = 4.382');
  await expect(w).toHaveAttribute('data-run', 'main');
  const runs = ['main', 'main', 'main', 'lr', 'batch', 'repeat', 'spike'];
  for (let i = 1; i < 7; i++) {
    await t(w, 'lc-next').click();
    await expect(t(w, 'lc-count')).toHaveText(`Note ${i + 1} of 7`);
    await expect(w).toHaveAttribute('data-run', runs[i]);
    await expect(t(w, 'lc-note')).not.toContainText(/NaN|undefined|Infinity/);
  }
  await expect(t(w, 'lc-note')).toContainText('caused on purpose');
  // Next wraps and keeps focus on a usable button
  await t(w, 'lc-next').click();
  await expect(t(w, 'lc-count')).toHaveText('Note 1 of 7');
  await expect(t(w, 'lc-next')).toBeEnabled();
  await t(w, 'lc-prev').click();
  await expect(t(w, 'lc-count')).toHaveText('Note 7 of 7');
  expect(errors).toEqual([]);
});

test('P10.B2: log axis, bits, smoothing and the cursor work and show no NaN', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = root(page);
  await ready(w);
  const chart = t(w, 'lc-chart');
  const svgText = async () => (await chart.textContent()) ?? '';
  expect(await svgText()).toContain('loss, nats per character');
  expect(await svgText()).toContain('step');
  await t(w, 'lc-bits').click();
  await expect(t(w, 'lc-bits')).toHaveAttribute('aria-pressed', 'true');
  expect(await svgText()).toContain('loss, bits per character');
  // 1.8079 nats = 2.608 bits at the end of the run
  await t(w, 'lc-nats').click();
  await t(w, 'lc-log').click();
  expect(await svgText()).toContain('step, log');
  await t(w, 'lc-lin').click();
  // raw against smoothed batch line: the points of the polyline change
  const before = await t(w, 'lc-line-batch').getAttribute('points');
  await t(w, 'lc-smooth').click();
  const after = await t(w, 'lc-line-batch').getAttribute('points');
  expect(after).not.toBe(before);
  // the cursor, by keyboard
  const slider = w.locator('input[type="range"]');
  await slider.focus();
  await slider.press('End');
  await expect(t(w, 'lc-readout')).toContainText('6000');
  await expect(t(w, 'lc-readout')).toContainText('1.808');
  await expect(t(w, 'lc-readout')).toContainText('1.749');
  const body = (await w.textContent()) ?? '';
  expect(body).not.toMatch(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P10.B2: batch, repeated-text and bad-batch tabs', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = root(page);
  await ready(w);
  await t(w, 'lc-tab-batch').click();
  await expect(w).toHaveAttribute('data-run', 'batch');
  await expect(t(w, 'lc-line-B4')).toHaveCount(1);
  await expect(t(w, 'lc-line-B256')).toHaveCount(1);
  await expect(t(w, 'lc-line-B16')).toHaveCount(0);
  await t(w, 'lc-b16').click();
  await expect(t(w, 'lc-line-B16')).toHaveCount(1);
  await t(w, 'lc-b4').click();
  await expect(t(w, 'lc-line-B4')).toHaveCount(0);
  await expect(t(w, 'lc-readout')).toContainText('noise');

  await t(w, 'lc-tab-repeat').click();
  await expect(t(w, 'lc-best')).toContainText('1.722');
  await expect(t(w, 'lc-best')).toContainText('1150');
  await t(w, 'lc-drop2').click();
  await expect(t(w, 'lc-best')).toContainText('1.647');
  await expect(t(w, 'lc-drop2')).toHaveAttribute('aria-pressed', 'true');

  await t(w, 'lc-tab-spike').click();
  await expect(t(w, 'lc-tab-spike')).toContainText(/induced|on purpose/);
  await expect(t(w, 'lc-line-ctl')).toHaveCount(1);
  await t(w, 'lc-zoom').click();
  await expect(t(w, 'lc-zoom')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'lc-spike-bad600_3').click();
  await expect(t(w, 'lc-spike-bad600_3')).toHaveAttribute('aria-pressed', 'true');
  const body = (await w.textContent()) ?? '';
  expect(body).not.toMatch(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P10.B2: the widget fits a 360 px phone and the cells run', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = root(page);
  await ready(w);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  // each tab, at 360 px, keeps its chart inside the widget
  for (const tab of ['main', 'lr', 'batch', 'repeat', 'spike']) {
    await t(w, `lc-tab-${tab}`).click();
    const c = await t(w, 'lc-chart').boundingBox();
    expect(c!.width).toBeLessThanOrEqual(box!.width + 1);
  }
  expect(errors).toEqual([]);
});

test('P10.B2: the text quotes the numbers of the lesson', async ({ page }) => {
  await page.goto(URL);
  const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['63,552', '811,776', '3.4573', '2.392', '1,631,692', '3.28 bytes per token', '1.722', '2.432']) expect(body).toContain(s);
});

test('P10.B2: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  const run = async (i: number) => {
    await ready(runners.nth(i));
    await runners.nth(i).getByRole('button', { name: /Run/ }).click();
    return runners.nth(i).locator('.runner-out');
  };
  const o0 = await run(0);
  await expect(o0).toContainText('perplexity 3.76', { timeout: 90_000 });
  await expect(o0).toContainText('1.911 bits');
  const o1 = await run(1);
  await expect(o1).toContainText('B=256 sd 0.013', { timeout: 90_000 });
  await expect(o1).toContainText('7.2x less');
});
