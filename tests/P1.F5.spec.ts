import { test, expect, type Page, type Locator } from '@playwright/test';
import { PHONE_MS } from './phone-budget';

const URL = '/math/optimization/momentum-and-adaptive-steps-preview/';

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
  const w = page.locator('.mr-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (l: Locator) => parseFloat((await l.innerText()).replace('−', '-'));
const slider = (w: Locator, label: string) => w.getByLabel(label);
const R = (w: Locator) => slider(w, 'Step size η');
const BETA = (w: Locator) => slider(w, 'Momentum β');
const TILT = (w: Locator) => slider(w, 'Tilt of the bowl');
const STEPS = (w: Locator) => slider(w, 'Number of steps');
const SHOWN = (w: Locator) => w.getByRole('slider', { name: 'Step shown' });

test('P1.F5: defaults, with checked numbers and no errors', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'mr-g-settle')).toHaveText('not within 100 steps');
  await expect(t(w, 'mr-h-settle')).toHaveText('step 47');
  expect(await num(t(w, 'mr-g-loss'))).toBeCloseTo(0.264, 3);
  expect(await num(t(w, 'mr-g-up'))).toBe(0);
  expect(await num(t(w, 'mr-h-up'))).toBe(7);
  await expect(t(w, 'mr-status')).toContainText('Momentum (pink) gets below 0.01 and stays there from step 47');
  await expect(t(w, 'mr-status')).toContainText('not below 0.01 within 100 steps');
  await expect(t(w, 'mr-path-rms')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('P1.F5: more steps let plain gradient descent arrive (186) and beta = 0.9 takes 87', async ({ page }) => {
  const w = await open(page);
  await STEPS(w).fill('200');
  await expect(t(w, 'mr-g-settle')).toHaveText('step 186');
  await STEPS(w).fill('100');
  await BETA(w).fill('0.9');
  await expect(t(w, 'mr-h-settle')).toHaveText('step 87');
  expect(await num(t(w, 'mr-h-up'))).toBe(16);
  await expect(t(w, 'mr-status')).toContainText('while plain GD has not');
  await BETA(w).fill('0.95');
  await STEPS(w).fill('300');
  await expect(t(w, 'mr-h-settle')).toHaveText('step 181');
  await BETA(w).fill('0.99');
  await expect(t(w, 'mr-h-settle')).toHaveText('not within 300 steps');
});

test('P1.F5: beta = 0 makes the momentum path identical to plain gradient descent', async ({ page }) => {
  const w = await open(page);
  await BETA(w).fill('0');
  await expect(t(w, 'mr-status')).toContainText('exactly plain gradient descent');
  expect(await t(w, 'mr-path-hb').getAttribute('points')).toBe(await t(w, 'mr-path-gd').getAttribute('points'));
  expect(await t(w, 'mr-h-loss').innerText()).toBe(await t(w, 'mr-g-loss').innerText());
  await BETA(w).fill('0.5');
  expect(await t(w, 'mr-path-hb').getAttribute('points')).not.toBe(await t(w, 'mr-path-gd').getAttribute('points'));
  await expect(t(w, 'mr-status')).not.toContainText('exactly plain gradient descent');
});

test('P1.F5: the stretch buttons give the checked step counts', async ({ page }) => {
  const w = await open(page);
  await STEPS(w).fill('300');
  await t(w, 'mr-kappa-10').click();
  await expect(t(w, 'mr-g-settle')).toHaveText('step 33');
  await expect(t(w, 'mr-h-settle')).toHaveText('step 23');
  await t(w, 'mr-kappa-300').click();
  await expect(t(w, 'mr-g-settle')).toHaveText('not within 300 steps');
  await expect(t(w, 'mr-h-settle')).toHaveText('step 161');
  await t(w, 'mr-kappa-1').click();
  await expect(t(w, 'mr-status')).toContainText('round bowl');
  expect(await t(w, 'mr-kappa-1').getAttribute('aria-pressed')).toBe('true');
});

test('P1.F5: a step size above the limit diverges plain gradient descent, momentum has a higher limit, and the path stays on the plot', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await R(w).fill('1.05');
  await expect(t(w, 'mr-status')).toContainText('Plain GD diverges');
  await expect(t(w, 'mr-status')).toContainText('after 25 steps');
  await expect(t(w, 'mr-g-settle')).toHaveText('diverged after 25 steps');
  await expect(t(w, 'mr-h-settle')).toHaveText('step 42');
  await R(w).fill('1.5');
  await expect(t(w, 'mr-g-settle')).toHaveText('diverged after 4 steps');
  await expect(t(w, 'mr-h-settle')).toHaveText('step 31');
  await R(w).fill('1.8');
  await expect(t(w, 'mr-status')).toContainText('Momentum diverges');
  await expect(t(w, 'mr-h-settle')).toHaveText('diverged after 5 steps');
  for (const id of ['mr-path-gd', 'mr-path-hb']) {
    const pts = await t(w, id).getAttribute('points');
    expect(pts).not.toMatch(/NaN|Infinity/);
    // The path is cut when the loss passes 10,000, so no coordinate is astronomically far away.
    for (const pair of pts!.trim().split(' ')) {
      const [x, y] = pair.split(',').map(Number);
      expect(Math.abs(x)).toBeLessThan(20000);
      expect(Math.abs(y)).toBeLessThan(20000);
    }
  }
  await R(w).fill('1');
  await expect(t(w, 'mr-status')).toContainText('exactly at the limit');
  expect(errors).toEqual([]);
});

