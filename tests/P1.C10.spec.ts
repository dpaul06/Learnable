import { test, expect, type Page, type Locator } from '@playwright/test';
import { values, formulaGrads, centralGrads, reverseAfter, forwardAfter, passes, SIZES } from '../src/widgets/calculus/autodiff';

const URL = '/math/calculus/computational-graphs-and-automatic-differentiation/';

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

test('P1.C10 graph logic: both modes match the formula and central differences on a grid', () => {
  for (let x = -3; x <= 3.001; x += 0.5) {
    for (let y = -3; y <= 3.001; y += 0.5) {
      const v = values(x, y);
      const ex = formulaGrads(x, y);
      const fd = centralGrads(x, y);
      const r = reverseAfter(v, 5);
      expect(r.grad.x).toBeCloseTo(ex.dx, 10);
      expect(r.grad.y).toBeCloseTo(ex.dy, 10);
      expect(Math.abs(r.grad.x! - fd.dx)).toBeLessThan(1e-7 * Math.max(1, Math.abs(fd.dx)));
      expect(forwardAfter(v, 'x', 4).f).toBeCloseTo(ex.dx, 10);
      expect(forwardAfter(v, 'y', 4).f).toBeCloseTo(ex.dy, 10);
    }
  }
  // fan-out: x gets two contributions that add
  const r = reverseAfter(values(1, 2), 4);
  expect(r.xParts[0]).toBeCloseTo(1.6209069, 6);
  expect(r.xParts[1]).toBeCloseTo(0.8414710, 6);
  expect(r.grad.x).toBeCloseTo(2.4623779, 6);
  expect(passes(1000000, 1)).toMatchObject({ forward: 1000000, reverse: 1, finite: 2000000, winner: 'reverse' });
  expect(passes(3, 1000).winner).toBe('forward');
  expect(passes(7, 7).winner).toBe('tie');
  expect(SIZES.includes(1000000)).toBe(true);
});

test('P1.C10 graph widget: forward pass, backward pass, fan-out sum and the check', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.gs-widget');
  await ready(w);
  await expect(w.getByTestId('gs-status')).toHaveAttribute('data-state', 'start');
  await expect(w.getByTestId('gs-bwd')).toBeDisabled();
  await expect(w.getByTestId('gs-needfwd')).toBeVisible();
  await expect(w.getByTestId('gs-val-a')).toHaveText('·');
  for (let i = 0; i < 4; i++) await w.getByTestId('gs-fwd').click();
  await expect(w.getByTestId('gs-val-a')).toHaveText('3');
  await expect(w.getByTestId('gs-val-s')).toHaveText('0.8415');
  await expect(w.getByTestId('gs-val-f')).toHaveText('2.5244');
  await expect(w.getByTestId('gs-status')).toHaveAttribute('data-state', 'forward-done');
  await expect(w.getByTestId('gs-fwd')).toBeDisabled();
  await expect(w.getByTestId('gs-edge-xs')).toContainText('0.5403');
  await expect(w.getByTestId('gs-edge-af')).toContainText('0.8415');
  await expect(w.getByTestId('gs-edge-sf')).toContainText('3');
  await w.getByTestId('gs-bwd').click(); // seed
  await expect(w.getByTestId('gs-grad-f')).toContainText('=1');
  await w.getByTestId('gs-bwd').click();
  await expect(w.getByTestId('gs-grad-a')).toContainText('0.8415');
  await expect(w.getByTestId('gs-grad-s')).toContainText('=3');
  await w.getByTestId('gs-bwd').click(); // x via s: partial
  await expect(w.getByTestId('gs-grad-x')).toContainText('1.6209…');
  await w.getByTestId('gs-bwd').click(); // x via a: sum
  await expect(w.getByTestId('gs-grad-x')).toHaveText('∂f/∂x=2.4624');
  await expect(w.getByTestId('gs-status')).toContainText('1.6209 + 0.8415 = 2.4624');
  await expect(w.getByTestId('gs-check')).toHaveCount(0);
  await w.getByTestId('gs-bwd').click();
  await expect(w.getByTestId('gs-grad-y')).toHaveText('∂f/∂y=0.8415');
  await expect(w.getByTestId('gs-bwd')).toBeDisabled();
  await expect(w.getByTestId('gs-check')).toHaveAttribute('data-ok', 'true');
  await expect(w.getByTestId('gs-pass')).toContainText('1 backward pass');
  // undo goes back one step
  await w.getByTestId('gs-undo').click();
  await expect(w.getByTestId('gs-check')).toHaveCount(0);
  await expect(w.getByTestId('gs-grad-y')).toHaveText('');
  expect(errors).toEqual([]);
});

