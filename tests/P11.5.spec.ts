import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';
import {
  MODES, MAX_STEP, N, setup, trainTo, stepW, embed, stats, termsAt, verdict, views, encode, lossGrad, gradW, mulberry32, normal,
  type Mode,
} from '../src/widgets/electives/sslCollapse';
import { FAMILIES } from '../src/widgets/electives/jointEmbedding';

const URL = '/electives/self-supervised-learning-theory/';
const LESSON = 'src/content/lessons/electives/self-supervised-learning-theory/index.mdx';
const REF = JSON.parse(readFileSync('tests/data/P11.5-reference.json', 'utf8'));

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
const lab = (page: Page) => page.locator('[data-testid="scl-root"]');
const map = (page: Page) => page.locator('[data-testid="jem-root"]');
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, id: string) => Number((await t(w, id).textContent())!.replace('\u2212', '-'));
const near = (a: number, b: number, tol: number) => expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(tol);

test.describe('P11.5 collapse toy: functions', () => {
  test('TypeScript and the NumPy reference agree for four losses, eight seeds and four steps', () => {
    for (const mode of MODES) for (let seed = 0; seed < 8; seed++) for (const step of [0, 10, 100, 300]) {
      const r = trainTo(mode, seed, step);
      const s = stats(embed(mode, r.W, r.X));
      const tm = termsAt(mode, r.W, r.X, seed, step);
      const e = REF[mode][String(seed)][String(step)];
      const tag = `${mode} seed ${seed} step ${step}`;
      near(s.sd[0], e.sd[0], 1e-9); near(s.sd[1], e.sd[1], 1e-9);
      near(s.rank, e.rank, 1e-9); near(s.corr, e.corr, 1e-9);
      for (const k of ['total', 'inv', 'v', 'c', 'nce'] as const) near(tm[k], e.terms[k], 1e-9);
      expect(Number.isFinite(s.rank), tag).toBe(true);
    }
  });

  test('the gradients are exact: finite differences of the loss in the 2x2 weights', () => {
    for (const mode of MODES) {
      const { X, W } = setup(3);
      const { xa, xb } = views(X, 3, 7);
      const loss = (M: number[][]) => lossGrad(mode, encode(M, xa), encode(M, xb)).terms.total;
      const { gA, gB } = lossGrad(mode, encode(W, xa), encode(W, xb));
      const G = gradW(gA, gB, xa, xb);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
        const h = 1e-6;
        const P = W.map((row) => row.slice()); P[r][c] += h;
        const Q = W.map((row) => row.slice()); Q[r][c] -= h;
        near(G[r][c], (loss(P) - loss(Q)) / (2 * h), 1e-6);
      }
    }
  });

  test('where each loss ends, for all eight starting points: the numbers of the lesson', () => {
    for (let seed = 0; seed < 8; seed++) {
      const end = (m: Mode) => { const r = trainTo(m, seed, MAX_STEP); return stats(embed(m, r.W, r.X)); };
      const p = end('pull'), n = end('nce'), v = end('var'), g = end('vicreg');
      expect(Math.max(...p.sd), `pull ${seed}`).toBeLessThan(0.05);
      expect(Math.abs(p.corr)).toBeGreaterThan(0.99);
      expect(n.rank, `nce ${seed}`).toBeGreaterThan(1.9);
      expect(Math.min(...n.sd)).toBeGreaterThan(0.6);
      expect(v.rank, `var ${seed}`).toBeLessThan(1.05);
      expect(Math.abs(v.corr)).toBeGreaterThan(0.99);
      expect(Math.min(...v.sd)).toBeGreaterThan(0.95);
      expect(g.rank, `vicreg ${seed}`).toBeGreaterThan(1.9);
      expect(Math.min(...g.sd)).toBeGreaterThan(0.8);
      expect(verdict(p, MAX_STEP)).toBe('complete');
      expect(verdict(v, MAX_STEP)).toBe('dimensional');
      expect(verdict(g, MAX_STEP)).toBe('spread');
      expect(verdict(n, MAX_STEP)).toBe('spread');
    }
  });

  test('the numbers quoted in the lesson (seed 0)', () => {
    const at = (m: Mode, s: number) => { const r = trainTo(m, 0, s); return { st: stats(embed(m, r.W, r.X)), tm: termsAt(m, r.W, r.X, 0, s), W: r.W }; };
    const r2 = (x: number) => Math.round(x * 100) / 100;
    const r3 = (x: number) => Math.round(x * 1000) / 1000;
    const start = at('pull', 0).st;
    expect([r2(start.sd[0]), r2(start.sd[1]), r2(start.rank)]).toEqual([1.26, 0.96, 1.88]);
    const pull = at('pull', 300).st;
    expect([r3(pull.sd[0]), r3(pull.sd[1]), r2(pull.rank)]).toEqual([0.005, 0.006, 1]);
    const p60 = at('pull', 60).st;
    expect([r2(p60.rank), r2(p60.corr)]).toEqual([1, -1]);
    const nce = at('nce', 300);
    expect([r2(nce.st.sd[0]), r2(nce.st.sd[1]), r2(nce.st.rank)]).toEqual([0.73, 0.71, 1.94]);
    expect(r3(nce.tm.nce)).toBe(2.209);
    expect(r3(Math.log(24) - nce.tm.nce)).toBe(0.969);
    expect(r3(Math.log(24))).toBe(3.178);
    const va = at('var', 300);
    expect([r2(va.st.sd[0]), r2(va.st.sd[1]), r2(va.st.corr), r2(va.st.rank)]).toEqual([1.05, 1.04, -1, 1]);
    expect([r3(va.W[0][0]), r3(va.W[0][1]), r3(va.W[1][0]), r3(va.W[1][1])]).toEqual([0.709, -0.019, -0.704, 0.016]);
    expect(r2(at('var', 10).st.rank)).toBe(1.99);
    expect(r2(at('var', 100).st.rank)).toBe(1.04);
    const vi = at('vicreg', 300).st;
    expect([r2(vi.sd[0]), r2(vi.sd[1]), r2(vi.corr), r2(vi.rank)]).toEqual([0.92, 0.95, -0.22, 1.95]);
    // other numbers of the text
    expect([Math.log(1024), Math.log(256), Math.log(65536), Math.log(4)].map(r3)).toEqual([6.931, 5.545, 11.09, 1.386]);
    expect(N).toBe(24);
  });

  test('the generators are deterministic, and the noise of step t does not depend on earlier steps', () => {
    const a = mulberry32(5); const b = mulberry32(5);
    expect([a(), a(), normal(a)]).toEqual([b(), b(), normal(b)]);
    const { X } = setup(0);
    expect(views(X, 0, 17)).toEqual(views(X, 0, 17));
    expect(views(X, 0, 17).xa).not.toEqual(views(X, 0, 18).xa);
    // stepping from the stored W equals training from scratch
    const s = setup(0);
    let W = s.W;
    for (let i = 0; i < 25; i++) W = stepW('vicreg', W, s.X, 0, i);
    expect(W).toEqual(trainTo('vicreg', 0, 25).W);
  });

  test('the diagram data: five families, each with a loss, a collapse line and examples', () => {
    expect(FAMILIES.map((f) => f.id)).toEqual(['contrastive', 'redundancy', 'asymmetric', 'jepa', 'mae']);
    for (const f of FAMILIES) { expect(f.lossText.length).toBeGreaterThan(40); expect(f.stops.length).toBeGreaterThan(40); expect(f.examples.length).toBeGreaterThan(5); }
  });
});

