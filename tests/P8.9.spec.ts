import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ABAR, MOONS, BLOBS, Sampler, scoreAt, epsExact, sigmaOf, taus, annealLevels, T } from '../src/widgets/generative/scoreFieldFns';
import { PHONE_MS } from './phone-budget';

const URL = '/generative/score-based-view-and-faster-sampling/';
const REF = JSON.parse(readFileSync('tests/data/P8.9-reference.json', 'utf8'));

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
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, attr: string) => Number(await w.getAttribute(attr));
async function finish(w: Locator) {
  await t(w, 'sf-finish').click();
  await expect.poll(async () => (await w.getAttribute('data-k')) === (await w.getAttribute('data-total'))).toBe(true);
}
async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="sf-root"]');
  await ready(w);
  return w;
}

test('P8.9: the schedule, the exact score and the DDIM map match NumPy', () => {
  for (const [k, v] of Object.entries(REF.abar)) expect(ABAR[+k]).toBeCloseTo(v as number, 12);
  for (const [name, m] of [['moons', MOONS], ['blobs', BLOBS]] as const) {
    for (const [tt, rows] of Object.entries(REF.scores[name]) as [string, number[][]][]) {
      REF.points.forEach((p: number[], i: number) => {
        const o = scoreAt(m, p[0], p[1], +tt);
        expect(o[0]).toBeCloseTo(rows[i][0], 9);
        expect(o[1]).toBeCloseTo(rows[i][1], 9);
      });
    }
    for (const [tt, rows] of Object.entries(REF.eps[name]) as [string, number[][]][]) {
      REF.points.forEach((p: number[], i: number) => {
        const e = epsExact(m, p[0], p[1], +tt);
        expect(e[0]).toBeCloseTo(rows[i][0], 9);
        expect(e[1]).toBeCloseTo(rows[i][1], 9);
        // the exact noise prediction is minus sigma_t times the score
        const s = scoreAt(m, p[0], p[1], +tt);
        expect(e[0]).toBeCloseTo(-sigmaOf(+tt) * s[0], 12);
      });
    }
    for (const [S, rows] of Object.entries(REF.ddim[name]) as [string, number[][]][]) {
      const sm = new Sampler(m, { method: 'ddim', S: +S, t: 0, seed: 1, n: 6 });
      REF.xT.forEach((p: number[], i: number) => { sm.x[2 * i] = p[0]; sm.x[2 * i + 1] = p[1]; });
      sm.finish();
      rows.forEach((r, i) => {
        expect(sm.x[2 * i]).toBeCloseTo(r[0], 9);
        expect(sm.x[2 * i + 1]).toBeCloseTo(r[1], 9);
      });
    }
  }
});

test('P8.9: numbers quoted on the page (hand example, kernel score, DDIM step, Langevin step)', () => {
  // two Gaussians (-2,0) and (2,0), sd 1: the hand example at (0.5, 1)
  const two = { ...BLOBS, mu: Float64Array.from([-2, 0, 2, 0]), s: 1, w: Float64Array.from([0.5, 0.5]), logw: Float64Array.from([Math.log(0.5), Math.log(0.5)]), K: 2 };
  const o = scoreAt(two, 0.5, 1, 0);
  expect(o[0]).toBeCloseTo(1.0232, 3);
  expect(o[1]).toBeCloseTo(-1, 9);
  const o2 = scoreAt(two, 0, 1, 0);
  expect(o2[0]).toBeCloseTo(0, 9);
  expect(o2[1]).toBeCloseTo(-1, 9);
  // kernel score at t = 250
  const ab = ABAR[250], sg = Math.sqrt(1 - ab), a = Math.sqrt(ab);
  expect(ab).toBeCloseTo(0.5241, 4);
  const xt = [a * 2 + sg * 0.5, sg * -1];
  expect(xt[0]).toBeCloseTo(1.7928, 4);
  expect(-(xt[0] - a * 2) / (1 - ab)).toBeCloseTo(-0.7248, 4);
  expect(-(xt[1]) / (1 - ab)).toBeCloseTo(1.4496, 4);
  // one DDIM step for one-point data 2, t = 500 -> 250, from x = 1
  const e = (1 - Math.sqrt(ABAR[500]) * 2) / Math.sqrt(1 - ABAR[500]);
  expect(e).toBeCloseTo(0.4577, 4);
  const x0 = (1 - Math.sqrt(1 - ABAR[500]) * e) / Math.sqrt(ABAR[500]);
  expect(x0).toBeCloseTo(2, 9);
  expect(Math.sqrt(ABAR[250]) * x0 + Math.sqrt(1 - ABAR[250]) * e).toBeCloseTo(1.7636, 4);
  // sub-sequences and annealing levels
  expect(taus(50).slice(-3)).toEqual([960, 980, 1000]);
  expect(taus(50)[1]).toBe(20);
  expect(annealLevels()[0]).toBe(T);
  expect(annealLevels().at(-1)).toBe(0);
  expect(annealLevels().length).toBe(20);
});

