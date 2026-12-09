import { test, expect, type Page, type Locator } from '@playwright/test';
import { PHONE_MS } from './phone-budget';

const URL = '/math/optimization/second-order-methods/';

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
  const w = page.locator('.nd-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const START = (w: Locator) => w.getByRole('slider', { name: 'Start x₀' });
const ETA = (w: Locator) => w.getByRole('slider', { name: 'Gradient descent step size' });
const SHOWN = (w: Locator) => w.getByRole('slider', { name: 'Step shown' });
const cell = (w: Locator, row: number, col: number) => t(w, `nd-row-${row}`).locator('td').nth(col);   // 0 GD x, 1 GD err, 2 Newton x, 3 Newton err
const pick = async (w: Locator, fn: string, start?: string, eta?: string) => {
  await t(w, `nd-fn-${fn}`).click();
  if (start !== undefined) await START(w).fill(start);
  if (eta !== undefined) await ETA(w).fill(eta);
};

test('P1.F6: defaults on eˣ − 2x, with the checked numbers and no errors', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'nd-n-reach')).toHaveText('step 5');
  await expect(t(w, 'nd-g-reach')).toHaveText('not within 12 steps');
  await expect(cell(w, 1, 3)).toHaveText('3.1e−1');
  await expect(cell(w, 2, 3)).toHaveText('4.3e−2');
  await expect(cell(w, 3, 3)).toHaveText('9.0e−4');
  await expect(cell(w, 4, 3)).toHaveText('4.0e−7');
  await expect(cell(w, 5, 3)).toHaveText('8.0e−14');
  await expect(cell(w, 1, 1)).toHaveText('5.9e−1');
  await expect(cell(w, 5, 1)).toHaveText('3.0e−1');
  await expect(cell(w, 12, 1)).toHaveText('7.2e−2');
  await expect(cell(w, 1, 2)).toHaveText('1');
  await expect(cell(w, 2, 2)).toHaveText('0.7358');
  await expect(t(w, 'nd-status')).toContainText('Newton (pink) has reached a minimum at x = 0.6931');
  await expect(t(w, 'nd-parabola')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('P1.F6: gradient descent with η ≈ 1/f″ at the minimum is as fast on eˣ − 2x', async ({ page }) => {
  const w = await open(page);
  await t(w, 'nd-eta-star').click();
  await expect(ETA(w)).toHaveValue('0.5');
  await expect(t(w, 'nd-g-reach')).toHaveText('step 5');
});

test('P1.F6: on a quadratic Newton lands in one step, and GD behaves as P1.F3 says', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'quad');
  await expect(t(w, 'nd-n-reach')).toHaveText('step 1');
  await expect(cell(w, 1, 2)).toHaveText('1');
  await ETA(w).fill('0.5');
  await expect(t(w, 'nd-g-reach')).toHaveText('step 1');
  await ETA(w).fill('1');
  await expect(cell(w, 1, 0)).toHaveText('−2');
  await expect(cell(w, 2, 0)).toHaveText('4');
  await expect(t(w, 'nd-g-reach')).toHaveText('not within 12 steps');
  await ETA(w).fill('1.1');
  await expect(cell(w, 12, 0)).toHaveText('27.75');
  await expect(t(w, 'nd-status')).toContainText('above 2/f″');
  await expect(t(w, 'nd-status')).toHaveClass(/warn/);
  await expect(t(w, 'nd-g-up')).toHaveText('12');
  await expect(t(w, 'nd-n-up')).toHaveText('0');
});

test('P1.F6: a tiny curvature sends Newton far away, and damped Newton repairs it', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'exp', '-3.4');
  await expect(cell(w, 1, 2)).toHaveText('55.53');
  await expect(cell(w, 2, 2)).toHaveText('54.53');
  await expect(t(w, 'nd-n-reach')).toHaveText('not within 12 steps');
  await SHOWN(w).fill('0');
  await expect(t(w, 'nd-status')).toContainText('enormous');
  await expect(t(w, 'nd-status')).toContainText('58.93');
  await SHOWN(w).fill('12');
  await t(w, 'nd-damped').check();
  await expect(t(w, 'nd-damped-note')).toContainText('max(|f″|, 0.1)');
  await expect(t(w, 'nd-n-reach')).toHaveText('step 6');
  await expect(cell(w, 1, 2)).toHaveText('1.517');
  await t(w, 'nd-damped').uncheck();
  await ETA(w).fill('0.5');
  await expect(t(w, 'nd-g-reach')).toHaveText('step 8');
});