test('P1.F5: tilting the bowl changes nothing for plain GD and momentum, but changes the RMSProp-style path', async ({ page }) => {
  const w = await open(page);
  await t(w, 'mr-rms').check();
  await expect(t(w, 'mr-path-rms')).toHaveCount(1);
  expect(await num(t(w, 'mr-r-loss'))).toBeCloseTo(0.06, 3);
  expect(await num(t(w, 'mr-r-best'))).toBeCloseTo(1.9e-5, 6);
  await expect(t(w, 'mr-status')).toContainText('hovers');
  const g0 = await t(w, 'mr-g-loss').innerText();
  const h0 = await t(w, 'mr-h-loss').innerText();
  await TILT(w).fill('45');
  expect(await t(w, 'mr-g-loss').innerText()).toBe(g0);
  expect(await t(w, 'mr-h-loss').innerText()).toBe(h0);
  await expect(t(w, 'mr-h-settle')).toHaveText('step 47');
  expect(await num(t(w, 'mr-r-loss'))).toBeCloseTo(0.396, 3);
  await expect(t(w, 'mr-status')).toContainText('The bowl is tilted');
  await STEPS(w).fill('300');
  await expect(t(w, 'mr-g-settle')).toHaveText('step 186');
});

test('P1.F5: play, step, back to start and the step slider move the drawn paths', async ({ page }) => {
  const w = await open(page);
  const full = (await t(w, 'mr-path-hb').getAttribute('points'))!.split(' ').length;
  expect(full).toBe(101);
  await t(w, 'mr-reset').click();
  expect(await num(t(w, 'mr-h-loss'))).toBeCloseTo(112.25, 2);
  expect((await t(w, 'mr-path-hb').getAttribute('points'))!.split(' ').length).toBe(1);
  await t(w, 'mr-step').click();
  await t(w, 'mr-step').click();
  expect((await t(w, 'mr-path-hb').getAttribute('points'))!.split(' ').length).toBe(3);
  await SHOWN(w).fill('10');
  expect((await t(w, 'mr-path-gd').getAttribute('points'))!.split(' ').length).toBe(11);
  await t(w, 'mr-play').click();
  await expect(w).toHaveAttribute('data-anim', 'done', { timeout: 8000 });
  expect((await t(w, 'mr-path-hb').getAttribute('points'))!.split(' ').length).toBe(101);
  await t(w, 'mr-reset').click();
  await t(w, 'mr-all').click();
  expect((await t(w, 'mr-path-hb').getAttribute('points'))!.split(' ').length).toBe(101);
});

test('P1.F5: the arrows show a momentum step that goes uphill to first order', async ({ page }) => {
  const w = await open(page);
  await BETA(w).fill('0.9');
  await t(w, 'mr-arrows').check();
  await SHOWN(w).fill('0');
  await expect(t(w, 'mr-arrow-g')).toHaveCount(1);
  await expect(t(w, 'mr-arrow-note')).toContainText('(downhill)');
  // Find a step whose first-order change is positive: at least one exists for beta = 0.9 within 100 steps.
  let found = false;
  for (let s = 0; s < 40 && !found; s++) {
    await SHOWN(w).fill(String(s));
    found = /\(uphill\)/.test(await t(w, 'mr-arrow-note').innerText());
  }
  expect(found).toBe(true);
  await SHOWN(w).fill('100');
  await expect(t(w, 'mr-arrow-note')).toContainText('No step to show');
});

