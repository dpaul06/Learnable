import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/neural-networks/universal-approximation/';
// NumPy reference (lesson-plans/P4.11.md): ReLU network through the knots, and the least-squares fit of the output weights.
const EXP = JSON.parse(readFileSync('tests/data/P4.11-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="ua-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, attr: string) => Number(await w.getAttribute(attr));

test('P4.11: errors and knot values match NumPy for every target, size and mode', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const slider = w.getByRole('slider', { name: /Hidden ReLU units/ });
  for (const target of Object.keys(EXP)) {
    await t(w, `ua-target-${target}`).click();
    for (const n of Object.keys(EXP[target])) {
      await slider.fill(n);
      await expect(w).toHaveAttribute('data-n', n);
      for (const mode of ['interp', 'ls'] as const) {
        await t(w, `ua-mode-${mode}`).click();
        const [mx, mean] = EXP[target][n][mode];
        expect(Math.abs((await num(w, 'data-max')) - mx), `${target} n=${n} ${mode} max`).toBeLessThan(1e-6);
        expect(Math.abs((await num(w, 'data-mean')) - mean), `${target} n=${n} ${mode} mean`).toBeLessThan(1e-6);
        if (mode === 'interp') {
          const v: number[] = JSON.parse((await w.getAttribute('data-values'))!);
          EXP[target][n].v.forEach((y: number, i: number) => expect(Math.abs(v[i] - y)).toBeLessThan(1e-9));
        }
      }
    }
  }
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P4.11: the numbers quoted in the lesson (sin, corner on a knot, error shrinks)', async ({ page }) => {
  const w = await open(page);
  const slider = w.getByRole('slider', { name: /Hidden ReLU units/ });
  await t(w, 'ua-target-sine').click();
  const maxes: number[] = [];
  for (const n of ['2', '4', '8', '16', '32']) {
    await slider.fill(n);
    maxes.push(await num(w, 'data-max'));
  }
  expect(maxes.map((m) => m.toFixed(4))).toEqual(['1.0000', '0.2105', '0.0704', '0.0188', '0.0048']);
  await t(w, 'ua-target-kink').click();
  await slider.fill('10');
  expect(await num(w, 'data-max')).toBeLessThan(1e-12);
  await slider.fill('4');
  expect((await num(w, 'data-max')).toFixed(4)).toBe('0.0800');
});

test('P4.11: toggles use aria-pressed, hats appear, keyboard moves the slider, readouts are never NaN', async ({ page }) => {
  const w = await open(page);
  expect(await t(w, 'ua-hats').getAttribute('aria-pressed')).toBe('false');
  expect(await w.locator('path.hat').count()).toBe(0);
  await t(w, 'ua-hats').focus();
  await page.keyboard.press('Enter');
  expect(await t(w, 'ua-hats').getAttribute('aria-pressed')).toBe('true');
  expect(await w.locator('path.hat').count()).toBe(6); // n = 4 gives 5 hats, plus the legend sample
  const slider = w.getByRole('slider', { name: /Hidden ReLU units/ });
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-n', '5');
  expect(await w.locator('path.hat').count()).toBe(7);
  await slider.fill('1');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  await t(w, 'ua-target-steep').click();
  await t(w, 'ua-mode-ls').click();
  expect(await t(w, 'ua-mode-ls').getAttribute('aria-pressed')).toBe('true');
  expect(await t(w, 'ua-mode-interp').getAttribute('aria-pressed')).toBe('false');
});