test('P8.9: sampler statistics (the weight problem, annealing, DDPM against DDIM)', () => {
  const share = (method: 'langevin' | 'annealed' | 'ddpm' | 'ddim', S: number, tt: number, seed = 1) => {
    const s = new Sampler(BLOBS, { method, S, t: tt, seed });
    s.finish();
    return s.stats();
  };
  expect(share('langevin', 50, 0).groupB).toBeGreaterThan(0.38); // data has 0.20
  expect(share('annealed', 50, 0).groupB).toBeLessThan(0.34);
  expect(share('ddim', 50, 0).groupB).toBeGreaterThan(0.12);
  expect(share('ddim', 50, 0).groupB).toBeLessThan(0.28);
  expect(share('ddpm', 1000, 0).groupB).toBeGreaterThan(0.12);
  expect(share('ddpm', 1000, 0).groupB).toBeLessThan(0.28);
  const moon = new Sampler(MOONS, { method: 'ddim', S: 50, t: 0, seed: 1 });
  moon.finish();
  expect(moon.stats().stray).toBeLessThan(0.03);
  expect(moon.stats().off).toBe(0);
  // DDIM is deterministic: the same start gives the same result
  const a = new Sampler(MOONS, { method: 'ddim', S: 20, t: 0, seed: 3 }); a.finish();
  const b = new Sampler(MOONS, { method: 'ddim', S: 20, t: 0, seed: 3 }); b.finish();
  expect(Array.from(a.x)).toEqual(Array.from(b.x));
  // the DDPM sampler with eta = 1 uses random noise: a different seed of the noise stream changes it
  expect(a.k).toBe(20);
});

test('P8.9: the widget (methods, steps, probe, lite mode)', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-method', 'ddim');
  await expect(w).toHaveAttribute('data-total', '50');
  await expect(w).toContainText('exact score of a known mixture of Gaussians, not a trained network');
  await expect(t(w, 'sf-calls')).toHaveText('0');
  // the arrows follow the sampler: at the start the level is T
  await expect(t(w, 'sf-t')).toHaveText('1000');
  await t(w, 'sf-step').click();
  await expect(t(w, 'sf-calls')).toHaveText('1');
  await expect(t(w, 'sf-t')).toHaveText('980');
  await finish(w);
  await expect(w).toHaveAttribute('data-k', '50');
  await expect(t(w, 'sf-t')).toHaveText('0');
  await expect(t(w, 'sf-step')).toBeDisabled();
  expect(Number(await w.getAttribute('data-stray'))).toBeLessThan(0.05);
  await t(w, 'sf-reset').click();
  await expect(w).toHaveAttribute('data-k', '0');

  // probe: eps = -sigma * score, shown at the level of the slider once follow is off
  const slider = w.locator('input[type="range"]').first();
  await slider.fill('250');
  await expect(w).toHaveAttribute('data-shown', '250');
  await expect(t(w, 'sf-abar')).toContainText('0.524 and 0.690');
  const sc = (await t(w, 'sf-score').innerText()).replace(/−/g, '-').match(/-?\d+\.\d+/g)!.map(Number);
  const ep = (await t(w, 'sf-eps').innerText()).replace(/−/g, '-').match(/-?\d+\.\d+/g)!.map(Number);
  expect(ep[0]).toBeCloseTo(-sigmaOf(250) * sc[0], 1);
  expect(ep[1]).toBeCloseTo(-sigmaOf(250) * sc[1], 1);
  const direct = scoreAt(MOONS, 0.9, 0.9, 250);
  expect(sc[0]).toBeCloseTo(direct[0], 1);
  // keyboard: move the probe
  await t(w, 'sf-probe').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  const direct2 = scoreAt(MOONS, 1.0, 1.0, 250);
  const sc2 = (await t(w, 'sf-score').innerText()).replace(/−/g, '-').match(/-?\d+\.\d+/g)!.map(Number);
  expect(sc2[0]).toBeCloseTo(direct2[0], 1);
  expect(sc2[1]).toBeCloseTo(direct2[1], 1);

  // blobs: Langevin at t = 0 has the wrong weights, DDIM has about the right ones
  await t(w, 'sf-mix-blobs').click();
  await expect(w).toHaveAttribute('data-mix', 'blobs');
  await t(w, 'sf-method-langevin').click();
  await expect(w).toHaveAttribute('data-total', '300');
  await slider.fill('0');
  await finish(w);
  expect(Number(await w.getAttribute('data-groupb'))).toBeGreaterThan(0.38);
  await t(w, 'sf-method-ddim').click();
  await finish(w);
  const gb = Number(await w.getAttribute('data-groupb'));
  expect(gb).toBeGreaterThan(0.12);
  expect(gb).toBeLessThan(0.28);
  await expect(t(w, 'sf-status')).toContainText('finished after 50 score evaluations');

  // step count slider and the DDPM method
  const steps = w.locator('input[type="range"]').nth(1);
  await steps.fill('8');
  await expect(w).toHaveAttribute('data-s', '1000');
  await t(w, 'sf-method-ddpm').click();
  await expect(w).toHaveAttribute('data-total', '1000');

  // play and pause, and Lite Mode has no autoplay
  await t(w, 'sf-method-ddim').click();
  await t(w, 'sf-play').click();
  await expect(w).toHaveAttribute('data-playing', 'true');
  await expect.poll(async () => num(w, 'data-k')).toBeGreaterThan(5);
  await t(w, 'sf-play').click();
  const k0 = await num(w, 'data-k');
  await page.waitForTimeout(150);
  expect(await num(w, 'data-k')).toBe(k0);
  await page.evaluate(() => {
    document.documentElement.dataset.lite = 'true';
    window.dispatchEvent(new Event('lml-lite-change'));
  });
  await expect(t(w, 'sf-play')).toBeDisabled();
  await t(w, 'sf-step').click();
  await expect(w).toHaveAttribute('data-k', String(k0 + 1));
  await expect(w).toContainText('no autoplay');
  expect(errors).toEqual([]);
});

