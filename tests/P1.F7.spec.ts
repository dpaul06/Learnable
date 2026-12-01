import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/optimization/constrained-optimization/';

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
  const w = page.locator('.lt-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const POS_LINE = (w: Locator) => w.getByRole('slider', { name: 'Position along the line' });
const POS_CURVE = (w: Locator) => w.getByRole('slider', { name: 'Position on the curve (angle)' });
const LEVEL = (w: Locator) => w.getByRole('slider', { name: /^The level c in g/ });
const pick = async (w: Locator, obj: string, con: string, c?: string, mode: 'eq' | 'ineq' = 'eq') => {
  await t(w, `lt-obj-${obj}`).click();
  await t(w, `lt-con-${con}`).click();
  await t(w, `lt-mode-${mode}`).click();
  if (c !== undefined) await LEVEL(w).fill(c);
};

test('P1.F7: bowl on a line, jump to the minimum: (1, 1), f = 2, λ = 2, rate 2', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'lt-status')).toContainText('crosses the line');
  await expect(t(w, 'lt-lambda')).toContainText('not parallel');
  await t(w, 'lt-jump').click();
  await expect(t(w, 'lt-point')).toHaveText('(1, 1)');
  await expect(t(w, 'lt-f')).toHaveText('2');
  await expect(t(w, 'lt-angle')).toHaveText('0°');
  await expect(t(w, 'lt-slope')).toHaveText('0');
  await expect(t(w, 'lt-lambda')).toHaveText('2');
  await expect(t(w, 'lt-status')).toContainText('λ = 2');
  await expect(t(w, 'lt-status')).toContainText('a minimum');
  await expect(t(w, 'lt-status')).toHaveClass(/good/);
  await expect(t(w, 'lt-rate')).toContainText('2');
  await expect(t(w, 'lt-rate')).toContainText('λ = 2');
  expect(errors).toEqual([]);
});

test('P1.F7: slope on the circle c = 5 has a maximum 5 at (1, 2), λ = 0.5, and a minimum −5 at (−1, −2), λ = −0.5', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'lin', 'circle', '5');
  await t(w, 'lt-goal-max').click();
  await t(w, 'lt-jump').click();
  await expect(t(w, 'lt-point')).toHaveText('(1, 2)');
  await expect(t(w, 'lt-f')).toHaveText('5');
  await expect(t(w, 'lt-lambda')).toHaveText('0.5');
  await expect(t(w, 'lt-status')).toContainText('a maximum');
  await t(w, 'lt-goal-min').click();
  await t(w, 'lt-jump').click();
  await expect(t(w, 'lt-point')).toHaveText('(−1, −2)');
  await expect(t(w, 'lt-f')).toHaveText('−5');
  await expect(t(w, 'lt-lambda')).toHaveText('−0.5');
  await expect(t(w, 'lt-angle')).toHaveText('180°');
  await expect(t(w, 'lt-rate')).toContainText('0.5');
});

test('P1.F7: tilted bowl on the unit circle has the eigenvalues 3 and 1 and four Lagrange points', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'tilt', 'circle', '1');
  await expect(t(w, 'lt-lag')).toHaveCount(4);
  await t(w, 'lt-goal-max').click();
  await t(w, 'lt-jump').click();
  await expect(t(w, 'lt-f')).toHaveText('3');
  await expect(t(w, 'lt-lambda')).toHaveText('3');
  await expect(t(w, 'lt-point')).toHaveText(/^\(−?0\.71, −?0\.71\)$/);
  await t(w, 'lt-goal-min').click();
  await t(w, 'lt-jump').click();
  await expect(t(w, 'lt-f')).toHaveText('1');
  await expect(t(w, 'lt-lambda')).toHaveText('1');
});

test('P1.F7: a bowl on a circle around its centre ties everywhere, and the widget says so', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'bowl', 'circle');
  await expect(t(w, 'lt-status')).toContainText('same value at every point');
  await expect(t(w, 'lt-status')).toHaveClass(/warn/);
  await expect(t(w, 'lt-jump')).toBeDisabled();
});

test('P1.F7: xy on x + y = 4 has a maximum 4 at (2, 2) and no minimum; the slope f has no Lagrange point on a line', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'xy', 'line', '4');
  await t(w, 'lt-goal-max').click();
  await t(w, 'lt-jump').click();
  await expect(t(w, 'lt-point')).toHaveText('(2, 2)');
  await expect(t(w, 'lt-f')).toHaveText('4');
  await expect(t(w, 'lt-rate')).toContainText('2');
  await t(w, 'lt-goal-min').click();
  await expect(t(w, 'lt-opt-text')).toContainText('no minimum');
  await expect(t(w, 'lt-jump')).toBeDisabled();
  await pick(w, 'lin', 'line', '2');
  await expect(t(w, 'lt-lag')).toHaveCount(0);
  await expect(t(w, 'lt-opt-text')).toContainText('no minimum');
});

test('P1.F7: inequality mode, bowl and x + y ≤ c: inactive for c ≥ 0, active at c = −2 with μ = 2', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'bowl', 'line', '2', 'ineq');
  await expect(t(w, 'lt-region')).toHaveCount(1);
  await expect(t(w, 'lt-opt-text')).toContainText('inactive');
  await expect(t(w, 'lt-opt-text')).toContainText('μ = 0');
  await LEVEL(w).fill('-2');
  await expect(t(w, 'lt-opt-text')).toContainText('active');
  await expect(t(w, 'lt-opt-text')).toContainText('best value is 2 at (−1, −1)');
  await expect(t(w, 'lt-opt-text')).toContainText('μ = 2');
  await expect(t(w, 'lt-rate')).toContainText('−2');
  await t(w, 'lt-jump').click();
  await expect(t(w, 'lt-point')).toHaveText('(−1, −1)');
  await expect(t(w, 'lt-lambda')).toHaveText('2');
  await expect(t(w, 'lt-status')).toContainText('KKT');
  await expect(t(w, 'lt-status')).toHaveClass(/good/);
});

