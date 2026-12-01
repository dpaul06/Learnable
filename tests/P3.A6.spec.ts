import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/ml/core-concepts/regularization-l1-and-l2/';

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
  const w = page.locator('.rg-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const T = (w: Locator) => w.getByRole('slider', { name: /^Size t/ });
const W1 = (w: Locator) => w.getByRole('slider', { name: /^Unconstrained minimum, w₁/ });
const W2 = (w: Locator) => w.getByRole('slider', { name: /^Unconstrained minimum, w₂/ });

test('P3.A6: the page renders with its title and widget', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Regularization: L1 and L2');
  await ready(page.locator('.rg-widget'));
  expect(errors).toEqual([]);
});

test('P3.A6: defaults: L1 lands on the corner (1.5, 0), L2 at (1.354, 0.647), matching penalties 3.44 and 2.41', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'rg-w1')).toHaveText('(1.5, 0)');
  await expect(t(w, 'rg-w2')).toHaveText('(1.354, 0.647)');
  await expect(t(w, 'rg-loss1')).toHaveText('2.392');
  await expect(t(w, 'rg-loss2')).toHaveText('1.719');
  await expect(t(w, 'rg-lam1')).toHaveText('3.44');
  await expect(t(w, 'rg-lam2')).toHaveText('2.41');
  await expect(t(w, 'rg-halo')).toHaveCount(1);
  await expect(t(w, 'rg-status1')).toContainText('w₂ is exactly 0');
  await expect(t(w, 'rg-status1')).toHaveClass(/good/);
});

test('P3.A6: round contours near the w₁ axis and on the diagonal', async ({ page }) => {
  const w = await open(page);
  await t(w, 'rg-shape-round').click();
  await t(w, 'rg-preset-2.2').click();
  await expect(t(w, 'rg-w1')).toHaveText('(1.5, 0)');
  await expect(t(w, 'rg-w2')).toHaveText('(1.463, 0.332)');
  await t(w, 'rg-preset-1.8').click();
  await expect(t(w, 'rg-w1')).toHaveText('(0.75, 0.75)');
  await expect(t(w, 'rg-w2')).toHaveText('(1.061, 1.061)');
  await expect(t(w, 'rg-halo')).toHaveCount(0);
  await expect(t(w, 'rg-status1')).toContainText('not at a corner');
});

test('P3.A6: the size t: small t shrinks hard, large t leaves w* alone', async ({ page }) => {
  const w = await open(page);
  await t(w, 'rg-shape-round').click();
  await t(w, 'rg-preset-2.2').click();
  await T(w).fill('0.5');
  await expect(t(w, 'rg-w1')).toHaveText('(0.5, 0)');
  await expect(t(w, 'rg-w2')).toHaveText('(0.488, 0.111)');
  await T(w).fill('3');
  await expect(t(w, 'rg-w1')).toHaveText('(2.2, 0.5)');
  await expect(t(w, 'rg-w2')).toHaveText('(2.2, 0.5)');
  await expect(t(w, 'rg-lam1')).toHaveText('0');
  await expect(t(w, 'rg-status1')).toContainText('does nothing');
  await expect(t(w, 'rg-status2')).toContainText('does nothing');
});

test('P3.A6: the sliders and the arrow keys move w*', async ({ page }) => {
  const w = await open(page);
  await W1(w).fill('1');
  await W2(w).fill('-1');
  await expect(t(w, 'rg-wstar')).toHaveText('(1, −1)');
  await t(w, 'rg-handle').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowUp');
  const txt = await t(w, 'rg-wstar').textContent();
  expect(txt).toBe('(1.1, −0.5)');
});

test('P3.A6: dragging w* with the mouse works', async ({ page }) => {
  const w = await open(page);
  await t(w, 'rg-svg').scrollIntoViewIfNeeded();
  const svg = (await t(w, 'rg-svg').boundingBox())!;
  const hb = (await t(w, 'rg-handle').boundingBox())!;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(svg.x + svg.width * 0.3, svg.y + svg.height * 0.3, { steps: 6 });
  await page.mouse.up();
  const txt = (await t(w, 'rg-wstar').textContent())!.replace(/−/g, '-');
  const m = txt.match(/\((-?[\d.]+), (-?[\d.]+)\)/)!;
  expect(+m[1]).toBeLessThan(0);
  expect(+m[2]).toBeGreaterThan(0);
});

test('P3.A6: every setting shows finite numbers and the shapes are drawn', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const shape of ['round', 'tall', 'tilt']) {
    await t(w, `rg-shape-${shape}`).click();
    for (const x of ['2.2', '1.8', '-1.5']) {
      await t(w, `rg-preset-${x}`).click();
      for (const tv of ['0.1', '1', '2.5', '3.5']) {
        await T(w).fill(tv);
        const txt = await w.innerText();
        expect(txt, `${shape} ${x} ${tv}`).not.toMatch(/NaN|Infinity|undefined/);
      }
    }
  }
  await expect(t(w, 'rg-disc')).toHaveCount(1);
  await expect(t(w, 'rg-diamond')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('P3.A6: the widget fits the screen and an update stays fast', async ({ page }) => {
  const w = await open(page);
  const vw = page.viewportSize()!.width;
  const box = (await w.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(vw + 1);
  const ms = await page.evaluate(async () => {
    const slider = document.querySelector('.rg-widget input[type=range]') as HTMLInputElement;
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) {
      slider.value = String(0.5 + (i % 5) * 0.5);
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
    return (performance.now() - t0) / 20;
  });
  expect(ms).toBeLessThan(150);
});