test.describe('P11.5 diagram', () => {
  test('each family changes the boxes and the text; the buttons keep their state; no errors', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = map(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-family', 'contrastive');
    await expect(t(w, 'jem-fam-contrastive')).toHaveAttribute('aria-pressed', 'true');
    const seen = new Set<string>();
    for (const f of FAMILIES) {
      await t(w, `jem-fam-${f.id}`).click();
      await expect(w).toHaveAttribute('data-family', f.id);
      await expect(t(w, `jem-fam-${f.id}`)).toHaveAttribute('aria-pressed', 'true');
      await expect(t(w, 'jem-loss')).toHaveText(f.lossText);
      await expect(t(w, 'jem-stops')).toHaveText(f.stops);
      await expect(t(w, 'jem-examples')).toHaveText(f.examples);
      const svg = (await t(w, 'jem-svg').getAttribute('aria-label')) ?? '';
      expect(svg).toContain(f.encL);
      seen.add(svg);
    }
    expect(seen.size).toBe(5);
    // the asymmetric and JEPA diagrams carry a predictor and a no-gradient note
    await t(w, 'jem-fam-asymmetric').click();
    await expect(t(w, 'jem-svg')).toContainText('predictor');
    await expect(t(w, 'jem-svg')).toContainText('no gradient this way');
    await t(w, 'jem-fam-redundancy').click();
    await expect(t(w, 'jem-svg')).not.toContainText('predictor');
    expect(errors).toEqual([]);
  });

  test('keyboard: the family buttons work with Enter and Space; the text fits inside the boxes at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = map(page);
    await ready(w);
    await t(w, 'jem-fam-jepa').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-family', 'jepa');
    await t(w, 'jem-fam-mae').focus();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-family', 'mae');
    // no text in the SVG sticks out of its box: every <text> sits inside the rectangle that holds it (or the loss box)
    for (const f of FAMILIES) {
      await t(w, `jem-fam-${f.id}`).click();
      const bad = await page.evaluate(() => {
        const svg = document.querySelector('[data-testid="jem-svg"]') as SVGSVGElement;
        const rects = Array.from(svg.querySelectorAll('rect.box')).map((r) => r.getBoundingClientRect());
        const out: string[] = [];
        for (const tx of svg.querySelectorAll('text')) {
          const b = tx.getBoundingClientRect();
          if (tx.classList.contains('tl')) continue; // small italic labels sit on the lines, not in boxes
          const inside = rects.some((r) => b.left >= r.left - 0.5 && b.right <= r.right + 0.5 && b.top >= r.top - 0.5 && b.bottom <= r.bottom + 0.5);
          if (!inside) out.push(tx.textContent ?? '');
        }
        return out;
      });
      expect(bad, f.id).toEqual([]);
    }
    const over = await page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="jem-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      return Array.from(r0.querySelectorAll<HTMLElement>('*')).filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5); }).length;
    });
    expect(over).toBe(0);
  });
});