test('P1.F7: inequality mode, off-centre bowl in a disc: inactive from c = 5, active below with μ = 0.581', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'off', 'circle', '5', 'ineq');
  await expect(t(w, 'lt-opt-text')).toContainText('inactive');
  await expect(t(w, 'lt-umin')).toHaveCount(1);
  await LEVEL(w).fill('2');
  await expect(t(w, 'lt-opt-text')).toContainText('best value is 0.675 at (1.265, 0.632)');
  await expect(t(w, 'lt-opt-text')).toContainText('μ = 0.581');
  // the same-direction case: far from the best point, ∇f and ∇g can point the same way
  await t(w, 'lt-jump').click();
  await expect(t(w, 'lt-lambda')).toHaveText('0.581');
  await POS_CURVE(w).fill('206');
  await expect(t(w, 'lt-status')).toContainText('same way as ∇g');
  await POS_CURVE(w).fill('120');
  await expect(t(w, 'lt-status')).toContainText('not a Lagrange point');
});

test('P1.F7: inequality, same-direction gradients on a wall point are reported as a failure of dual feasibility', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'bowl', 'line', '2', 'ineq');
  // no active best point in the inactive case: the jump button is disabled
  await expect(t(w, 'lt-jump')).toBeDisabled();
  await pick(w, 'lin', 'circle', '5', 'ineq');
  await t(w, 'lt-jump').click();
  await expect(t(w, 'lt-point')).toHaveText('(−1, −2)');
  await expect(t(w, 'lt-status')).toContainText('KKT');
  await POS_CURVE(w).fill('63.5');
  await expect(t(w, 'lt-status')).toContainText('not a minimum of the region');
  await expect(t(w, 'lt-status')).toHaveClass(/bad/);
});

test('P1.F7: the handle moves with the arrow keys and the sliders move the point', async ({ page }) => {
  const w = await open(page);
  const before = await t(w, 'lt-point').textContent();
  await t(w, 'lt-handle').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  const after = await t(w, 'lt-point').textContent();
  expect(after).not.toEqual(before);
  await POS_LINE(w).fill('0');
  await expect(t(w, 'lt-point')).toHaveText('(1, 1)');
  await pick(w, 'bowl', 'ellipse');
  await t(w, 'lt-handle').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(POS_CURVE(w)).toBeVisible();
});

test('P1.F7: dragging the point along the constraint works with the mouse', async ({ page }) => {
  const w = await open(page);
  const svg = t(w, 'lt-svg');
  const h = t(w, 'lt-handle');
  const hb = (await h.boundingBox())!;
  const sb = (await svg.boundingBox())!;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(sb.x + sb.width * 0.6, sb.y + sb.height * 0.4, { steps: 6 });
  await page.mouse.up();
  const txt = (await t(w, 'lt-point').textContent())!;
  const m = txt.replace(/−/g, '-').match(/\((-?[\d.]+), (-?[\d.]+)\)/)!;
  expect(Math.abs(+m[1] + +m[2] - 2)).toBeLessThan(0.1); // still on x + y = 2
});

test('P1.F7: every setting shows finite numbers, and the arrows and labels stay inside the plot', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const mode of ['eq', 'ineq'] as const) {
    for (const obj of ['bowl', 'off', 'tilt', 'lin', 'xy']) {
      for (const con of ['line', 'circle', 'ellipse']) {
        await pick(w, obj, con, undefined, mode);
        for (const goal of ['min', 'max']) {
          if (mode === 'eq') await t(w, `lt-goal-${goal}`).click();
          const txt = await w.innerText();
          expect(txt, `${mode} ${obj} ${con} ${goal}`).not.toMatch(/NaN|Infinity|undefined/);
          const svg = (await t(w, 'lt-svg').boundingBox())!;
          for (const id of ['lt-label-f', 'lt-label-g']) {
            const l = t(w, id);
            if (await l.count()) {
              const b = (await l.boundingBox())!;
              expect(b.x, `${obj} ${con} ${id}`).toBeGreaterThanOrEqual(svg.x - 1);
              expect(b.x + b.width).toBeLessThanOrEqual(svg.x + svg.width + 1);
              expect(b.y).toBeGreaterThanOrEqual(svg.y - 1);
              expect(b.y + b.height).toBeLessThanOrEqual(svg.y + svg.height + 1);
            }
          }
        }
      }
    }
  }
  expect(errors).toEqual([]);
});

test('P1.F7: the widget fits the screen and an update stays fast', async ({ page }) => {
  const w = await open(page);
  const vw = page.viewportSize()!.width;
  const box = (await w.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(vw + 1);
  const ms = await page.evaluate(async () => {
    const el = document.querySelector('.lt-widget [data-testid="lt-handle"]') as SVGElement;
    const slider = document.querySelector('.lt-widget input[type=range]') as HTMLInputElement;
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) {
      slider.value = String(-2 + (i % 5) * 0.5);
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
    void el;
    return (performance.now() - t0) / 20;
  });
  expect(ms).toBeLessThan(150);
});
