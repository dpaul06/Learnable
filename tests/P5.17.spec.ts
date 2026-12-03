import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/vision/adversarial-examples-and-robustness/';
// Reference values from a NumPy run of the P4.10 network (scripts/p5-17-adversarial.py): probabilities before and after FGSM at eps 0.1.
type Exp = { digit: number; test: number; eps: number; probsClean: number[]; probsAdv: number[] };
const EXP: Exp[] = JSON.parse(readFileSync('tests/data/P5.17-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="aef-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const attr = async (w: Locator, a: string) => JSON.parse((await w.getAttribute(a)) ?? 'null');
async function setEps(w: Locator, v: string) { await t(w, 'aef-eps').fill(v); }
async function select(w: Locator, e: Exp) {
  await t(w, `aef-digit-${e.digit}`).click();
  for (let i = 0; i < 3 && Number(await w.getAttribute('data-test')) !== e.test; i++) await t(w, 'aef-other').click();
  expect(Number(await w.getAttribute('data-test'))).toBe(e.test);
}

test('P5.17: probabilities before and after FGSM match NumPy', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const e of EXP) {
    await select(w, e);
    await setEps(w, '0.1');
    const p0: number[] = await attr(w, 'data-p0');
    const p1: number[] = await attr(w, 'data-p1');
    e.probsClean.forEach((v, k) => expect(p0[k]).toBeCloseTo(v, 4));
    e.probsAdv.forEach((v, k) => expect(p1[k]).toBeCloseTo(v, 4));
  }
  expect(errors).toEqual([]);
});

test('P5.17: the hook of the lesson (first test 2, eps 0.1 gives 3)', async ({ page }) => {
  const w = await open(page);
  expect(await w.getAttribute('data-digit')).toBe('2');
  expect(await w.getAttribute('data-test')).toBe('0');
  await setEps(w, '0.1');
  expect(await w.getAttribute('data-pred0')).toBe('2');
  expect(await w.getAttribute('data-pred1')).toBe('3');
  expect(await w.getAttribute('data-flipped')).toBe('true');
  const p0: number[] = await attr(w, 'data-p0');
  const p1: number[] = await attr(w, 'data-p1');
  expect(p0[2]).toBeCloseTo(0.997, 2);
  expect(p1[3]).toBeCloseTo(0.959, 2);
  await setEps(w, '0.05');
  expect((await attr(w, 'data-p1'))[2]).toBeCloseTo(0.81, 2);
  // 48 of 64 pixels change: the others are already at the limit of the range 0 to 1
  expect(Number(await w.getAttribute('data-changed'))).toBe(48);
});

test('P5.17: eps 0 changes nothing, the flip button finds the smallest flipping epsilon, random signs differ', async ({ page }) => {
  const w = await open(page);
  await setEps(w, '0');
  expect(Number(await w.getAttribute('data-changed'))).toBe(0);
  expect(await w.getAttribute('data-flipped')).toBe('false');
  const flipAt = Number(await w.getAttribute('data-flip-at'));
  expect(flipAt).toBeCloseTo(0.07, 3);   // first test 2: smallest FGSM epsilon on the 0.005 grid
  await t(w, 'aef-jump').click();
  expect(await w.getAttribute('data-flipped')).toBe('true');
  expect(Number(await w.getAttribute('data-eps'))).toBeCloseTo(0.07, 3);
  // random signs of the same size do not flip this digit
  await t(w, 'aef-random').click();
  expect(await w.getAttribute('data-mode')).toBe('random');
  expect(await t(w, 'aef-random').getAttribute('aria-pressed')).toBe('true');
  expect(await w.getAttribute('data-flipped')).toBe('false');
});

test('P5.17: the slider works with the keyboard and the readout is a status region', async ({ page }) => {
  const w = await open(page);
  await setEps(w, '0.1');
  await t(w, 'aef-eps').focus();
  await page.keyboard.press('ArrowRight');
  expect(Number(await w.getAttribute('data-eps'))).toBeCloseTo(0.11, 3);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(Number(await w.getAttribute('data-eps'))).toBeCloseTo(0.09, 3);
  await expect(t(w, 'aef-readout')).toHaveAttribute('role', 'status');
});

test('P5.17: at 360 px nothing overflows and the widget answers within 300 ms with the CPU slowed 4 times', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const over = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await w.evaluate(async (root) => {
    const input = root.querySelector('[data-testid="aef-eps"]') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    let worst = 0;
    for (const v of ['0.03', '0.17', '0.32', '0.08', '0.45']) {
      const t0 = performance.now();
      setter.call(input, v);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      worst = Math.max(worst, performance.now() - t0);
    }
    return worst;
  });
  console.log('P5.17 worst slider update at 4x throttle (ms):', Math.round(ms));
  expect(ms).toBeLessThan(300);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('P5.17: the in-browser code cells run and print the numbers of the lesson', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto(URL);
  const cells = page.locator('[data-testid="adv-runner"]');
  await ready(cells.first());
  const done = [/test accuracy: 264 of 270/, /0\.30\s+100\.0%\s+17\.2%/, /0\.20\s+94\.7%\s+98\.9%/];
  for (let i = 0; i < 3; i++) {
    const c = cells.nth(i);
    await c.scrollIntoViewIfNeeded();
    await c.getByRole('button', { name: /Run/ }).click();
    await expect(c.locator('pre.runner-out')).toContainText(done[i], { timeout: 120_000 });
  }
  const text = (await cells.nth(0).locator('pre.runner-out').innerText()) + (await cells.nth(1).locator('pre.runner-out').innerText()) + (await cells.nth(2).locator('pre.runner-out').innerText());
  expect(text).toContain('test accuracy: 264 of 270');
  expect(text).toMatch(/FGSM 0\.10:\s+3 \(95\.9%\)/);
  expect(text).toMatch(/0\.10\s+45\.1%\s+2\.4%/);
  expect(text).toMatch(/0\.10\s+45\.1%\s+50\.4%/);
});