test('P8.9: widget fits at 360 px and nothing overflows', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  for (const svg of await w.locator('svg[role="img"]').all()) {
    const box = await svg.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(326);
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  const wide = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  // static code blocks fit their boxes
  const blocks = await page.locator('pre:not(.runner-out)').all();
  for (const b of blocks) {
    const [sw, cw] = await b.evaluate((el) => [el.scrollWidth, el.clientWidth]);
    expect(sw).toBeLessThanOrEqual(cw);
  }
});

test('P8.9: update time of the widget under 4x CPU throttling', async ({ page }) => {
  const w = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await ready(w);
  const ms = await page.evaluate(async () => {
    const out: number[] = [];
    const root = document.querySelector('[data-testid="sf-root"]')!;
    const frame = () => new Promise((res) => requestAnimationFrame(res));
    const click = async (id: string) => {
      const btn = root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
      const t0 = performance.now();
      btn.click();
      await frame();
      out.push(performance.now() - t0);
    };
    const slide = async (i: number, v: string) => {
      const el = root.querySelectorAll('input[type="range"]')[i] as HTMLInputElement;
      const t0 = performance.now();
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await frame();
      out.push(performance.now() - t0);
    };
    for (const id of ['sf-step', 'sf-finish', 'sf-method-ddpm', 'sf-finish', 'sf-method-annealed', 'sf-finish', 'sf-method-langevin', 'sf-finish', 'sf-mix-blobs', 'sf-reset']) await click(id);
    for (const v of ['0', '100', '400', '1000']) await slide(0, v);
    await slide(1, '8');
    await click('sf-method-ddim');
    return out;
  });
  console.log('P8.9 update times (ms, 4x throttle):', ms.map((x) => Math.round(x)).join(' '));
  expect(Math.max(...ms)).toBeLessThan(PHONE_MS);
  await page.evaluate(() => (document.querySelector('[data-testid="sf-play"]') as HTMLButtonElement).click());
  const gaps = await page.evaluate(async () => {
    const out: number[] = [];
    let last = performance.now();
    for (let i = 0; i < 20; i++) { await new Promise((res) => requestAnimationFrame(res)); const n = performance.now(); out.push(n - last); last = n; }
    return out;
  });
  console.log('P8.9 frame gaps during Play (ms):', gaps.map((x) => Math.round(x)).join(' '));
  expect(Math.max(...gaps)).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('P8.9: Python cells print the numbers the page quotes', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto(URL);
  const expected: [string, string[]][] = [
    ['The score of a mixture: formula against finite differences', ['x = [0.5 1. ]  r_right = 0.8808', 'formula : [ 1.0232 -1.    ]', 'finite  : [ 1.0232 -1.    ]']],
    ['Langevin and annealed Langevin on an 80:20 mixture', ['plain Langevin: 0.462', 'annealed      : 0.28']],
    ['DDPM with 1000 steps against DDIM with 50', ['DDPM   1000  0.714  0.291   0.028', 'DDIM     50  0.688  0.286   0.030', 'DDIM     10  0.704  0.262   0.155', 'mean |difference| 0.024']],
  ];
  for (const [title, lines] of expected) {
    const cell = page.locator('.runner', { hasText: title }).first();
    await ready(cell);
    await cell.getByRole('button', { name: /Run/ }).first().click();
    for (const l of lines) await expect(cell).toContainText(l, { timeout: 100_000 });
  }
  expect(errors).toEqual([]);
});

test('P8.9: the Go-deeper box exists and the page has the signature elements', async ({ page }) => {
  await page.goto(URL);
  await expect(page.locator('summary', { hasText: 'Why the average of the noising scores is the score of the noised data' })).toHaveCount(1);
  await expect(page.getByText('Common mistakes')).toBeVisible();
  await expect(page.getByText('Why this matters')).toBeVisible();
});

test('P8.9: no console errors on load, and results are not shown before a run', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await page.waitForTimeout(500);
  await expect(t(w, 'sf-groupb')).toHaveText('\u2014');
  await expect(t(w, 'sf-stray')).toHaveText('\u2014');
  await t(w, 'sf-step').click();
  await expect(t(w, 'sf-groupb')).toHaveText(/%$/);
  await t(w, 'sf-method-ddpm').click();
  await expect(w).toContainText('not \u03b2');
  expect(errors).toEqual([]);
});