test('P1.F5: every control works from the keyboard', async ({ page }) => {
  const w = await open(page);
  await BETA(w).focus();
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'mr-status')).toContainText('Momentum');
  expect(await BETA(w).inputValue()).toBe('0.71');
  await R(w).focus();
  await page.keyboard.press('ArrowRight');
  expect(await R(w).inputValue()).toBe('1');
  await t(w, 'mr-kappa-30').focus();
  await page.keyboard.press('Enter');
  expect(await t(w, 'mr-kappa-30').getAttribute('aria-pressed')).toBe('true');
  await t(w, 'mr-rms').focus();
  await page.keyboard.press('Space');
  await expect(t(w, 'mr-path-rms')).toHaveCount(1);
});

test('P1.F5: Lite Mode shows the whole path at once', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(w).toHaveAttribute('data-lite', 'true');
  await expect(t(w, 'mr-play')).toBeDisabled();
  await t(w, 'mr-reset').click();
  await t(w, 'mr-all').click();
  expect((await t(w, 'mr-path-gd').getAttribute('points'))!.split(' ').length).toBe(101);
});

test('P1.F5: all text in the map and the chart stays inside the plot and does not overlap', async ({ page }) => {
  const w = await open(page);
  await t(w, 'mr-rms').check();
  await t(w, 'mr-arrows').check();
  for (const id of ['mr-map', 'mr-chart']) {
    const boxes = await t(w, id).evaluate((svg) => {
      const s = svg.getBoundingClientRect();
      return [...svg.querySelectorAll('text')].map((el) => {
        const b = el.getBoundingClientRect();
        return { text: el.textContent, l: b.left - s.left, r: b.right - s.left, tp: b.top - s.top, bt: b.bottom - s.top, W: s.width, H: s.height };
      });
    });
    for (const b of boxes) {
      expect(b.l, `${id} ${b.text}`).toBeGreaterThanOrEqual(-0.5);
      expect(b.r, `${id} ${b.text}`).toBeLessThanOrEqual(b.W + 0.5);
      expect(b.tp, `${id} ${b.text}`).toBeGreaterThanOrEqual(-0.5);
      expect(b.bt, `${id} ${b.text}`).toBeLessThanOrEqual(b.H + 0.5);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], c = boxes[j];
      const overlap = a.l < c.r - 1 && c.l < a.r - 1 && a.tp < c.bt - 1 && c.tp < a.bt - 1;
      expect(overlap, `${id}: "${a.text}" overlaps "${c.text}"`).toBe(false);
    }
  }
});

test('P1.F5: the page, with every Go deeper box open, does not scroll sideways', async ({ page }) => {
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

test('P1.F5: an update stays under 300 ms with the CPU slowed down 4 times', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CPU throttling needs Chrome DevTools');
  const w = await open(page);
  await t(w, 'mr-kappa-300').click();
  await t(w, 'mr-rms').check();
  await STEPS(w).fill('300');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const times = await page.evaluate(async () => {
    const inputs = [...document.querySelectorAll('.mr-widget input[type="range"]')] as HTMLInputElement[];
    const r = inputs[0], beta = inputs[1], tilt = inputs[2];
    const set = (el: HTMLInputElement, v: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const out: number[] = [];
    const jobs: [HTMLInputElement, string][] = [[r, '0.5'], [r, '0.9'], [beta, '0.9'], [beta, '0.5'], [tilt, '30'], [tilt, '60'], [r, '0.95']];
    for (const [el, v] of jobs) {
      const t0 = performance.now();
      set(el, v);
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      out.push(performance.now() - t0);
    }
    return out;
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P1.F5 update times at 4x throttle (ms):', times.map((x) => Math.round(x)).join(', '));
  for (const x of times) expect(x).toBeLessThan(PHONE_MS);
});

test('P1.F5: mixed outcome is not red, and a start-up cut-off below the stable limit is described honestly', async ({ page }) => {
  const w = await open(page);
  await R(w).fill('1.05');   // plain GD diverges, momentum (beta 0.7) settles
  await expect(w.locator('.status')).toHaveClass(/warn/);
  await expect(t(w, 'mr-h-settle')).toHaveText('step 42');
  await t(w, 'mr-kappa-300').click();
  await BETA(w).fill('0.81');
  await R(w).fill('1.8');   // below (1 + beta) = 1.81, yet the loss passes 10,000 in the first swing
  await expect(t(w, 'mr-h-settle')).toContainText('diverged after');
  await expect(t(w, 'mr-status')).toContainText('start-up swing');
  await expect(t(w, 'mr-status')).not.toContainText('Momentum diverges');
  await expect(w.locator('.status')).toHaveClass(/bad/);
  await BETA(w).fill('0.7');
  await R(w).fill('1.8');   // above 1.7: a true divergence
  await expect(t(w, 'mr-status')).toContainText('Momentum diverges');
});
