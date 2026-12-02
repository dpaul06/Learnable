import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/neural-networks/loss-functions/';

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

const num = async (l: Locator) => parseFloat((await l.textContent())!.replace('−', '-'));

async function open(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.lp');
  await ready(w);
  return { w, errors };
}

/** Nothing in the widget may be wider than the widget; SVG text stays inside its SVG and does not overlap. */
async function checkFits(w: Locator, label = '') {
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), `widget wider than its box ${label}`).toBeLessThanOrEqual(0);
  const bad = await w.evaluate((root) => {
    const out: string[] = [];
    for (const svgEl of root.querySelectorAll('svg')) {
      const svg = svgEl.getBoundingClientRect();
      const texts = [...svgEl.querySelectorAll('text')].filter((t) => (t.textContent ?? '').trim());
      const boxes = texts.map((t) => ({ s: (t.textContent ?? '').trim(), r: t.getBoundingClientRect() }));
      for (const b of boxes) if (b.r.left < svg.left - 1 || b.r.right > svg.right + 1 || b.r.top < svg.top - 1 || b.r.bottom > svg.bottom + 1) out.push(`outside: ${b.s}`);
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i].r, c = boxes[j].r;
          if (a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5) out.push(`overlap: ${boxes[i].s} / ${boxes[j].s}`);
        }
    }
    return out;
  });
  expect(bad, label).toEqual([]);
  const text = await w.innerText();
  expect(text, `NaN shown ${label}`).not.toContain('NaN');
  expect(text, `infinity shown ${label}`).not.toContain('∞');
}

const X = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5];
const lastLabel = 'Height of the last point';

async function fitOf(w: Locator, key: string) {
  const li = w.locator(`[data-fit="${key}"]`);
  return { w: parseFloat((await li.getAttribute('data-w'))!), b: parseFloat((await li.getAttribute('data-b'))!) };
}
const sumAbs = (y: number[], f: { w: number; b: number }) => X.reduce((a, x, i) => a + Math.abs(f.w * x + f.b - y[i]), 0);

test('P4.6 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Loss functions');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.lp'));
  expect(errors).toEqual([]);
});

test('P4.6 regression panel: values and gradients of MSE, MAE and Huber (NumPy table)', async ({ page }) => {
  const { w, errors } = await open(page);
  const read = async () => ({ loss: await num(w.getByTestId('lp-loss')), grad: await num(w.getByTestId('lp-grad')) });
  // P4.8's mistake: e = -1
  await expect(w.getByTestId('lp-kind-mse')).toHaveAttribute('aria-pressed', 'true');
  expect(await read()).toEqual({ loss: 1, grad: -2 });
  const err = w.getByLabel('Error ŷ − y');
  const table: Record<string, Record<string, [number, number]>> = {
    mse: { '-1': [1, -2], '0.5': [0.25, 1], '3': [9, 6], '5': [25, 10] },
    mae: { '-1': [1, -1], '0.5': [0.5, 1], '3': [3, 1], '5': [5, 1] },
    huber: { '-1': [0.5, -1], '0.5': [0.125, 0.5], '3': [2.5, 1], '5': [4.5, 1] },
  };
  for (const kind of ['mse', 'mae', 'huber']) {
    await w.getByTestId(`lp-kind-${kind}`).click();
    await expect(w.getByTestId(`lp-kind-${kind}`)).toHaveAttribute('aria-pressed', 'true');
    for (const [e, [loss, grad]] of Object.entries(table[kind])) {
      await err.fill(e);
      const r = await read();
      expect(r.loss, `${kind} loss at ${e}`).toBeCloseTo(loss, 3);
      expect(r.grad, `${kind} gradient at ${e}`).toBeCloseTo(grad, 3);
    }
  }
  // Huber with delta 3: half the squared error inside the window
  await w.getByLabel('Huber δ').fill('3');
  await err.fill('3');
  expect(await read()).toEqual({ loss: 4.5, grad: 3 });
  // MAE at exactly zero: the slope is not defined; the widget says so and shows 0
  await w.getByTestId('lp-kind-mae').click();
  await err.fill('0');
  expect(await num(w.getByTestId('lp-grad'))).toBe(0);
  await expect(w.getByTestId('lp-reg-readouts')).toContainText('not defined at 0');
  expect(errors).toEqual([]);
});