test('P1.C10 graph widget: sliders keep the steps, x = 0 gives zero gradient for y, forward mode seeds', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.gs-widget');
  await ready(w);
  await w.getByTestId('gs-all').click();
  await expect(w.getByTestId('gs-check')).toHaveAttribute('data-ok', 'true');
  await w.getByRole('slider').nth(0).fill('0');
  await expect(w.getByTestId('gs-val-s')).toHaveText('0');
  await expect(w.getByTestId('gs-grad-y')).toHaveText('∂f/∂y=0');
  await expect(w.getByTestId('gs-grad-x')).toHaveText('∂f/∂x=2');
  await expect(w.getByTestId('gs-status')).toContainText('derivative of 0');
  await expect(w.getByTestId('gs-check')).toHaveAttribute('data-ok', 'true');
  // every slider combination agrees with central differences, in both modes
  for (const xv of ['-3', '-1.5', '0.7', '3']) {
    for (const yv of ['-3', '0', '2.5']) {
      await w.getByRole('slider').nth(0).fill(xv);
      await w.getByRole('slider').nth(1).fill(yv);
      await expect(w.getByTestId('gs-check')).toHaveAttribute('data-ok', 'true');
    }
  }
  await w.getByTestId('gs-reset').click();
  await w.getByTestId('gs-mode-forward').click();
  await expect(w.getByTestId('gs-bwd')).toHaveCount(0);
  await expect(w.getByTestId('gs-pass')).toContainText('2 forward passes');
  await w.getByTestId('gs-all').click();
  await expect(w.getByTestId('gs-grad-f')).toHaveText('∂f/∂x=2.4624');
  await expect(w.getByTestId('gs-grad-s')).toHaveText('∂s/∂x=0.5403');
  await expect(w.getByTestId('gs-status')).toContainText('only ∂f/∂x');
  await expect(w.getByTestId('gs-check')).toHaveAttribute('data-ok', 'true');
  await w.getByTestId('gs-seed-y').click();
  await expect(w.getByTestId('gs-grad-f')).toHaveText('∂f/∂y=0.8415');
  await expect(w.getByTestId('gs-grad-s')).toHaveText('∂s/∂y=0');
  await expect(w.getByTestId('gs-check')).toHaveAttribute('data-ok', 'true');
  // back to reverse mode: the backward pass starts again
  await w.getByTestId('gs-mode-reverse').click();
  await expect(w.getByTestId('gs-grad-f')).toHaveText('');
  await expect(w.getByTestId('gs-bwd')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('P1.C10 graph widget: fits the screen, nodes are not clipped, keyboard operable', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.gs-widget');
  await ready(w);
  await w.getByTestId('gs-all').click();
  const box = await w.boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 1);
  const svg = await w.getByTestId('gs-svg').boundingBox();
  expect(svg!.width).toBeGreaterThan(270);
  const over = await w.evaluate((el) => {
    const s = el.querySelector('svg')!.getBoundingClientRect();
    return [...el.querySelectorAll('svg text')].filter((t) => {
      const r = (t as SVGGraphicsElement).getBoundingClientRect();
      return r.width > 0 && (r.left < s.left - 1 || r.right > s.right + 1);
    }).length;
  });
  expect(over, 'text outside the svg').toBe(0);
  const widest = await w.evaluate((el) => {
    // each node's three text lines must stay within its box
    let worst = 0;
    el.querySelectorAll('.gs-node').forEach((n) => {
      const b = n.querySelector('.gs-box')!.getBoundingClientRect();
      n.querySelectorAll('.gs-name, .gs-val, .gs-grad').forEach((t) => {
        const r = t.getBoundingClientRect();
        worst = Math.max(worst, b.left - r.left, r.right - b.right);
      });
    });
    return worst;
  });
  expect(widest, 'text wider than its node box (px)').toBeLessThanOrEqual(1);
  await w.getByTestId('gs-reset').click();
  await w.getByTestId('gs-fwd').focus();
  await page.keyboard.press('Enter');
  await expect(w.getByTestId('gs-val-x')).toHaveText('1');
});

test('P1.C10 passes widget: presets, winner and counts', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.pc-widget');
  await ready(w);
  await expect(w).toHaveAttribute('data-state', 'reverse');
  await expect(w.getByTestId('pc-forward')).toContainText('1,000,000');
  await expect(w.getByTestId('pc-reverse')).toContainText('1');
  await expect(w.getByTestId('pc-finite')).toContainText('2,000,000');
  await w.getByTestId('pc-p-few').click();
  await expect(w).toHaveAttribute('data-state', 'forward');
  await expect(w).toHaveAttribute('data-forward', '3');
  await expect(w).toHaveAttribute('data-reverse', '1000');
  await w.getByTestId('pc-p-sq').click();
  await expect(w).toHaveAttribute('data-state', 'tie');
  await w.getByRole('slider').nth(0).fill('0');
  await expect(w).toHaveAttribute('data-state', 'forward');
  await w.getByRole('slider').nth(1).fill('0');
  await expect(w).toHaveAttribute('data-state', 'tie');
  const box = await w.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  expect(errors).toEqual([]);
});

test('P1.C10 lesson: page loads, code cells present, no sideways overflow with every box and tab open', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await expect(page.locator('.runner')).toHaveCount(2);
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => ((d as HTMLDetailsElement).open = true)));
  const tabs = await page.locator('[role="tab"]').count();
  for (let i = 0; i < tabs; i++) {
    await page.evaluate((k) => (document.querySelectorAll('[role="tab"]')[k] as HTMLElement).click(), i);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `tab ${i}`).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});
