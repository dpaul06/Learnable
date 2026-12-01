import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/ml/core-concepts/calibration-and-class-imbalance/';
// Expected values computed with NumPy, SciPy and scikit-learn from the widget's own data
// (tests/data/P3.A10-expected.json; seeds 1 and 2, calibration and test sets of 1,000 cases).
const EXPECTED = JSON.parse(readFileSync('tests/data/P3.A10-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="cr-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, id: string) => parseFloat((await t(w, id).innerText()).replace('−', '-'));
const BINS = (w: Locator) => w.getByRole('slider', { name: /Number of bins/ });
const KSL = (w: Locator) => w.getByRole('slider', { name: /Confidence multiplier/ });
const INSPECT = (w: Locator) => w.getByRole('slider', { name: /Inspect bin/ });

async function setSlider(s: Locator, v: number) {
  await s.fill(String(v));
}

const TOL = 6e-4; // three decimals are shown (rounding 5e-4) and the fits agree to about 1e-6

async function expectMetrics(w: Locator, e: any, B = 10) {
  // poll: the widget updates a moment after a click or a slider change
  await expect.poll(async () => Math.abs((await num(w, 'cr-ece')) - e[String(B)].ece)).toBeLessThan(TOL);
  await expect.poll(async () => Math.abs((await num(w, 'cr-brier')) - e.brier)).toBeLessThan(TOL);
  await expect.poll(async () => Math.abs((await num(w, 'cr-ll')) - e.ll)).toBeLessThan(TOL);
  await expect.poll(async () => Math.abs((await num(w, 'cr-auc')) - e.auc)).toBeLessThan(TOL);
}

const PRESETS: [string, string][] = [['cr-well', 'well'], ['cr-over', 'over'], ['cr-under', 'under']];

test('P3.A10: every preset, fix and bin count matches the NumPy and scikit-learn reference (seed 1)', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const exp = EXPECTED['1'];
  for (const [id, name] of PRESETS) {
    await t(w, id).click();
    for (const [fixId, fix] of [['cr-fix-none', 'none'], ['cr-fix-temp', 'temp'], ['cr-fix-platt', 'platt']]) {
      await t(w, fixId).click();
      for (const B of [2, 5, 10, 20]) {
        await setSlider(BINS(w), B);
        await expectMetrics(w, exp[name].variants[fix], B);
      }
    }
    // The fitted parameters shown next to the fixes
    await setSlider(BINS(w), 10);
    await t(w, 'cr-fix-temp').click();
    await expect.poll(async () => Math.abs((await num(w, 'cr-T')) - exp[name].T)).toBeLessThan(0.006);
    await t(w, 'cr-fix-platt').click();
    await expect.poll(async () => Math.abs((await num(w, 'cr-a')) - exp[name].a)).toBeLessThan(0.006);
    await expect.poll(async () => Math.abs((await num(w, 'cr-b')) - exp[name].b)).toBeLessThan(0.006);
    await t(w, 'cr-fix-none').click();
  }
  expect(errors).toEqual([]);
});

test('P3.A10: the bins (counts, mean prediction, share positive) match NumPy and the lesson text', async ({ page }) => {
  const w = await open(page);
  const exp = EXPECTED['1'];
  for (const [id, name] of PRESETS) {
    await t(w, id).click();
    await setSlider(BINS(w), 10);
    await expect(t(w, id)).toHaveAttribute('aria-checked', 'true');
    const got = JSON.parse((await w.getAttribute('data-bins'))!);
    const want = exp[name].variants.none.bins10;
    expect(got.count).toEqual(want.count);
    want.meanP.forEach((v: number | null, i: number) => {
      if (v === null) expect(got.meanP[i]).toBeNull();
      else expect(got.meanP[i]).toBeCloseTo(v, 9);
    });
    want.obs.forEach((v: number | null, i: number) => {
      if (v === null) expect(got.obs[i]).toBeNull();
      else expect(got.obs[i]).toBeCloseTo(v, 9);
    });
  }
  // Numbers quoted in the lesson for the over-confident starting sample
  await t(w, 'cr-over').click();
  await expect(t(w, 'cr-over')).toHaveAttribute('aria-checked', 'true');
  const got = JSON.parse((await w.getAttribute('data-bins'))!);
  expect(got.count[0]).toBe(405);
  expect(got.count[9]).toBe(217);
  expect(got.meanP[0]).toBeCloseTo(0.02, 2);
  expect(got.obs[0]).toBeCloseTo(0.15, 2);
  expect(got.meanP[9]).toBeCloseTo(0.98, 2);
  expect(got.obs[9]).toBeCloseTo(0.84, 2);
  await expect(t(w, 'cr-ece')).toHaveText('0.140');
  await expect(t(w, 'cr-brier')).toHaveText('0.188');
  await expect(t(w, 'cr-ll')).toHaveText('0.652');
  await expect(t(w, 'cr-auc')).toHaveText('0.832');
  await t(w, 'cr-under').click();
  await expect(t(w, 'cr-ece')).toHaveText('0.099');
  await expect(t(w, 'cr-auc')).toHaveText('0.832');
  await t(w, 'cr-well').click();
  await expect(t(w, 'cr-ece')).toHaveText('0.038');
  for (const [B, v] of [[5, '0.016'], [10, '0.038'], [20, '0.050']] as [number, string][]) {
    await setSlider(BINS(w), B);
    await expect(t(w, 'cr-ece')).toHaveText(v);
  }
});

test('P3.A10: temperature and Platt numbers quoted in the lesson (over-confident, 10 bins)', async ({ page }) => {
  const w = await open(page);
  await t(w, 'cr-over').click();
  await t(w, 'cr-fix-temp').click();
  await expect(t(w, 'cr-T')).toHaveText('2.51');
  await expect(t(w, 'cr-ece')).toHaveText('0.038');
  await expect(t(w, 'cr-brier')).toHaveText('0.165');
  await expect(t(w, 'cr-ll')).toHaveText('0.492');
  await expect(t(w, 'cr-auc')).toHaveText('0.832');
  await expect(t(w, 'cr-before')).toContainText('ECE 0.140, Brier 0.188, log loss 0.652');
  await t(w, 'cr-fix-platt').click();
  await expect(t(w, 'cr-a')).toHaveText('0.41');
  await expect(t(w, 'cr-b')).toHaveText('0.16');
  await expect(t(w, 'cr-ece')).toHaveText('0.053');
  await expect(t(w, 'cr-brier')).toHaveText('0.166');
  await expect(t(w, 'cr-ll')).toHaveText('0.496');
});

test('P3.A10: base rate only is one dot, calibrated, AUC 0.5, and the fixes are disabled', async ({ page }) => {
  const w = await open(page);
  await t(w, 'cr-base').click();
  const exp = EXPECTED['1'].const;
  await expect(t(w, 'cr-mark')).toHaveCount(1);
  await expect.poll(async () => Math.abs((await num(w, 'cr-ece')) - exp.ece10)).toBeLessThan(TOL);
  await expect.poll(async () => Math.abs((await num(w, 'cr-brier')) - exp.brier)).toBeLessThan(TOL);
  await expect.poll(async () => Math.abs((await num(w, 'cr-ll')) - exp.ll)).toBeLessThan(TOL);
  await expect(t(w, 'cr-auc')).toHaveText('0.500');
  await expect(t(w, 'cr-fix-temp')).toBeDisabled();
  await expect(t(w, 'cr-fix-platt')).toBeDisabled();
  await expect(t(w, 'cr-status')).toContainText('AUC is 0.50');
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity/);
});

