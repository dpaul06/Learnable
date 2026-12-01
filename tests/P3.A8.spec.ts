import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/ml/core-concepts/softmax-regression/';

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

async function openBars(page: Page) {
  await page.goto(URL);
  const w = page.locator('.slb');
  await ready(w);
  return w;
}
async function openMap(page: Page) {
  await page.goto(URL);
  const w = page.locator('.srm');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const slider = (w: Locator, name: RegExp) => w.getByRole('slider', { name });

test('P3.A8: the preset (2, 1, 0.1) gives the lesson probabilities, loss and gradient', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openBars(page);
  for (const [i, v] of ['0.6590', '0.2424', '0.0986'].entries()) await expect(t(w, `slb-p-${i}`)).toHaveText(v);
  await expect(t(w, 'slb-sum')).toHaveText('1.0000');
  await expect(t(w, 'slb-top')).toHaveText('class A');
  await expect(t(w, 'slb-loss')).toHaveText('0.4170');
  await expect(t(w, 'slb-grad')).toHaveText('−0.3410, 0.2424, 0.0986');
  expect(errors).toEqual([]);
});

test('P3.A8: choosing another true class changes the loss and the gradient', async ({ page }) => {
  const w = await openBars(page);
  await t(w, 'slb-true-1').click();
  await expect(t(w, 'slb-loss')).toHaveText('1.4170');
  await expect(t(w, 'slb-grad')).toHaveText('0.6590, −0.7576, 0.0986');
});

test('P3.A8: preset (1, 2, 3) with the third class true gives 0.4076', async ({ page }) => {
  const w = await openBars(page);
  await t(w, 'slb-preset-(1, 2, 3)').click();
  await t(w, 'slb-true-2').click();
  await expect(t(w, 'slb-probs')).toHaveText('0.0900, 0.2447, 0.6652');
  await expect(t(w, 'slb-loss')).toHaveText('0.4076');
  await expect(t(w, 'slb-grad')).toHaveText('0.0900, 0.2447, −0.3348');
});

test('P3.A8: shifting every logit by c changes nothing, even at +1000 and −1000', async ({ page }) => {
  const w = await openBars(page);
  const shift = slider(w, /^Shift c/);
  for (const c of ['1000', '-1000', '37']) {
    await shift.fill(c);
    await expect(t(w, 'slb-probs')).toHaveText('0.6590, 0.2424, 0.0986');
    await expect(t(w, 'slb-loss')).toHaveText('0.4170');
    await expect(t(w, 'slb-sum')).toHaveText('1.0000');
    const text = await w.innerText();
    expect(text).not.toMatch(/NaN|Infinity|∞/);
  }
  await shift.fill('1000');
  await expect(t(w, 'slb-shifted')).toHaveText('1002.0, 1001.0, 1000.1');
});

test('P3.A8: equal logits give equal probabilities and the loss ln 3', async ({ page }) => {
  const w = await openBars(page);
  await t(w, 'slb-preset-all equal').click();
  await expect(t(w, 'slb-probs')).toHaveText('0.3333, 0.3333, 0.3333');
  await expect(t(w, 'slb-loss')).toHaveText('1.0986');
});

test('P3.A8: four classes add to 1, and temperature sharpens or flattens', async ({ page }) => {
  const w = await openBars(page);
  await t(w, 'slb-k-4').click();
  await expect(t(w, 'slb-probs')).toHaveText('0.6381, 0.2347, 0.0954, 0.0318');
  await expect(t(w, 'slb-sum')).toHaveText('1.0000');
  await t(w, 'slb-k-3').click();
  const temp = slider(w, /^Temperature/);
  await temp.fill('2');
  await expect(t(w, 'slb-probs')).toHaveText('0.5017, 0.3043, 0.1940');
  await temp.fill('0.5');
  await expect(t(w, 'slb-probs')).toHaveText('0.8638, 0.1169, 0.0193');
  await temp.fill('0.1');
  await expect(t(w, 'slb-top')).toHaveText('class A');
});