test('P4.6 regression panel: keyboard on the loss handle and the toggle buttons', async ({ page }) => {
  const { w } = await open(page);
  const handle = w.locator('[role="slider"][aria-label^="Error ŷ minus y"]');
  await handle.focus();
  await page.keyboard.press('ArrowRight');
  await expect(handle).toHaveAttribute('aria-valuenow', '-0.9');
  await page.keyboard.press('PageUp');
  await expect(handle).toHaveAttribute('aria-valuenow', '0.1');
  await page.keyboard.press('ArrowLeft');
  await expect(handle).toHaveAttribute('aria-valuenow', '0');
  // pressing a loss button keeps the state in the readouts
  await w.getByTestId('lp-kind-huber').click();
  await expect(w.getByTestId('lp-reg-readouts')).toHaveAttribute('data-kind', 'huber');
  await expect(w.getByTestId('lp-tab-reg')).toHaveAttribute('aria-pressed', 'true');
  await expect(w.getByTestId('lp-tab-cls')).toHaveAttribute('aria-pressed', 'false');
});

test('P4.6 outlier fit: the three lines match NumPy and SciPy', async ({ page }) => {
  const { w, errors } = await open(page);
  // default: the last point at 1 (P3.A2 "Last one moved")
  const mse = await fitOf(w, 'mse'), mae = await fitOf(w, 'mae'), hub = await fitOf(w, 'huber');
  expect(mse.w).toBeCloseTo(0.2571, 3); expect(mse.b).toBeCloseTo(1.7286, 3);
  expect(mae.w).toBeCloseTo(0.875, 3); expect(mae.b).toBeCloseTo(0.5625, 3);
  expect(hub.w).toBeCloseTo(0.6, 3); expect(hub.b).toBeCloseTo(1.1, 3);
  await expect(w.getByTestId('lp-fit-mse-w')).toHaveText('0.257');
  await expect(w.getByTestId('lp-fit-mse-b')).toHaveText('1.729');
  await expect(w.getByTestId('lp-fit-huber-w')).toHaveText('0.6');

  const slider = w.locator('input[type=range]').nth(2);
  // last target 3: MSE 0.5429, 1.2048; the robust fits do not move
  await slider.fill('3');
  const m3 = await fitOf(w, 'mse'), a3 = await fitOf(w, 'mae'), h3 = await fitOf(w, 'huber');
  expect(m3.w).toBeCloseTo(0.5429, 3); expect(m3.b).toBeCloseTo(1.2048, 3);
  expect(a3.w).toBeCloseTo(0.875, 3);
  expect(h3.w).toBeCloseTo(0.6, 3); expect(h3.b).toBeCloseTo(1.1, 3);
  // last target 5.5: all three give the clean line 0.9, 0.55
  await slider.fill('5.5');
  for (const k of ['mse', 'mae', 'huber']) {
    const f = await fitOf(w, k);
    expect(f.w, k).toBeCloseTo(0.9, 3);
    expect(f.b, k).toBeCloseTo(0.55, 3);
  }
  // other positions: MAE reaches the optimum of the linear program, Huber matches Nelder-Mead
  const lad: Record<string, number> = { '-1': 7.125, '8': 3.0 };
  for (const ly of ['-1', '8']) {
    await slider.fill(ly);
    const y = [1, 2, 2.5, 4, 4.5, parseFloat(ly)];
    expect(sumAbs(y, await fitOf(w, 'mae')), `MAE objective at ${ly}`).toBeLessThan(lad[ly] + 0.01);
  }
  await slider.fill('8');
  const h8 = await fitOf(w, 'huber');
  expect(h8.w).toBeCloseTo(1.2, 3); expect(h8.b).toBeCloseTo(0, 3);
  // Huber delta 0.5 and 2 with the last point at 1
  await slider.fill('1');
  await w.getByLabel('Huber δ').fill('0.5');
  let h = await fitOf(w, 'huber');
  expect(h.w).toBeCloseTo(0.7429, 3); expect(h.b).toBeCloseTo(0.8286, 3);
  await w.getByLabel('Huber δ').fill('2');
  h = await fitOf(w, 'huber');
  expect(h.w).toBeCloseTo(0.3, 3); expect(h.b).toBeCloseTo(1.65, 3);
  expect(errors).toEqual([]);
});

test('P4.6 outlier fit: the last point moves by keyboard and by dragging', async ({ page }) => {
  const { w } = await open(page);
  const handle = w.locator('[role="slider"][aria-label^="Height of the last point"]');
  await expect(handle).toHaveAttribute('aria-valuenow', '1');
  await handle.focus();
  await page.keyboard.press('ArrowUp');
  await expect(handle).toHaveAttribute('aria-valuenow', '1.1');
  await page.keyboard.press('PageDown');
  await expect(handle).toHaveAttribute('aria-valuenow', '0.1');
  // drag upward
  await handle.scrollIntoViewIfNeeded();
  const box = (await handle.boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 60, { steps: 6 });
  await page.mouse.up();
  expect(parseFloat((await handle.getAttribute('aria-valuenow'))!)).toBeGreaterThan(1);
});

