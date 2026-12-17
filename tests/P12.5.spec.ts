import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const D = JSON.parse(readFileSync('src/widgets/engineering/driftData.json', 'utf8'));
const URL = '/engineering/monitoring-and-drift/';
const SRC = readFileSync('src/content/lessons/engineering/monitoring-and-drift/index.mdx', 'utf8');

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
const dd = (page: Page) => page.locator('[data-testid="dd-root"]');
const sk = (page: Page) => page.locator('[data-testid="sk-root"]');
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, a: string) => Number(await w.getAttribute(a));
const setRange = (w: Locator, v: number, i = 0) => w.locator('input[type=range]').nth(i).evaluate((el, x) => {
  (el as HTMLInputElement).value = String(x); el.dispatchEvent(new Event('input', { bubbles: true }));
}, v);
const wide = (page: Page, rootId: string) => page.evaluate((rid) => {
  const r0 = document.querySelector(`[data-testid="${rid}"]`) as HTMLElement;
  const box = r0.getBoundingClientRect();
  const out: string[] = [];
  for (const el of r0.querySelectorAll<HTMLElement>('*')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
    if (!(el instanceof SVGElement) && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push('text overflow: ' + String(el.className?.baseVal ?? el.className ?? el.tagName));
  }
  return out;
}, rootId);

type Row = { w: number; psi: number; ks: number; p: number; mean: number; shift: number };
const rowsOf = (pat: string, n: number): Row[] => D.patterns[pat][String(n)];
const psi = (e: number[], a: number[], eps = 1e-4) => e.reduce((s, ei, i) => { const x = Math.max(ei, eps), y = Math.max(a[i], eps); return s + (y - x) * Math.log(y / x); }, 0);
const ksD = (x: number[], y: number[]) => {
  const z = [...x, ...y].sort((a, b) => a - b);
  const F = (s: number[], v: number) => s.filter((u) => u <= v).length / s.length;
  return Math.max(...z.map((v) => Math.abs(F(x, v) - F(y, v))));
};
const pKS = (d: number, n: number, m: number) => {
  const lam = d * Math.sqrt((n * m) / (n + m));
  let s = 0; for (let k = 1; k <= 100; k++) s += 2 * (-1) ** (k - 1) * Math.exp(-2 * k * k * lam * lam);
  return Math.min(1, Math.max(0, s));
};

test.describe('P12.5 numbers', () => {
  test('worked examples and formulas quoted in the lesson', () => {
    const e = [0.25, 0.25, 0.25, 0.25], a = [0.1, 0.2, 0.3, 0.4];
    const terms = e.map((ei, i) => (a[i] - ei) * Math.log(a[i] / ei));
    expect(terms.map((v) => v.toFixed(4))).toEqual(['0.1374', '0.0112', '0.0091', '0.0705']);
    expect(psi(e, a).toFixed(3)).toBe('0.228');
    const kl = (p: number[], q: number[]) => p.reduce((s, pi, i) => s + pi * Math.log(pi / q[i]), 0);
    expect(kl(a, e).toFixed(4)).toBe('0.1064'); expect(kl(e, a).toFixed(4)).toBe('0.1218'); expect((kl(a, e) + kl(e, a)).toFixed(4)).toBe('0.2282');
    expect(((1e-4 - 0.25) * Math.log(1e-4 / 0.25)).toFixed(3)).toBe('1.955');
    expect(psi(e, [0, 0.2, 0.3, 0.5]).toFixed(3)).toBe('2.149');
    expect(ksD([1, 2, 3, 4, 5, 6], [3, 4, 5, 6, 7, 8]).toFixed(4)).toBe('0.3333');
    expect(psi([0.5, 0.5], [0.7, 0.3]).toFixed(3)).toBe('0.169');
    expect(ksD([1, 2, 3, 4], [2, 3, 4, 5])).toBeCloseTo(0.25, 12);
    expect((1 - 0.95 ** 50).toFixed(2)).toBe('0.92'); expect(50 * 0.05).toBe(2.5); expect(0.05 / 50).toBeCloseTo(0.001, 12);
    expect((1 - 0.95 ** 20).toFixed(2)).toBe('0.64'); expect(0.05 / 20).toBeCloseTo(0.0025, 12);
    expect((9 / 200).toFixed(3)).toBe('0.045'); expect((9 / 50).toFixed(2)).toBe('0.18');
    expect(pKS(1.358 / Math.sqrt(10000), 20000, 20000)).toBeCloseTo(0.05, 3);
    expect((1.358 / 100).toFixed(4)).toBe('0.0136');
  });

  test('the shipped statistics are what the lesson quotes', () => {
    expect(D.seed).toBe(1251); expect(D.eps).toBe(1e-4);
    expect(D.ref_shares.every((v: number) => Math.abs(v - 0.1) < 1e-9)).toBe(true);
    // PSI recomputed from the shipped decile shares is not available for live rows, so check internal consistency of KS p-values
    for (const pat of Object.keys(D.patterns)) for (const n of D.sizes) for (const r of rowsOf(pat, n)) {
      expect(r.p).toBeCloseTo(pKS(r.ks, D.ref_n, n), 9);
      expect(r.psi).toBeGreaterThan(0);
    }
    const g = rowsOf('incremental', 1000);
    expect(g.find((r) => r.psi >= 0.1)!.w).toBe(7); expect(g.find((r) => r.psi >= 0.25)!.w).toBe(10);
    expect(g.find((r) => r.p < 0.05)!.w).toBe(3);
    expect(g[6].psi.toFixed(3)).toBe('0.143');
    const s = rowsOf('sudden', 1000);
    expect(s[5].psi.toFixed(3)).toBe('0.015'); expect(s[6].psi.toFixed(3)).toBe('0.344');
    const sea = rowsOf('seasonal', 1000);
    expect(sea.filter((r) => r.psi >= 0.1).map((r) => r.w)).toEqual([2, 3, 4, 8, 9, 10]);
    expect(sea.filter((r) => r.p < 0.05).length).toBe(10);
    const n200 = rowsOf('none', 200);
    expect(n200.filter((r) => r.psi >= 0.1).map((r) => r.w)).toEqual([8]);
    expect(n200[7].psi.toFixed(3)).toBe('0.107');
    expect(rowsOf('none', 1000).filter((r) => r.psi >= 0.1 || r.p < 0.05).length).toBe(0);
    const tiny = rowsOf('tiny', 20000);
    expect(tiny.filter((r) => r.p < 0.05).length).toBe(12);
    expect(tiny.filter((r) => r.p < 0.0001).length).toBe(9);
    expect(Math.max(...tiny.map((r) => r.psi))).toBeLessThan(0.005);
    expect(Math.max(...tiny.map((r) => r.psi)).toFixed(3)).toBe('0.004');
    expect(D.pop_psi['0.3'].toFixed(2)).toBe('0.09'); expect(D.pop_psi['0.5'].toFixed(2)).toBe('0.24'); expect(D.pop_psi['0.3']).toBe(0.0861); expect(D.pop_psi['0.5']).toBe(0.2377);
    expect(D.none_mean_psi['20000'].toFixed(3)).toBe('0.001'); expect(D.none_mean_psi['200'].toFixed(3)).toBe('0.054');
    expect(D.scipy_check.by_size['200']).toBeLessThan(0.02); expect(D.scipy_check.by_size['200']).toBeGreaterThan(D.scipy_check.by_size['20000']);
    expect(rowsOf('tiny', 200).filter((r) => r.p < 0.05).length).toBe(1);
    const c = D.concept; const by = Object.fromEntries(c.scenarios.map((x: { key: string }) => [x.key, x]));
    expect(c.train_acc).toBe(0.89); expect(c.train_pred_pos).toBe(0.4874); expect(c.cut.toFixed(2)).toBe('0.04');
    expect(by.none.acc).toBe(0.8932); expect(by.none.psi.toFixed(3)).toBe('0.002');
    expect(by.harmless.psi.toFixed(2)).toBe('2.86'); expect(by.harmless.acc.toFixed(3)).toBe('0.900'); expect(by.harmless.pred_pos).toBe(0.975);
    expect(by.hurts.psi.toFixed(2)).toBe('3.42'); expect(by.hurts.acc.toFixed(3)).toBe('0.495');
    expect(by.concept.psi.toFixed(3)).toBe('0.002'); expect(by.concept.pred_pos).toBe(0.4754); expect(by.concept.true_pos).toBe(0.214); expect(by.concept.acc.toFixed(3)).toBe('0.661');
    // every figure in the second list of the lesson text appears in the source
    for (const q of ['2.86', '97.5', '48.7', '0.900', '3.42', '0.495', '0.661', '21.4', '47.5', '0.893', '0.344', '0.015', '0.107']) expect(SRC).toContain(q);
  });
});

test.describe('P12.5 drifting distribution', () => {
  test('patterns, sizes, weeks and alerts show the shipped numbers', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = dd(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-pattern', 'incremental');
    await expect(w).toHaveAttribute('data-size', '1000');
    for (const [pat, n, week] of [['incremental', 1000, 7], ['sudden', 1000, 7], ['seasonal', 1000, 9], ['none', 200, 8], ['tiny', 20000, 3]] as const) {
      await t(w, `dd-pattern-${pat}`).click();
      await expect(t(w, `dd-pattern-${pat}`)).toHaveAttribute('aria-pressed', 'true');
      await t(w, `dd-size-${n}`).click();
      await setRange(w, week);
      const r = rowsOf(pat, n)[week - 1];
      await expect(w).toHaveAttribute('data-week', String(week));
      expect(await num(w, 'data-psi')).toBeCloseTo(r.psi, 9);
      expect(await num(w, 'data-ks')).toBeCloseTo(r.ks, 9);
      await expect(t(w, 'dd-psi')).toContainText(r.psi.toFixed(3));
      await expect(t(w, 'dd-ks')).toContainText(r.ks.toFixed(3));
    }
    await t(w, 'dd-pattern-tiny').click(); await t(w, 'dd-size-20000').click();
    await expect(t(w, 'dd-counts')).toContainText('0 with PSI at least 0.10; 12 with KS p below 0.05');
    await expect(t(w, 'dd-p')).toContainText(/< 0\.0001|0\.0\d+/);
    // threshold and persistence
    await t(w, 'dd-pattern-none').click(); await t(w, 'dd-size-200').click();
    await expect(t(w, 'dd-first')).toContainText('week 8');
    await t(w, 'dd-twice').click();
    await expect(t(w, 'dd-twice')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'dd-first')).toContainText('none in 12 weeks');
    await t(w, 'dd-pattern-sudden').click(); await t(w, 'dd-size-1000').click();
    await expect(t(w, 'dd-first')).toContainText('week 8');
    await t(w, 'dd-twice').click();
    await expect(t(w, 'dd-first')).toContainText('week 7');
    await t(w, 'dd-pattern-incremental').click();
    await setRange(w, 0.25, 1);
    await expect(t(w, 'dd-first')).toContainText('week 10');
    await setRange(w, 0.1, 1);
    await expect(t(w, 'dd-first')).toContainText('week 7');
    await t(w, 'dd-pattern-seasonal').click();
    await expect(t(w, 'dd-counts')).toContainText('6 with PSI at least 0.10; 10 with KS p below 0.05');
    await t(w, 'dd-twice').click();
    await expect(t(w, 'dd-counts')).toContainText('4 with PSI at least 0.10 twice running; 10 with KS p below 0.05');
    expect(errors).toEqual([]);
  });

  test('Step and Play move through the weeks; Play is off in Lite Mode', async ({ page }) => {
    await page.goto(URL);
    const w = dd(page);
    await ready(w);
    await t(w, 'dd-reset').click();
    await expect(w).toHaveAttribute('data-week', '1');
    await t(w, 'dd-step').click();
    await expect(w).toHaveAttribute('data-week', '2');
    await t(w, 'dd-play').click();
    await expect(w).toHaveAttribute('data-playing', 'true');
    await expect.poll(() => num(w, 'data-week'), { timeout: 5000 }).toBeGreaterThan(3);
    await t(w, 'dd-play').click();
    await expect(w).toHaveAttribute('data-playing', 'false');
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
    await expect(t(w, 'dd-play')).toBeDisabled();
    await expect(t(w, 'dd-lite')).toBeVisible();
    await t(w, 'dd-reset').click();
    await t(w, 'dd-step').click();
    await expect(w).toHaveAttribute('data-week', '2');
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('keyboard slider, no overflow at 360 px, no NaN, update time at 4x slowdown', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = dd(page);
    await ready(w);
    expect(await wide(page, 'dd-root')).toEqual([]);
    const slider = w.locator('input[type=range]').first();
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-week', '2');
    await page.keyboard.press('End');
    await expect(w).toHaveAttribute('data-week', '12');
    await page.keyboard.press('Home');
    await expect(w).toHaveAttribute('data-week', '1');
    for (const p of ['seasonal', 'sudden', 'tiny']) { await t(w, `dd-pattern-${p}`).click(); await t(w, 'dd-size-20000').click(); expect(await wide(page, 'dd-root')).toEqual([]); }
    expect(await w.innerText()).not.toMatch(/NaN|undefined|Infinity/);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const ds = await page.evaluate(async () => {
      const out: number[] = [];
      for (const [kind, x] of [['click', 'dd-pattern-incremental'], ['range', 9], ['click', 'dd-size-200'], ['click', 'dd-step']] as const) {
        const t0 = performance.now();
        if (kind === 'click') (document.querySelector(`[data-testid="${x}"]`) as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }));
        else { const inp = document.querySelector('[data-testid="dd-root"] input[type=range]') as HTMLInputElement; inp.value = String(x); inp.dispatchEvent(new Event('input', { bubbles: true })); }
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        out.push(performance.now() - t0);
      }
      return out;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P12.5 drift widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P12.5 data drift against concept drift', () => {
  test('the four situations give the four readings', async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = sk(page);
    await ready(w);
    const verdicts: Record<string, string> = {
      none: 'No alarm and accuracy is as before.',
      harmless: 'The input alarm fires, but accuracy is fine: the data moved with no harm to accuracy.',
      hurts: 'The input alarm fires and accuracy fell: the alarm was right.',
      concept: 'No input alarm, yet accuracy fell: only labels reveal it.',
    };
    for (const s of D.concept.scenarios) {
      await t(w, `sk-${s.key}`).click();
      await expect(t(w, `sk-${s.key}`)).toHaveAttribute('aria-pressed', 'true');
      expect(await num(w, 'data-acc')).toBeCloseTo(s.acc, 9);
      await expect(t(w, 'sk-verdict')).toHaveText(verdicts[s.key]);
      await expect(t(w, 'sk-acc')).toContainText(`${(100 * s.acc).toFixed(1)}%`);
      await expect(t(w, 'sk-psi')).toContainText(s.psi.toFixed(3));
      expect(await wide(page, 'sk-root')).toEqual([]);
    }
    expect(await w.innerText()).not.toMatch(/NaN|undefined|Infinity/);
    expect(errors).toEqual([]);
  });
});

test.describe('P12.5 cells and page', () => {
  test('the cells print what the lesson says', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const rs = page.locator('.runner');
    for (const [i, exp] of [[0, ['mean shift 5.271', 'PSI 0.282', 'top bin ref 0.1', 'top bin live 0.203']], [1, ['200 0.090 0.3927', '2000 0.041 0.0752', '20000 0.022 0.0001']]] as const) {
      const r = rs.nth(i); await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of exp) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('cell lines at most 36 characters, printed lines under 40, Code tab at most 33', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(2);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
    for (const blk of SRC.split('expected={`').slice(1)) for (const l of blk.split('`}')[0].split('\n')) expect(l.length, l).toBeLessThan(40);
    const code = SRC.slice(SRC.indexOf('<Tab name="Code">')).split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
  });

  test('quiz: correct option never the longest; no position words', () => {
    const quiz = SRC.slice(SRC.indexOf('<Quiz'), SRC.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(4);
    let shortest = 0;
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+'(.*)',\s*$/gm)].map((m) => m[1].replace(/\$/g, '').length);
      const ans = Number(blk.match(/answer: (\d)/)![1]);
      expect(opts.length).toBe(4);
      const others = opts.filter((_, i) => i !== ans);
      expect(opts[ans]).toBeLessThan(Math.max(...others));
      if (opts[ans] <= Math.min(...others)) shortest++;
    }
    expect(shortest).toBeLessThan(blocks.length);
    expect([...quiz.matchAll(/explain: '(.*)',$/gm)].map((m) => m[1]).join(' ')).not.toMatch(/\b(first|second|third|fourth|last) (option|choice|answer)\b/i);
  });

  test('page: no first person, no overflow at 360 px, height within the limit', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const text = await page.locator('main').innerText();
    expect(text).not.toMatch(/\bI (checked|ran|measured|tried)\b|\bmy run\b|\bwe\b/i);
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
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log(`P12.5 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
