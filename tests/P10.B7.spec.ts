import { test, expect, type Page, type Locator } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const URL = '/llm/pretraining/training-stability/';
const DATA = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/widgets/llm/stabilityData.json'), 'utf8'));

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

test('P10.B7 data: recorded curves are complete and honest', () => {
  expect(DATA.scenarios.length).toBe(6);
  expect(JSON.stringify(DATA).length).toBeLessThan(60_000);
  for (const s of DATA.scenarios) {
    for (const r of [s.fail, s.fixed]) {
      const v = s.view ?? { steps: DATA.steps, bin: DATA.bin };
      expect(r.series.loss.length).toBe(v.steps / v.bin);
      for (const v of r.series.loss) expect(v === null || Number.isFinite(v)).toBe(true);
    }
    // the first loss is near ln(80) = 4.38 for a model that starts untrained
    const first = s.fail.series.loss.find((v: number | null) => v !== null);
    expect(first).toBeGreaterThan(3.0);
    expect(first).toBeLessThan(4.6);
  }
  const nan = DATA.scenarios.find((s: any) => s.id === 'nan');
  expect(nan.fail.stoppedAt).not.toBeNull();
  expect(nan.fail.finalLoss).toBeNull();
  expect(nan.fixed.stoppedAt).toBeNull();
  expect(nan.fixed.finalLoss).not.toBeNull();
  // every other failing run runs to the end
  for (const s of DATA.scenarios.filter((x: any) => x.id !== 'nan')) expect(s.fail.stoppedAt).toBeNull();
  // the claims of the lesson about the stall and the attention scores
  const byId = (id: string) => DATA.scenarios.find((s: any) => s.id === id);
  expect(byId('stalled').fail.finalLoss).toBeGreaterThan(3.2);
  expect(byId('stalled').fixed.finalLoss).toBeLessThan(2.0);
  expect(byId('attention-growth').fail.peakDiag).toBeGreaterThan(1e4);
  expect(byId('attention-growth').fixed.peakDiag).toBeLessThan(100);
  expect(byId('attention-growth').fail.finalLoss).toBeGreaterThan(byId('attention-growth').fixed.finalLoss + 0.5);
});

test('gallery shows six tiles with a failing and a fixed curve each', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const root = page.getByTestId('sg-root');
  await ready(root);
  for (const s of DATA.scenarios) {
    const tile = page.getByTestId(`sg-tile-${s.id}`);
    await expect(tile).toBeVisible();
    await expect(page.getByTestId(`sg-${s.id}-fail`)).toHaveAttribute('d', /^M/);
    await expect(page.getByTestId(`sg-${s.id}-fixed`)).toHaveAttribute('d', /^M/);
  }
  await expect(page.getByTestId('sg-nan-stop')).toBeVisible();
  const text = await root.innerText();
  expect(text).not.toMatch(/NaN\d|undefined|Infinity/);
  expect(errors).toEqual([]);
});

test('lab: pick a failure, switch the fix on and off, change the metric', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const root = page.getByTestId('sl-root');
  await ready(root);
  await expect(root).toHaveAttribute('data-pick', DATA.scenarios[0].id);
  await expect(page.getByTestId('sl-fixed')).toHaveCount(0);
  await page.getByTestId('sl-pick-attention-growth').click();
  await expect(root).toHaveAttribute('data-pick', 'attention-growth');
  await expect(page.getByTestId('sl-fixed')).toHaveCount(0);
  await page.getByTestId('sl-fix').click();
  await expect(page.getByTestId('sl-fixed')).toHaveCount(1);
  await expect(page.getByTestId('sl-fix')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('sl-status')).toContainText('With the fix');
  await page.getByTestId('sl-metric-diag').click();
  await expect(root).toHaveAttribute('data-metric', 'diag');
  // NaN scenario has no diagnostic button, and the metric falls back to loss
  await page.getByTestId('sl-pick-nan').click();
  await expect(page.getByTestId('sl-metric-diag')).toHaveCount(0);
  await expect(root).toHaveAttribute('data-metric', 'loss');
  await expect(page.getByTestId('sl-stop')).toBeVisible();
  await expect(page.getByTestId('sl-status')).toContainText('finishes');
  await page.getByTestId('sl-fix').click();
  await expect(page.getByTestId('sl-status')).toContainText('stops at step 442');
  expect(errors).toEqual([]);
});

test('lab: arrow keys move between failures', async ({ page }) => {
  await page.goto(URL);
  const root = page.getByTestId('sl-root');
  await ready(root);
  await page.getByTestId(`sl-pick-${DATA.scenarios[0].id}`).focus();
  await page.keyboard.press('ArrowRight');
  await expect(root).toHaveAttribute('data-pick', DATA.scenarios[1].id);
});

test('gallery and lab fit at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  for (const id of ['sg-root', 'sl-root']) {
    const root = page.getByTestId(id);
    await ready(root);
    const over = await root.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over).toBeLessThanOrEqual(1);
  }
});