test('P3.A10: a new sample (seed 2) matches the reference', async ({ page }) => {
  const w = await open(page);
  await t(w, 'cr-new').click();
  const exp = EXPECTED['2'];
  for (const [id, name] of PRESETS) {
    await t(w, id).click();
    for (const fix of ['none', 'temp', 'platt']) {
      await t(w, `cr-fix-${fix}`).click();
      await expectMetrics(w, exp[name].variants[fix], 10);
    }
    await t(w, 'cr-fix-none').click();
  }
});

test('P3.A10: the status names over-confident, under-confident and close to the diagonal', async ({ page }) => {
  const w = await open(page);
  await t(w, 'cr-over').click();
  await expect(t(w, 'cr-status')).toContainText('Over-confident');
  await t(w, 'cr-under').click();
  await expect(t(w, 'cr-status')).toContainText('Under-confident');
  await t(w, 'cr-well').click();
  await expect(t(w, 'cr-status')).toContainText('Close to the diagonal');
  await t(w, 'cr-over').click();
  await t(w, 'cr-fix-temp').click();
  await expect(t(w, 'cr-status')).toContainText('After temperature scaling');
  await expect(t(w, 'cr-status')).toContainText('Close to the diagonal');
});

test('P3.A10: inspect a bin by slider, by tapping a dot and by tapping a bar; keyboard moves the sliders', async ({ page }) => {
  const w = await open(page);
  await t(w, 'cr-over').click();
  await setSlider(INSPECT(w), 1);
  await expect(t(w, 'cr-sel')).toContainText('Bin 1 of 10');
  await expect(t(w, 'cr-sel')).toContainText('405 cases');
  await INSPECT(w).focus();
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'cr-sel')).toContainText('Bin 2 of 10');
  // tapping a bar selects its bin
  const hit = w.locator('rect.hit').nth(9);
  await hit.scrollIntoViewIfNeeded();
  await hit.click({ position: { x: 2, y: 10 } });
  await expect(t(w, 'cr-sel')).toContainText('Bin 10 of 10');
  await expect(t(w, 'cr-sel')).toContainText('217 cases');
  // tapping a dot selects its bin
  await t(w, 'cr-mark').first().dispatchEvent('pointerdown');
  await expect(t(w, 'cr-sel')).toContainText('Bin 1 of 10');
  // an empty bin is described, not shown as NaN
  await t(w, 'cr-under').click();
  await setSlider(BINS(w), 20);
  await setSlider(INSPECT(w), 1);
  await expect(t(w, 'cr-sel')).toContainText('no cases');
  // the bin slider and the multiplier slider by keyboard
  await BINS(w).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(w.getByText(/^19$/).first()).toBeVisible();
  await KSL(w).focus();
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'cr-well')).toHaveAttribute('aria-checked', 'false');
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity/);
});