test('P1.F6: with negative curvature Newton goes to the hilltop, damped Newton to the valley', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'valleys');
  await expect(cell(w, 1, 2)).toHaveText('0.12');
  await expect(cell(w, 2, 2)).toHaveText('0.2026');
  await expect(cell(w, 3, 2)).toHaveText('0.2043');
  await expect(t(w, 'nd-n-up')).toHaveText('3');
  await expect(t(w, 'nd-status')).toContainText('landed on a maximum');
  await expect(t(w, 'nd-status')).toHaveClass(/warn/);
  await SHOWN(w).fill('0');
  await expect(t(w, 'nd-status')).toContainText('f″ = −1.25');
  await expect(t(w, 'nd-status')).toContainText('top');
  await SHOWN(w).fill('12');
  await t(w, 'nd-damped').check();
  await expect(t(w, 'nd-n-reach')).toHaveText('step 6');
  await expect(t(w, 'nd-n-up')).toHaveText('0');
  await expect(t(w, 'nd-status')).toContainText('reached a minimum at x = 1.301');
  await expect(t(w, 'nd-status')).toHaveClass(/good/);
});

test('P1.F6: Newton cycles between 0 and 1, and damped Newton does not', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'cycle');
  await expect(cell(w, 1, 2)).toHaveText('1');
  await expect(cell(w, 2, 2)).toHaveText('0');
  await expect(cell(w, 12, 2)).toHaveText('0');
  await expect(t(w, 'nd-status')).toContainText('bouncing');
  await expect(t(w, 'nd-status')).toHaveClass(/bad/);
  await t(w, 'nd-damped').check();
  await expect(t(w, 'nd-n-reach')).toHaveText('step 5');
  await expect(cell(w, 1, 2)).toHaveText('−1');
  await expect(cell(w, 2, 2)).toHaveText('−1.75');
});

test('P1.F6: a convex function can still make Newton diverge, and the path stops gracefully', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await pick(w, 'atan');
  await expect(cell(w, 1, 2)).toHaveText('−3.536');
  await expect(cell(w, 2, 2)).toHaveText('13.95');
  await expect(cell(w, 4, 2)).toHaveText('1.2e5');
  await expect(cell(w, 5, 2)).toHaveText('huge');
  await expect(t(w, 'nd-n-reach')).toHaveText('diverged at step 5');
  await expect(t(w, 'nd-status')).toContainText('past 1,000,000');
  await expect(t(w, 'nd-status')).toHaveClass(/bad/);
  await ETA(w).fill('1');
  await expect(t(w, 'nd-g-reach')).toHaveText('step 4');
  await START(w).fill('1.2');
  await expect(t(w, 'nd-n-reach')).toHaveText('step 5');
  await START(w).fill('1.35');
  await expect(t(w, 'nd-n-reach')).toHaveText('step 7');
  await START(w).fill('1.4');
  await expect(t(w, 'nd-n-reach')).toHaveText('diverged at step 9');
  await START(w).fill('2');
  await t(w, 'nd-damped').check();
  await expect(t(w, 'nd-n-reach')).toHaveText('step 5');
  expect(errors).toEqual([]);
});

test('P1.F6: no NaN or infinity is ever shown, for any function, start, step size and damping', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const fn of ['quad', 'exp', 'valleys', 'cycle', 'atan']) {
    await t(w, `nd-fn-${fn}`).click();
    for (const damped of [false, true]) {
      if (damped) await t(w, 'nd-damped').check(); else await t(w, 'nd-damped').uncheck();
      for (const eta of ['0.01', '0.5', '1.2']) {
        await ETA(w).fill(eta);
        for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
          const min = Number(await START(w).getAttribute('min'));
          const max = Number(await START(w).getAttribute('max'));
          await START(w).fill(String(+(Math.round((min + (max - min) * frac) / 0.05) * 0.05).toFixed(2)));
          const text = await w.innerText();
          expect(text, `${fn} ${damped} ${eta} ${frac}`).not.toMatch(/NaN|Infinity|undefined/);
          const html = await w.evaluate((el) => el.innerHTML);
          expect(html, `${fn} ${damped} ${eta} ${frac}`).not.toMatch(/NaN|Infinity/);
        }
      }
    }
  }
  expect(errors).toEqual([]);
});