test.describe('P11.5 collapse lab', () => {
  test('the page shows the numbers the functions give: start, and step 300 for each loss', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-mode', 'pull');
    await expect(w).toHaveAttribute('data-step', '0');
    await expect(w).toHaveAttribute('data-verdict', 'start');
    expect(await num(w, 'scl-sd1')).toBeCloseTo(REF.pull['0']['0'].sd[0], 3);
    expect(await num(w, 'scl-rank')).toBeCloseTo(REF.pull['0']['0'].rank, 2);
    const expectVerdict: Record<Mode, string> = { pull: 'complete', nce: 'spread', var: 'dimensional', vicreg: 'spread' };
    for (const mode of MODES) {
      await t(w, `scl-mode-${mode}`).click();
      await t(w, 'scl-end').click();
      await expect(w).toHaveAttribute('data-mode', mode);
      await expect(w).toHaveAttribute('data-step', String(MAX_STEP));
      const e = REF[mode]['0']['300'];
      expect(await num(w, 'scl-sd1')).toBeCloseTo(e.sd[0], 3);
      expect(await num(w, 'scl-sd2')).toBeCloseTo(e.sd[1], 3);
      expect(await num(w, 'scl-corr')).toBeCloseTo(e.corr, 2);
      expect(await num(w, 'scl-rank')).toBeCloseTo(e.rank, 2);
      expect(await num(w, 'scl-loss')).toBeCloseTo(e.terms.total, 3);
      await expect(w).toHaveAttribute('data-verdict', expectVerdict[mode]);
      await expect(t(w, 'scl-verdict')).not.toBeEmpty();
      if (mode === 'nce') {
        await expect(t(w, 'scl-bound')).toContainText('ln 24 = 3.178');
        await expect(t(w, 'scl-bound')).toContainText((Math.log(24) - e.terms.nce).toFixed(3));
      }
      if (mode === 'vicreg') {
        await expect(t(w, 'scl-terms')).toContainText(e.terms.inv.toFixed(3));
        await expect(t(w, 'scl-terms')).toContainText(e.terms.c.toFixed(3));
      }
      if (mode === 'var') await expect(t(w, 'scl-terms')).toContainText('covariance not used');
    }
    // the middle of the pull-only run is a line (dimensional collapse) before it is a point
    await t(w, 'scl-mode-pull').click();
    await w.locator('input[type="range"]').fill('60');
    await expect(w).toHaveAttribute('data-verdict', 'dimensional');
    expect(await num(w, 'scl-rank')).toBeCloseTo(1, 2);
    expect(errors).toEqual([]);
  });

  test('the readouts follow the plotted points', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    await t(w, 'scl-mode-var').click();
    await t(w, 'scl-end').click();
    // read the 24 plotted points back from the SVG and recompute the spread
    const pts = await page.evaluate(() => Array.from(document.querySelectorAll('[data-testid="scl-plot"] g[transform]')).map((g) => (g.getAttribute('transform') ?? '').match(/translate\(([-\d.]+) ([-\d.]+)\)/)!.slice(1, 3).map(Number)));
    expect(pts.length).toBe(24);
    const xs = pts.map((p) => (p[0] - 160) / 56), ys = pts.map((p) => (160 - p[1]) / 56);
    const sd = (a: number[]) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
    expect(sd(xs)).toBeCloseTo(await num(w, 'scl-sd1'), 2);
    expect(sd(ys)).toBeCloseTo(await num(w, 'scl-sd2'), 2);
  });

  test('controls: slider by keyboard, +10, reset, mode switch keeps the step, Play and Pause, aria-pressed', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    const range = w.locator('input[type="range"]');
    await range.focus();
    await page.keyboard.press('End');
    await expect(w).toHaveAttribute('data-step', '300');
    await page.keyboard.press('Home');
    await expect(w).toHaveAttribute('data-step', '0');
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-step', '1');
    await t(w, 'scl-plus10').click();
    await expect(w).toHaveAttribute('data-step', '11');
    await t(w, 'scl-mode-vicreg').click();
    await expect(t(w, 'scl-mode-vicreg')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'scl-mode-pull')).toHaveAttribute('aria-pressed', 'false');
    await expect(w).toHaveAttribute('data-step', '11');
    await expect(t(w, 'scl-live')).toContainText('step 11');
    await t(w, 'scl-reset').click();
    await expect(w).toHaveAttribute('data-step', '0');
    await t(w, 'scl-play').click();
    await expect.poll(async () => Number(await w.getAttribute('data-step')), { timeout: 5000 }).toBeGreaterThan(4);
    await t(w, 'scl-play').click(); // Pause
    const s1 = await w.getAttribute('data-step');
    await page.waitForTimeout(300);
    expect(await w.getAttribute('data-step')).toBe(s1);
  });

  test('Lite Mode: no Play button, and the picture stays still until a button is pressed', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    await t(w, 'scl-play').click();
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
    await expect(t(w, 'scl-play')).toHaveCount(0);
    const s0 = await w.getAttribute('data-step');
    await page.waitForTimeout(400);
    expect(await w.getAttribute('data-step')).toBe(s0);
    await t(w, 'scl-end').click();
    await expect(w).toHaveAttribute('data-step', '300');
  });

  test('phone width: nothing sticks out, and every update takes under the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    const wide = () => page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="scl-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      return Array.from(r0.querySelectorAll<HTMLElement>('*')).filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5); }).map((el) => String(el.className?.baseVal ?? el.className));
    });
    for (const mode of MODES) { await t(w, `scl-mode-${mode}`).click(); await t(w, 'scl-end').click(); expect(await wide(), mode).toEqual([]); }
    // touch targets of the mode buttons are at least 44 px high
    for (const mode of MODES) expect((await t(w, `scl-mode-${mode}`).boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const time = (id: string) => page.evaluate(async (tid) => {
      const t0 = performance.now();
      (document.querySelector(`[data-testid="${tid}"]`) as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const dt: number[] = [];
    // switching the loss at step 300 trains 300 steps of a new loss from scratch: the slowest update
    await t(w, 'scl-reset').click();
    for (const id of ['scl-mode-nce', 'scl-end', 'scl-mode-var', 'scl-mode-vicreg', 'scl-mode-pull', 'scl-mode-nce']) dt.push(await time(id));
    // a fresh mode at step 300 (nothing cached): InfoNCE is the most expensive
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.reload();
    await ready(lab(page));
    const w2 = lab(page);
    await t(w2, 'scl-end').click();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    for (const id of ['scl-mode-nce', 'scl-mode-vicreg']) dt.push(await time(id));
    const dr = await page.evaluate(async () => {
      const el = document.querySelector('[data-testid="scl-root"] input[type="range"]') as HTMLInputElement;
      const t0 = performance.now();
      el.value = '120';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    dt.push(dr);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P11.5 lab at 4x slowdown (ms): ${dt.map((d) => d.toFixed(0)).join(', ')}`);
    for (const d of dt) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P11.5 lesson text', () => {
  test('every runnable cell fits (36 characters) and the static code fits (38, or 33 inside tabs)', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(1);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
    const tab = page.getByRole('tab', { name: 'Code' });
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
    const all = await page.evaluate(() => Array.from(document.querySelectorAll('pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of all) expect(l).toBeLessThanOrEqual(38);
    const inTab = await page.evaluate(() => Array.from(document.querySelectorAll('[role="tabpanel"] pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    expect(inTab.length).toBeGreaterThan(0);
    for (const l of inTab) expect(l).toBeLessThanOrEqual(33);
  });

  test('numbers, names and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/\u2212/g, '-').replace(/\s+/g, ' ');
    for (const s of ['362,880', '313 quantised colours', '50.5%', '36.5%', '30.3%', '29.6%', '27.1%', '14.1%', '60.6% (MoCo', '74.3% (BYOL', '76.5%',
      '3.178', '5.545', '11.09', '1.26', '0.005', '1.94', '75.3%', '(25,25,1)', '(1,1,0)', '0.709', '1.99', '57.5%', '68.6%', '73.2%', '71.4%', '57.3%', '0.1%', '67.7',
      '79.3%', '77.2%', '66.9%', '40.7%', '65.5%', '73.5%', '84.8%', '84.9%', '69.1', '60.7', '66.0', '74.4', '64.8',
      'typically of a lower semantic level', 'has proven essential', 'Doersch', 'Noroozi', 'Zhang, Isola', 'Gidaris', 'Wang and Isola', 'Bardes', 'Zbontar', 'Grill', 'Chen and He', 'Tian, Chen and Ganguli', 'Tschannen', 'Assran', 'Jing, Vincent, LeCun and Tian',
      'P5.16', 'P7.10', 'P1.E5', 'P11.2', 'P8.13', 'P10.E4', 'P5.10', 'P3.B1', 'P0.3', 'P11.6']) {
      expect(text, s).toContain(s);
    }
  });

  test('tables and code never make the lesson body scroll sideways at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const over = await page.evaluate(() => {
      const out: string[] = [];
      const vw = document.documentElement.clientWidth;
      for (const el of document.querySelectorAll<HTMLElement>('main table, main pre, main .runner')) {
        const r = el.getBoundingClientRect();
        if (r.right > vw + 0.5 || el.scrollWidth > el.clientWidth + 1) out.push(el.tagName + ' ' + el.className + ' ' + Math.round(r.right) + ' ' + el.scrollWidth + '/' + el.clientWidth);
      }
      return out;
    });
    expect(over).toEqual([]);
  });

  test('the cell runs and prints what the lesson says', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto(URL);
    const cells = page.locator('.runner');
    await expect(cells).toHaveCount(1);
    await ready(cells.first());
    await cells.first().getByRole('button', { name: /Run/ }).click();
    await expect(cells.first().locator('.runner-out')).toContainText('collapsed 1.386', { timeout: 150_000 });
    const out0 = (await cells.first().locator('.runner-out').textContent()) ?? '';
    for (const s of ['ln n = 1.386', '1.0 0.647 0.740', '0.5 0.283 1.104', '0.1 0.001 1.386', 'collapsed 1.386']) expect(out0, s).toContain(s);
  });

  test('the Code tab shows the real output of the PyTorch code', async ({ page }) => {
    await page.goto(URL);
    const tab = page.getByRole('tab', { name: 'Code' });
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
    const panel = page.locator('[role="tabpanel"]:visible');
    const txt = ((await panel.textContent()) ?? '').replace(/\s+/g, ' ');
    for (const s of ['point 1.99', '1.882 0.000', 'line 1.00', '0.000 8.931', 'healthy 1.99', '0.000 0.152']) expect(txt, s).toContain(s);
  });

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest in every question, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(3);
    let shortest = 0;
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+"(.*)",\s*$/gm)].map((m) => m[1].length);
      expect(opts.length).toBe(4);
      const c = opts[0];
      expect(c).toBeLessThan(Math.max(...opts));
      expect(opts.filter((x) => x === c).length).toBe(1);
      if (c === Math.min(...opts)) shortest++;
    }
    expect(shortest).toBeLessThan(blocks.length);
    expect(quiz).not.toMatch(/\b(first|second|third|fourth|last) option\b/i);
    expect(quiz).not.toMatch(/\b(both|all of the above)\b/i);
  });
});