test('P3.A10: no label text overlaps another, at several bin counts and models', async ({ page }) => {
  const w = await open(page);
  for (const id of ['cr-well', 'cr-over', 'cr-under']) {
    await t(w, id).click();
    for (const B of [2, 10, 20]) {
      await setSlider(BINS(w), B);
      await setSlider(INSPECT(w), 1);
      for (const sel of [1, B]) {
        await setSlider(INSPECT(w), sel);
        const bad = await w.evaluate((root) => {
          const svg = root.querySelector('svg[data-testid="cr-svg"]') as SVGSVGElement;
          const boxes = [...svg.querySelectorAll('text')].map((el) => ({ el, r: (el as SVGTextElement).getBoundingClientRect(), s: el.textContent }));
          const out: string[] = [];
          for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
              const a = boxes[i].r, b = boxes[j].r;
              if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`${boxes[i].s} / ${boxes[j].s}`);
            }
            const sv = svg.getBoundingClientRect();
            const r = boxes[i].r;
            if (r.left < sv.left - 0.5 || r.right > sv.right + 0.5) out.push(`${boxes[i].s} leaves the chart`);
          }
          return out;
        });
        expect(bad).toEqual([]);
      }
    }
  }
});

test('P3.A10: the chart never scrolls the page sideways and fits the widget width', async ({ page }) => {
  const w = await open(page);
  const ok = await w.evaluate((root) => {
    const svg = root.querySelector('svg[data-testid="cr-svg"]') as SVGSVGElement;
    return svg.getBoundingClientRect().width <= root.getBoundingClientRect().width + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1;
  });
  expect(ok).toBe(true);
});

test('P3.A10: one update takes well under 300 ms', async ({ page }) => {
  const w = await open(page);
  const ms = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="cr-root"]')!;
    const s = [...root.querySelectorAll('input[type="range"]')][1] as HTMLInputElement; // number of bins
    const set = (v: number) => {
      const proto = Object.getPrototypeOf(s);
      Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(s, String(v));
      s.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const fix = root.querySelector('[data-testid="cr-fix-platt"]') as HTMLButtonElement;
    fix.click();
    const k = [...root.querySelectorAll('input[type="range"]')][0] as HTMLInputElement;
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(k), 'value')!.set!.call(k, String(0.5 + i * 0.1));
      k.dispatchEvent(new Event('input', { bubbles: true }));
      set(2 + (i % 19));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
    return (performance.now() - t0) / 20;
  });
  expect(ms).toBeLessThan(300);
  await expect(w).toBeVisible();
});

test('P3.A10: the three code cells run in the browser and print the numbers quoted in the lesson', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto(URL);
  const runners = page.locator('.runner');
  await expect(runners).toHaveCount(3);
  const expected: [number, string[]][] = [
    [0, ['ECE 0.1333', 'Brier 0.2667', 'log loss 0.7721', 'reliability 0.0333 - resolution 0.0156 + uncertainty 0.2489 = 0.2667', 'report 0.99: Brier 0.196  log loss 0.929  absolute error 0.206']],
    [1, ['fitted T = 2.78', 'a = 0.36, b = -0.01', 'raw          ECE 0.125  Brier 0.166  log loss 0.577', 'Platt        ECE 0.045  Brier 0.149  log loss 0.457']],
    [2, ['training: 991 positives, 19009 negatives', 'plain        0.049   0.092  0.003  0.003', 'weights      0.335   0.780  0.285  0.003', 'plain, threshold 0.091:     294.5', 'weights + shift, 0.091:    294.7', 'say negative always:        498.1']],
  ];
  for (const [i, lines] of expected) {
    const r = runners.nth(i);
    await ready(r);
    await r.getByRole('button', { name: /Run/ }).click();
    for (const line of lines) await expect(r.locator('.runner-out')).toContainText(line, { timeout: 150_000 });
  }
  expect(errors).toEqual([]);
});