test('P3.A8: a logit slider works by keyboard and lowers the other probabilities', async ({ page }) => {
  const w = await openBars(page);
  const zb = slider(w, /^Logit z for class B/);
  await zb.focus();
  await zb.press('End');
  await expect(t(w, 'slb-top')).toHaveText('class B');
  await zb.press('Home');
  await expect(t(w, 'slb-top')).toHaveText('class A');
});

test('P3.A8: the decision map gives the trained model probabilities at four query points', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openMap(page);
  await expect(t(w, 'srm-p')).toHaveText('0.0753, 0.5164, 0.4083');
  await expect(t(w, 'srm-top')).toHaveText('B');
  const x1 = slider(w, /^Query x₁/);
  const x2 = slider(w, /^Query x₂/);
  await x1.fill('2'); await x2.fill('-1');
  await expect(t(w, 'srm-p')).toHaveText('0.0003, 0.9849, 0.0148');
  await expect(t(w, 'srm-top')).toHaveText('B');
  await x1.fill('-2');
  await expect(t(w, 'srm-p')).toHaveText('0.9893, 8.1e−5, 0.0106');
  await expect(t(w, 'srm-top')).toHaveText('A');
  await x1.fill('0'); await x2.fill('2');
  await expect(t(w, 'srm-p')).toHaveText('0.0031, 0.0237, 0.9732');
  await expect(t(w, 'srm-top')).toHaveText('C');
  expect(errors).toEqual([]);
});

test('P3.A8: the map shows 24 points that can be hidden, and a tap moves the query', async ({ page }) => {
  const w = await openMap(page);
  await expect(w.locator('.pt')).toHaveCount(24);
  await t(w, 'srm-data').uncheck();
  await expect(w.locator('.pt')).toHaveCount(0);
  await t(w, 'srm-data').check();
  const box = await t(w, 'srm-map').boundingBox();
  await t(w, 'srm-map').click({ position: { x: box!.width * 0.5, y: box!.height * 0.15 } });
  await expect(t(w, 'srm-top')).toHaveText('C');
});

test('P3.A8: both widgets fit the screen', async ({ page }) => {
  await page.goto(URL);
  for (const sel of ['.slb', '.srm']) {
    const w = page.locator(sel);
    await ready(w);
    const fits = await w.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    expect(fits).toBe(true);
  }
});

test('P3.A8: the code cells print the numbers quoted in the lesson', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const a = page.locator('.runner').filter({ hasText: 'softmax properties, two classes' });
  await ready(a);
  await a.getByRole('button', { name: /Run/ }).click();
  await expect(a.locator('.runner-out')).toContainText('p        : [0.659  0.2424 0.0986]', { timeout: 90_000 });
  await expect(a.locator('.runner-out')).toContainText('2 * z    : [0.8638 0.1169 0.0193]');
  await expect(a.locator('.runner-out')).toContainText('1000,0,0 : [1. 0. 0.]');
  await expect(a.locator('.runner-out')).toContainText('2 classes: 0.8175744761936437 0.8175744761936437');
  const b = page.locator('.runner').filter({ hasText: 'check the gradient with finite differences' });
  await ready(b);
  await b.getByRole('button', { name: /Run/ }).click();
  await expect(b.locator('.runner-out')).toContainText('largest difference: 1.0', { timeout: 90_000 });
  const c = page.locator('.runner').filter({ hasText: 'train softmax regression on 24 points' });
  await ready(c);
  await c.getByRole('button', { name: /Run/ }).click();
  await expect(c.locator('.runner-out')).toContainText('step 200: loss 0.2751, accuracy 0.917', { timeout: 90_000 });
  await expect(c.locator('.runner-out')).toContainText('step   1: loss 0.6272, accuracy 0.875');
  await expect(c.locator('.runner-out')).toContainText('weight vectors add to 0: True');
  await expect(c.locator('.runner-out')).toContainText('T = 0.5 [0.8668 0.1173 0.0159]');
  expect(errors).toEqual([]);
});
