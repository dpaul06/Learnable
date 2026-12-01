import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/ml/classic-algorithms/the-kernel-trick/';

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
  const w = page.locator('[data-testid="kl-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

test('P3.B7: the widget data is the 60 made-up ring points of the lesson', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const pts = JSON.parse((await w.getAttribute('data-train'))!);
  expect(pts).toHaveLength(60);
  const z = (p: { x: number; y: number }) => p.x * p.x + p.y * p.y;
  const inner = pts.filter((p: { label: number }) => p.label === -1).map(z);
  const outer = pts.filter((p: { label: number }) => p.label === 1).map(z);
  // The lesson quotes: inner z below 1.59, outer z above 2.84 (seed 1).
  expect(Math.max(...inner)).toBeCloseTo(1.594, 3);
  expect(Math.min(...outer)).toBeCloseTo(2.847, 3);
  expect(errors).toEqual([]);
});

test('P3.B7: plane height sets the circle radius and the correct count', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'kl-correct')).toHaveText('60');
  await expect(t(w, 'kl-radius')).toHaveText('1.48');
  const h = w.getByRole('slider', { name: 'Plane height z' });
  await h.fill('1');
  await expect(t(w, 'kl-radius')).toHaveText('1');
  await expect(t(w, 'kl-correct')).not.toHaveText('60');
  await expect(t(w, 'kl-status')).toContainText('too low');
  await h.fill('5');
  await expect(t(w, 'kl-status')).toContainText('too high');
  await h.fill('1.6');
  await expect(t(w, 'kl-correct')).toHaveText('60');
});

test('P3.B7: Play lifts the rings and Lift amount drives the plane height in the picture', async ({ page }) => {
  const w = await open(page);
  const lift = w.getByRole('slider', { name: /Lift amount/ });
  await lift.fill('0');
  const flat = await t(w, 'kl-plane').getAttribute('points');
  await lift.fill('1');
  const lifted = await t(w, 'kl-plane').getAttribute('points');
  expect(flat).not.toEqual(lifted);
  await t(w, 'kl-play').click();
  await expect(lift).toHaveValue('1', { timeout: 5000 });
});

test('P3.B7: the RBF view matches NumPy kernel ridge regression (lambda 0.1) with 4 mislabeled points', async ({ page }) => {
  const w = await open(page);
  await t(w, 'kl-mode-rbf').click();
  const g = w.getByRole('slider', { name: /Width setting/ });
  // Clean labels: all correct at gamma = 1.
  await g.fill('0');
  await expect(t(w, 'kl-acc-train')).toHaveText('100%');
  await expect(t(w, 'kl-acc-test')).toHaveText('100%');
  await expect(t(w, 'kl-flipring')).toHaveCount(0);
  await t(w, 'kl-flip').check();
  await expect(t(w, 'kl-flipring')).toHaveCount(4);
  await expect(w.locator('svg[role="img"]').first()).toHaveAttribute('aria-label', /kernel ridge, λ = 0.1/);
  const cases: [string, string, string, string][] = [
    ['-1', '0.1', '93%', '100%'],
    ['1', '10', '100%', '95%'],
    ['2', '100', '100%', '96%'],
  ];
  for (const [lg, gamma, tr, te] of cases) {
    await g.fill(lg);
    await expect(t(w, 'kl-gamma')).toHaveText(gamma);
    await expect(t(w, 'kl-acc-train')).toHaveText(tr);
    await expect(t(w, 'kl-acc-test')).toHaveText(te);
  }
});

test('P3.B7: widget works at phone width, no horizontal overflow, markers differ in shape', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(await w.locator('svg circle.pin').count()).toBeGreaterThan(0);
  expect(await w.locator('svg rect.pout').count()).toBeGreaterThan(0);
});

test('P3.B7: Lite Mode starts fully lifted and the button toggles without animation', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const w = await open(page);
  const lift = w.getByRole('slider', { name: /Lift amount/ });
  await expect(lift).toHaveValue('1');
  await t(w, 'kl-play').click();
  await expect(lift).toHaveValue('0');
});