test('P4.6 classification panel: BCE against squared error (NumPy values)', async ({ page }) => {
  const { w, errors } = await open(page);
  await w.getByTestId('lp-tab-cls').click();
  await expect(w.getByTestId('lp-tab-cls')).toHaveAttribute('aria-pressed', 'true');
  await expect(w.getByTestId('lp-y1')).toHaveAttribute('aria-pressed', 'true');
  await expect(w.getByTestId('lp-x-p')).toHaveAttribute('aria-pressed', 'true');
  // opens at z = -5, label 1: the confident wrong case of the lesson
  expect(await num(w.getByTestId('lp-bceg'))).toBeCloseTo(-0.9933, 4);
  expect(await num(w.getByTestId('lp-sqg'))).toBeCloseTo(-0.0132, 4);
  await expect(w.getByTestId('lp-status')).toContainText('wrong side');
  // logit axis
  await w.getByTestId('lp-x-z').click();
  const zs = w.getByLabel('Logit z');
  const rows: [string, number, number, number, number, number][] = [
    // z, p, bce, bce grad, sq, sq grad  (label 1)
    ['-2', 0.1192, 2.1269, -0.8808, 0.7758, -0.185],
    ['0', 0.5, 0.6931, -0.5, 0.25, -0.25],
    ['2', 0.8808, 0.1269, -0.1192, 0.0142, -0.025],
  ];
  for (const [z, p, bce, bg, sq, sg] of rows) {
    await zs.fill(z);
    expect(await num(w.getByTestId('lp-p'))).toBeCloseTo(p, 3);
    expect(await num(w.getByTestId('lp-bce'))).toBeCloseTo(bce, 3);
    expect(await num(w.getByTestId('lp-bceg'))).toBeCloseTo(bg, 3);
    expect(await num(w.getByTestId('lp-sq'))).toBeCloseTo(sq, 3);
    expect(await num(w.getByTestId('lp-sqg'))).toBeCloseTo(sg, 3);
  }
  await expect(w.getByTestId('lp-status')).toContainText('right side');
  // probability axis: p = 0.01 with label 1 gives 4.6052 and 0.9801
  await w.getByTestId('lp-x-p').click();
  await w.getByLabel('Predicted probability p').fill('0.01');
  expect(await num(w.getByTestId('lp-bce'))).toBeCloseTo(4.6052, 3);
  expect(await num(w.getByTestId('lp-sq'))).toBeCloseTo(0.9801, 3);
  // label 0: the gradient p - y is +p
  await w.getByTestId('lp-y0').click();
  await expect(w.getByTestId('lp-y0')).toHaveAttribute('aria-pressed', 'true');
  await w.getByTestId('lp-x-z').click();
  await w.getByLabel('Logit z').fill('2');
  expect(await num(w.getByTestId('lp-bceg'))).toBeCloseTo(0.8808, 3);
  expect(await num(w.getByTestId('lp-bce'))).toBeCloseTo(2.1269, 3);
  await expect(w.getByTestId('lp-status')).toContainText('wrong side');
  expect(errors).toEqual([]);
});

test('P4.6 classification panel: keyboard on the handle', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('lp-tab-cls').click();
  await w.getByTestId('lp-x-z').click();
  const handle = w.locator('[role="slider"][aria-label^="Logit"]');
  await handle.focus();
  await page.keyboard.press('ArrowRight');
  await expect(handle).toHaveAttribute('aria-valuenow', '-4.9');
  await page.keyboard.press('PageUp');
  await expect(handle).toHaveAttribute('aria-valuenow', '-3.9');
});

for (const [tab, label] of [['reg', 'regression'], ['cls', 'classification']] as const) {
  test(`P4.6 widget fits and labels do not overlap (${label} panel, dark mode)`, async ({ page }) => {
    const { w } = await open(page);
    await page.emulateMedia({ colorScheme: 'dark' });
    if (tab === 'cls') await w.getByTestId('lp-tab-cls').click();
    await checkFits(w, `${label} default`);
    if (tab === 'reg') {
      await w.getByTestId('lp-kind-huber').click();
      await w.getByLabel('Huber δ').fill('3');
      await w.getByLabel('Error ŷ − y').fill('-5');
      await checkFits(w, 'huber extreme');
      await w.locator('input[type=range]').nth(2).fill('-1');
      await checkFits(w, 'last point at the bottom');
      await w.locator('input[type=range]').nth(2).fill('8');
      await checkFits(w, 'last point at the top');
    } else {
      await w.getByTestId('lp-x-z').click();
      await w.getByLabel('Logit z').fill('6');
      await checkFits(w, 'z = 6');
      await w.getByTestId('lp-y0').click();
      await checkFits(w, 'label 0');
    }
  });
}
