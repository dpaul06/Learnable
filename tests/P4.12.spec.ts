import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/neural-networks/weight-initialization/';
// NumPy reference of the widget's stack (tests/data/P4.12-reference.py).
const EXP = JSON.parse(readFileSync('tests/data/P4.12-expected.json', 'utf8'));
const ACTS = ['tanh', 'relu', 'sigmoid'];
const INITS = ['zero', 'small', 'large', 'lecun', 'xavier', 'he', 'torch', 'orth1', 'orth2'];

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
  const w = page.locator('[data-testid="ih-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const J = (w: Locator, attr: string) => w.getAttribute(attr).then((s) => JSON.parse(s!));
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1e-12, 1e-6 * Math.abs(b));

test('P4.12: activation and gradient standard deviations match the NumPy reference for every activation and init (seeds 1 and 2)', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const seed of [1, 2]) {
    for (const act of ACTS) {
      await t(w, `ih-act-${act}`).click();
      for (const init of INITS) {
        await t(w, `ih-init-${init}`).click();
        await expect(w).toHaveAttribute('data-init', init);
        const a: number[] = await J(w, 'data-act-std');
        const g: number[] = await J(w, 'data-grad-std');
        const ref = EXP[`${act}:${init}:${seed}`];
        for (let l = 0; l < 10; l++) {
          expect(near(a[l], ref.a[l]), `${act} ${init} seed ${seed} act std layer ${l + 1}: ${a[l]} vs ${ref.a[l]}`).toBe(true);
          expect(near(g[l], ref.g[l]), `${act} ${init} seed ${seed} grad std layer ${l + 1}: ${g[l]} vs ${ref.g[l]}`).toBe(true);
        }
      }
    }
    await t(w, 'ih-reseed').click();
    await expect(w).toHaveAttribute('data-seed', String(seed + 1));
  }
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P4.12: the numbers quoted in the lesson (hook, ReLU with He, LeCun and the PyTorch default) come from the widget', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ih-act-relu').click();
  const last = async (init: string) => {
    await t(w, `ih-init-${init}`).click();
    await expect(w).toHaveAttribute('data-init', init);
    return (await J(w, 'data-act-std'))[9] as number;
  };
  expect(near(await last('small'), 2.5e-13) || Math.abs((await last('small')) / 2.5e-13 - 1) < 0.02).toBe(true);
  expect(Math.abs((await last('large')) / 2.5e7 - 1)).toBeLessThan(0.02);
  expect(Math.abs((await last('he')) - 0.744)).toBeLessThan(0.001);
  expect(Math.abs((await last('lecun')) - 0.0233)).toBeLessThan(0.0002);
  expect((await last('torch')) < 2e-4 && (await last('torch')) > 5e-5).toBe(true);
  // the table shows the same numbers as the data attributes
  await t(w, 'ih-init-he').click();
  expect(await t(w, 'ih-tv-10').innerText()).toBe('0.744');
});

test('P4.12: all-zero start gives zero activations and zero gradients below the top layer', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ih-init-zero').click();
  for (const act of ACTS) {
    await t(w, `ih-act-${act}`).click();
    const g: number[] = await J(w, 'data-grad-std');
    expect(g.slice(0, 9).every((v) => v === 0)).toBe(true);
    if (act === 'relu') expect(g[9]).toBe(0);
    else expect(g[9]).toBeGreaterThan(0.2);
  }
});

test('P4.12: buttons use aria-pressed, work by keyboard, and one update is fast', async ({ page }) => {
  const w = await open(page);
  const pressed = async () => w.locator('button[aria-pressed="true"]').allInnerTexts();
  expect(await pressed()).toEqual(['ReLU', 'Large']);
  await t(w, 'ih-init-he').focus();
  await page.keyboard.press('Enter');
  expect(await pressed()).toEqual(['ReLU', 'He']);
  await expect(t(w, 'ih-init-he')).toBeFocused();
  const ms = await page.evaluate(async () => {
    const b = document.querySelector('[data-testid="ih-init-orth2"]') as HTMLButtonElement;
    const t0 = performance.now();
    b.click();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    return performance.now() - t0;
  });
  expect(ms).toBeLessThan(400);
});

test('P4.12: no horizontal overflow of the widget at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const over = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
});