test('P1.F6: play, step, back to start and the step slider change what is shown', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'nd-table').locator('tbody tr')).toHaveCount(13);
  await t(w, 'nd-reset').click();
  await expect(t(w, 'nd-table').locator('tbody tr')).toHaveCount(1);
  await t(w, 'nd-step').click();
  await t(w, 'nd-step').click();
  await expect(t(w, 'nd-table').locator('tbody tr')).toHaveCount(3);
  await SHOWN(w).fill('7');
  await expect(t(w, 'nd-table').locator('tbody tr')).toHaveCount(8);
  await t(w, 'nd-play').click();
  await expect(t(w, 'nd-table').locator('tbody tr')).toHaveCount(1, { timeout: 2000 });
  await expect(t(w, 'nd-table').locator('tbody tr')).toHaveCount(13, { timeout: 12000 });
  await t(w, 'nd-reset').click();
  await t(w, 'nd-all').click();
  await expect(t(w, 'nd-table').locator('tbody tr')).toHaveCount(13);
});

test('P1.F6: the start can be moved from the keyboard, with the handle and with the slider', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'quad');
  await expect(START(w)).toHaveValue('4');
  await t(w, 'nd-handle').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(START(w)).toHaveValue('3.95');
  await START(w).focus();
  await page.keyboard.press('ArrowRight');
  await expect(START(w)).toHaveValue('4');
  await t(w, 'nd-fn-exp').focus();
  await page.keyboard.press('Enter');
  expect(await t(w, 'nd-fn-exp').getAttribute('aria-pressed')).toBe('true');
  await t(w, 'nd-damped').focus();
  await page.keyboard.press('Space');
  await expect(t(w, 'nd-damped')).toBeChecked();
});

test('P1.F6: dragging the start ring on the plot moves the start', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'valleys');
  const before = await START(w).inputValue();
  await t(w, 'nd-handle').scrollIntoViewIfNeeded();
  const box = (await t(w, 'nd-handle').boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 40, cy, { steps: 4 });
  await page.mouse.up();
  expect(await START(w).inputValue()).not.toBe(before);
});

test('P1.F6: Lite Mode shows all steps at once and disables Play', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(w).toHaveAttribute('data-lite', 'true');
  await expect(t(w, 'nd-play')).toBeDisabled();
  await t(w, 'nd-reset').click();
  await expect(t(w, 'nd-table').locator('tbody tr')).toHaveCount(1);
  await t(w, 'nd-all').click();
  await expect(t(w, 'nd-table').locator('tbody tr')).toHaveCount(13);
});

test('P1.F6: text in the plot and the chart stays inside and does not overlap, for every function', async ({ page }) => {
  const w = await open(page);
  for (const fn of ['quad', 'exp', 'valleys', 'cycle', 'atan']) {
    await t(w, `nd-fn-${fn}`).click();
    const boxes = await w.evaluate((el) => {
      return [...el.querySelectorAll('.plot svg')].map((svg) => {
        const s = svg.getBoundingClientRect();
        return [...svg.querySelectorAll('text')].map((tx) => {
          const b = tx.getBoundingClientRect();
          return { text: tx.textContent, l: b.left - s.left, r: b.right - s.left, tp: b.top - s.top, bt: b.bottom - s.top, W: s.width, H: s.height };
        });
      });
    });
    for (const list of boxes) {
      for (const b of list) {
        expect(b.l, `${fn} ${b.text}`).toBeGreaterThanOrEqual(-0.5);
        expect(b.r, `${fn} ${b.text}`).toBeLessThanOrEqual(b.W + 0.5);
        expect(b.tp, `${fn} ${b.text}`).toBeGreaterThanOrEqual(-0.5);
        expect(b.bt, `${fn} ${b.text}`).toBeLessThanOrEqual(b.H + 0.5);
      }
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], c = list[j];
        const overlap = a.l < c.r - 1 && c.l < a.r - 1 && a.tp < c.bt - 1 && c.tp < a.bt - 1;
        expect(overlap, `${fn}: "${a.text}" overlaps "${c.text}"`).toBe(false);
      }
    }
  }
});

