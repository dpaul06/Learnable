import { test, expect, type Page, type Locator } from '@playwright/test';

// P1.D2 Random variables: the PDF and CDF linked widget, and the lesson's code cells.
const URL = '/math/probability/random-variables/';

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
const txt = async (l: Locator) => ((await l.textContent()) ?? '').replace(/\s+/g, ' ');
const bnum = async (l: Locator) => parseFloat(((await l.locator('b').last().textContent()) ?? '').split('=').pop()!.replace('−', '-'));

async function open(page: Page) {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.pc-widget');
  await ready(w);
  return w;
}
const setSlider = async (w: Locator, i: number, v: number) => {
  await w.locator('input[type=range]').nth(i).fill(String(v));
};

test('P1.D2 widget: die at x = 3 counts the jump (right-continuous) and says so', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w.getByTestId('pc-P')).toContainText('3/6 = 0.5');
  await expect(w.getByTestId('pc-count')).toContainText('1, 2, 3');
  await expect(w.getByTestId('pc-status')).toHaveAttribute('data-state', 'jump');
  await expect(w.getByTestId('pc-status')).toContainText('0.3333');
  await setSlider(w, 0, 2.75);
  await expect(w.getByTestId('pc-status')).toHaveAttribute('data-state', 'flat');
  await expect(w.getByTestId('pc-P')).toContainText('2/6');
  await expect(w.getByTestId('pc-px')).toContainText('0');
  await setSlider(w, 0, 0.5);
  await expect(w.getByTestId('pc-status')).toHaveAttribute('data-state', 'below');
  await setSlider(w, 0, 6.5);
  await expect(w.getByTestId('pc-status')).toHaveAttribute('data-state', 'above');
  await expect(w.getByTestId('pc-P')).toContainText('1');
  expect(errors).toEqual([]);
});

test('P1.D2 widget: two dice F(7) = 21/36 and P(4 < X <= 7) = 15/36', async ({ page }) => {
  const w = await open(page);
  await w.getByTestId('pc-p-two').click();
  await setSlider(w, 0, 7);
  await expect(w.getByTestId('pc-P')).toContainText('21/36 = 0.5833');
  await w.getByTestId('pc-mode-int').click();
  await expect(w.getByTestId('pc-Fa')).toContainText('6/36 = 0.1667');
  await expect(w.getByTestId('pc-P')).toContainText('15/36 = 0.4167');
  await expect(w.getByTestId('pc-count')).toContainText('5, 6, 7');
  expect(await w.locator('[data-sel="1"]').count()).toBe(3);
});

test('P1.D2 widget: continuous presets give the lesson numbers', async ({ page }) => {
  const w = await open(page);
  await w.getByTestId('pc-p-exp').click();
  await w.getByTestId('pc-mode-int').click();
  await expect(w.getByTestId('pc-P')).toContainText('0.2325');
  await w.getByTestId('pc-mode-left').click();
  await setSlider(w, 0, 1);
  await expect(w.getByTestId('pc-P')).toContainText('0.6321');
  await expect(w.getByTestId('pc-dens')).toContainText('0.3679');
  await expect(w.getByTestId('pc-px')).toContainText('0');
  await w.getByTestId('pc-p-u05').click();
  await setSlider(w, 0, 0.25);
  await expect(w.getByTestId('pc-P')).toContainText('0.5');
  await expect(w.getByTestId('pc-dens')).toContainText('2');
  await expect(w.getByTestId('pc-status')).toHaveAttribute('data-state', 'tall');
  await w.getByTestId('pc-p-gauss').click();
  await w.getByTestId('pc-mode-int').click();
  await expect(w.getByTestId('pc-P')).toContainText('0.6827');
  await setSlider(w, 0, -2); await setSlider(w, 1, 2);
  await expect(w.getByTestId('pc-P')).toContainText('0.9545');
  await w.getByTestId('pc-p-u2').click();
  await expect(w.getByTestId('pc-P')).toContainText('0.5');
});

test('P1.D2 widget: keyboard on the dot, dragging on the plot, a <= b always', async ({ page }) => {
  const w = await open(page);
  const dot = w.getByTestId('pc-dot-b');
  await dot.focus();
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-b', '3.25');
  await page.keyboard.press('PageDown');
  await expect(w).toHaveAttribute('data-b', '2.25');
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-b', '7');
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-b', '0');
  await w.getByTestId('pc-top').scrollIntoViewIfNeeded();
  const box = (await w.getByTestId('pc-top').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  const b = parseFloat((await w.getAttribute('data-b'))!);
  expect(b).toBeGreaterThan(3.5);
  expect(b).toBeLessThan(6);
  await w.getByTestId('pc-mode-int').click();
  await w.getByTestId('pc-dot-a').focus();
  await page.keyboard.press('End');
  expect(parseFloat((await w.getAttribute('data-a'))!)).toBeLessThanOrEqual(parseFloat((await w.getAttribute('data-b'))!));
  await expect(w.getByTestId('pc-status')).toHaveAttribute('data-state', /empty|jump|flat/);
});

test('P1.D2 widget: every distribution and mode stays inside the screen with sensible numbers', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const k of ['die', 'two', 'u2', 'u05', 'exp', 'gauss']) {
    for (const m of ['left', 'int']) {
      await w.getByTestId(`pc-p-${k}`).click();
      await w.getByTestId(`pc-mode-${m}`).click();
      const p = await bnum(w.getByTestId('pc-P'));
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
      const box = (await w.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
      expect(await w.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});

test('P1.D2 widget works in Lite Mode and dark mode', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('lml-lite', 'on'); } catch {} });
  await page.emulateMedia({ colorScheme: 'dark' });
  const w = await open(page);
  await expect(page.locator('html')).toHaveAttribute('data-lite', 'true');
  await w.getByTestId('pc-p-gauss').click();
  await expect(w.getByTestId('pc-P')).toContainText('0.8413');
});

test('P1.D2 code cells run and match the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads the Python runtime from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const a = page.locator('.runner').filter({ hasText: 'PMF, CDF and a function of X' });
  await ready(a);
  await a.getByRole('button', { name: /Run/ }).click();
  await expect(a.locator('.runner-out')).toContainText('F(7) = 7/12 = 0.5833', { timeout: 90_000 });
  const b = page.locator('.runner').filter({ hasText: 'density as the slope' });
  await ready(b);
  await b.getByRole('button', { name: /Run/ }).click();
  await expect(b.locator('.runner-out')).toContainText('median of the exponential: ln 2 = 0.6931', { timeout: 90_000 });
});