test('P1.F6: the widget does not scroll sideways, with damping on and every function', async ({ page }) => {
  const w = await open(page);
  await t(w, 'nd-damped').check();
  for (const fn of ['quad', 'exp', 'valleys', 'cycle', 'atan']) {
    await t(w, `nd-fn-${fn}`).click();
    const over = await w.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [...el.querySelectorAll('*')].filter((n) => {
        const b = n.getBoundingClientRect();
        return b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1) && !n.closest('svg');
      }).map((n) => n.tagName + '.' + (n as HTMLElement).className);
    });
    expect(over, fn).toEqual([]);
  }
});

test('P1.F6: the page, with every Go deeper box open, does not scroll sideways', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { (d as HTMLDetailsElement).open = true; }));
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
  });
  await page.waitForTimeout(300);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(errors).toEqual([]);
});

test('P1.F6: the lesson page has its title, the three code cells and the build-time numbers', async ({ page }) => {
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Second-order methods');
  const body = await page.locator('main').innerText();
  expect(body).toContain('302');
  expect(body).toContain('quadratic convergence');
  expect(await page.locator('astro-island').count()).toBeGreaterThanOrEqual(4);
});

test('P1.F6: an update stays under 300 ms with the CPU slowed down 4 times', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CPU throttling needs Chrome DevTools');
  const w = await open(page);
  await t(w, 'nd-damped').check();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const times = await page.evaluate(async () => {
    const inputs = [...document.querySelectorAll('.nd-widget input[type="range"]')] as HTMLInputElement[];
    const start = inputs[0], eta = inputs[1];
    const set = (el: HTMLInputElement, v: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const out: number[] = [];
    const jobs: [HTMLInputElement, string][] = [[start, '1'], [start, '-2'], [eta, '0.5'], [eta, '1.1'], [start, '2.5'], [eta, '0.05'], [start, '0.5']];
    for (const [el, v] of jobs) {
      const t0 = performance.now();
      set(el, v);
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      out.push(performance.now() - t0);
    }
    return out;
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P1.F6 update times at 4x throttle (ms):', times.map((x) => Math.round(x)).join(', '));
  for (const x of times) expect(x).toBeLessThan(PHONE_MS);
});

test('P1.F6: the error chart has no text inside the plot, and its axis titles touch no line or marker', async ({ page }) => {
  const w = await open(page);
  for (const [fn, start] of [['exp', '0'], ['quad', '4'], ['valleys', '0.5'], ['cycle', '0'], ['atan', '2'], ['exp', '-3.4']]) {
    await t(w, `nd-fn-${fn}`).click();
    await START(w).fill(start);
    const r = await w.evaluate((el) => {
      const svg = el.querySelectorAll('.plot svg')[1];
      const s = svg.getBoundingClientRect();
      const marks = [...svg.querySelectorAll('.d-g, .d-n, polyline.trail-g, polyline.trail-n')].map((m) => m.getBoundingClientRect());
      const titles = ['nd-ytitle', 'nd-xtitle'].map((id) => el.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect());
      const hit = titles.some((b) => marks.some((m) => b.left < m.right && m.left < b.right && b.top < m.bottom && m.top < b.bottom));
      return { hit, axisLabelsInSvg: svg.querySelectorAll('.axis-label').length, below: titles[1].top >= s.bottom - 1, above: titles[0].bottom <= s.top + 1 };
    });
    expect(r.axisLabelsInSvg, `${fn} ${start}`).toBe(0);
    expect(r.hit, `${fn} ${start}`).toBe(false);
    expect(r.below && r.above, `${fn} ${start}`).toBe(true);
  }
});
