import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { PHONE_MS } from './phone-budget';
import { METHODS, makeLab, type MethodId, type ForecastData } from '../src/widgets/electives/forecastCore';

const URL = '/electives/deep-learning-for-time-series/';
const LESSON = 'src/content/lessons/electives/deep-learning-for-time-series/index.mdx';
const REF = JSON.parse(readFileSync('tests/data/P11.4-reference.json', 'utf8'));
const DATA = JSON.parse(readFileSync('src/widgets/electives/forecastData.json', 'utf8')) as ForecastData;
const { ORIGINS, N_ORIGINS, SCALE, SERIES, forecast, truth, maeAt, maeAll, maeStep, mase } = makeLab(DATA);
const IDS = METHODS.map((m) => m.id);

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
const fl = (page: Page) => page.locator('[data-testid="fl-root"]');
const f2 = (x: number) => (Math.round(x * 100) / 100).toFixed(2);
const wide = (page: Page, rootId: string) => page.evaluate((rid) => {
  const r0 = document.querySelector(`[data-testid="${rid}"]`) as HTMLElement;
  const box = r0.getBoundingClientRect();
  const out: string[] = [];
  for (const el of r0.querySelectorAll<HTMLElement>('*')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push('text overflow: ' + String(el.className?.baseVal ?? el.className ?? el.tagName));
  }
  return out;
}, rootId);

test.describe('P11.4 maths', () => {
  test('the recorded forecasts and the scores agree with the notebook reference', () => {
    expect(ORIGINS).toEqual(REF.origins);
    expect(SCALE).toBeCloseTo(REF.scale, 5);
    expect(N_ORIGINS).toBe(57);
    for (const id of IDS) {
      const r = REF.methods[id];
      expect(maeAll(id, 48), id).toBeCloseTo(r.mae, 2);
      expect(mase(maeAll(id, 48)), id).toBeCloseTo(r.mase, 2);
      for (const h of [1, 6, 24, 48]) {
        expect(maeStep(id, h), `${id} step ${h}`).toBeCloseTo(r.maeByH[h - 1], 2);
        const cum = r.maeByH.slice(0, h).reduce((a: number, b: number) => a + b, 0) / h;
        expect(maeAll(id, h), `${id} cum ${h}`).toBeCloseTo(cum, 2);
      }
    }
  });

  test('the series and the forecasts have the right shape and the baselines are what they say', () => {
    expect(SERIES.length).toBe(3600);
    for (const id of IDS) {
      expect(forecast(id, 0).length).toBe(48);
      expect(forecast(id, N_ORIGINS - 1).length).toBe(48);
    }
    for (let oi = 0; oi < N_ORIGINS; oi++) {
      const o = ORIGINS[oi];
      expect(forecast('naive', oi).every((v) => Math.abs(v - SERIES[o]) < 1e-9)).toBe(true);
      const sn = forecast('snaive24', oi);
      for (let k = 0; k < 48; k++) expect(Math.abs(sn[k] - SERIES[o - 23 + (k % 24)])).toBeLessThan(2e-3);
      const sw = forecast('snaive168', oi);
      for (let k = 0; k < 48; k++) expect(Math.abs(sw[k] - SERIES[o - 167 + (k % 168)])).toBeLessThan(2e-3);
      expect(truth(oi)[0]).toBe(SERIES[o + 1]);
    }
  });

  test('numbers quoted in the text', () => {
    const at = (id: MethodId, oi: number, h: number) => maeAt(id, oi, h);
    expect(ORIGINS[24]).toBe(3167);
    expect(f2(at('snaive24', 24, 24))).toBe('1.80'); expect(f2(mase(at('snaive24', 24, 24)))).toBe('0.83');
    expect(f2(at('patch', 24, 24))).toBe('3.39'); expect(f2(mase(at('patch', 24, 24)))).toBe('1.56');
    expect(ORIGINS[5]).toBe(2939);
    expect(f2(at('patch', 5, 48))).toBe('1.66'); expect(f2(at('snaive24', 5, 48))).toBe('2.44');
    expect(f2(maeAll('naive', 1))).toBe('1.49'); expect(f2(maeAll('snaive24', 1))).toBe('2.76');
    expect(f2(maeAll('naive', 48))).toBe('7.41'); expect(f2(maeAll('snaive24', 48))).toBe('2.53');
    expect(f2(maeAll('patch', 48))).toBe('2.36'); expect(f2(maeAll('linear', 48))).toBe('2.36');
    expect(f2(mase(maeAll('patch', 48)))).toBe('1.08'); expect(f2(mase(maeAll('linear', 48)))).toBe('1.09');
    expect(f2(mase(maeAll('snaive24', 48)))).toBe('1.16');
    expect(f2(mase(maeAll('naive', 48)))).toBe('3.41');
    expect(f2(mase(maeAll('snaive168', 48)))).toBe('1.72');
    expect(f2(SCALE)).toBe('2.17');
    // the three stretches of the text (seed 0): first 15 origins, middle 18, last 24
    const stretch = (id: MethodId, a: number, b: number) => { let s = 0; for (let oi = a; oi < b; oi++) s += maeAt(id, oi, 48); return s / (b - a); };
    expect(f2(stretch('snaive24', 0, 15))).toBe('2.13'); expect(f2(stretch('snaive24', 15, 33))).toBe('3.07'); expect(f2(stretch('snaive24', 33, 57))).toBe('2.37');
    expect(f2(stretch('linear', 15, 33))).toBe('4.11'); expect(f2(stretch('patch', 15, 33))).toBe('4.07');
  });

  test('worked examples and exercises', () => {
    const scale = (v: number[]) => v.slice(1).reduce((a, x, i) => a + Math.abs(x - v[i]), 0) / (v.length - 1);
    expect(scale([10, 12, 11, 14, 13, 15])).toBeCloseTo(1.8, 12);
    expect(2 / 1.8).toBeCloseTo(1.111, 3);
    expect(scale([5, 7, 6, 9, 8])).toBe(1.75);
    expect(2 / 1.75).toBeCloseTo(1.143, 3);
    expect(Math.floor((96 - 16) / 8) + 2).toBe(12);
    expect(96 ** 2 / 12 ** 2).toBe(64);
    expect(Math.floor((336 - 16) / 8) + 2).toBe(42); expect(Math.floor((512 - 16) / 8) + 2).toBe(64); expect(Math.floor((168 - 16) / 8) + 2).toBe(21);
    expect(168 ** 2 / 21 ** 2).toBe(64);
    expect(2 * 336 * 96).toBe(64512); expect(2 * 336 * 96 + 2 * 96).toBe(64704); expect(2 * 168 * 48 + 2 * 48).toBe(16224); expect(168 * 48 + 48).toBe(8112);
    const pin = (tau: number, y: number, q: number) => Math.max(tau * (y - q), (tau - 1) * (y - q));
    expect(pin(0.8, 20, 17)).toBeCloseTo(2.4, 12); expect(pin(0.8, 20, 23)).toBeCloseTo(0.6, 12);
    expect(pin(0.9, 10, 8)).toBeCloseTo(1.8, 12); expect(pin(0.9, 10, 12)).toBeCloseTo(0.2, 12);
  });
});

test.describe('P11.4 widget', () => {
  test('methods, comparison, origin and horizon change the table the way the maths says', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = fl(page);
    await ready(w);
    // defaults: patch against seasonal naive, origin index 24, horizon 24
    await expect(w).toHaveAttribute('data-a', 'patch');
    await expect(w).toHaveAttribute('data-b', 'snaive24');
    await expect(t(w, 'fl-here-a')).toHaveText(f2(maeAt('patch', 24, 24)));
    await expect(t(w, 'fl-here-b')).toHaveText(f2(maeAt('snaive24', 24, 24)));
    await expect(t(w, 'fl-mase-a')).toHaveText(f2(mase(maeAll('patch', 24))));
    for (const id of IDS) {
      await t(w, `fl-a-${id}`).click();
      await expect(t(w, `fl-a-${id}`)).toHaveAttribute('aria-pressed', 'true');
      await expect(t(w, 'fl-all-a')).toHaveText(f2(maeAll(id, 24)));
      await expect(t(w, 'fl-here-a')).toHaveText(f2(maeAt(id, 24, 24)));
    }
    await t(w, 'fl-b').selectOption('none');
    await expect(t(w, 'fl-all-b')).toHaveCount(0);
    await t(w, 'fl-b').selectOption('naive');
    await expect(t(w, 'fl-all-b')).toHaveText(f2(maeAll('naive', 24)));
    const sliders = w.locator('input[type=range]');
    await sliders.nth(1).fill('48');
    await expect(w).toHaveAttribute('data-h', '48');
    await expect(t(w, 'fl-all-b')).toHaveText(f2(maeAll('naive', 48)));
    await sliders.nth(0).fill('5');
    await expect(w).toHaveAttribute('data-origin', '5');
    await expect(t(w, 'fl-when')).toContainText('hour 2939');
    await t(w, 'fl-a-patch').click();
    await t(w, 'fl-b').selectOption('snaive24');
    await expect(t(w, 'fl-here-a')).toHaveText('1.66');
    await expect(t(w, 'fl-here-b')).toHaveText('2.44');
    expect(errors).toEqual([]);
  });

  test('no horizontal overflow at the phone width, no animation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = fl(page);
    await ready(w);
    expect(await wide(page, 'fl-root')).toEqual([]);
    await t(w, 'fl-a-linear').click();
    await t(w, 'fl-b').selectOption('snaive168');
    await w.locator('input[type=range]').nth(0).fill('56');
    expect(await wide(page, 'fl-root')).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('widget updates stay within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = fl(page);
    await ready(w);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await w.locator('input[type=range]').nth(0).evaluate((el) => el.setAttribute('data-testid', 'fl-s0'));
    await w.locator('input[type=range]').nth(1).evaluate((el) => el.setAttribute('data-testid', 'fl-s1'));
    const act = (kind: string, id: string, v?: number) => page.evaluate(async ([k, tid, x]) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      if (k === 'click') el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      else { const inp = el as HTMLInputElement; inp.value = String(x); inp.dispatchEvent(new Event('input', { bubbles: true })); }
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, [kind, id, v] as [string, string, number | undefined]);
    const ds = [
      await act('click', 'fl-a-linear'),
      await act('click', 'fl-a-mlp'),
      await act('range', 'fl-s0', 40),
      await act('range', 'fl-s1', 48),
      await act('range', 'fl-s0', 3),
      await act('click', 'fl-a-patch'),
    ];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P11.4 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P11.4 cell and page', () => {
  const cellCode = () => {
    const src = readFileSync(LESSON, 'utf8');
    const a = src.indexOf('code={`\n') + 'code={`\n'.length;
    return src.slice(a, src.indexOf('`} />', a));
  };

  test('the cell prints the numbers of the text and of the notebook', () => {
    const r = spawnSync('python3', ['-I', '-c', cellCode()], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    const out = r.stdout.trim().split('\n');
    expect(out).toEqual(['scale 2.1748', 'naive 7.411 3.408', 'seasonal naive 2.525 1.161', 'linear 2.362 1.086']);
    expect(REF.methods.naive.mae).toBeCloseTo(7.411, 3);
    expect(REF.methods.linear.mase).toBeCloseTo(1.086, 3);
  });

  test('the cell runs in the browser (needs the network)', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const r = page.locator('.runner').first();
    await ready(r);
    await r.getByRole('button', { name: /Run/ }).click();
    for (const e of ['scale 2.1748', 'naive 7.411 3.408', 'linear 2.362 1.086']) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
  });

  test('no line of the cell is longer than 36 characters', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(1);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
  });

  test('the Code tab block fits (33 characters)', () => {
    const src = readFileSync(LESSON, 'utf8');
    const tab = src.slice(src.indexOf('<Tab name="Code">'));
    const code = tab.split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
  });

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest in most questions, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(4);
    let shortest = 0;
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+'(.*)',\s*$/gm)].map((m) => m[1].length);
      expect(opts.length).toBe(4);
      expect(opts[0]).toBeLessThan(Math.max(...opts));
      if (opts[0] === Math.min(...opts)) shortest++;
    }
    expect(shortest).toBeLessThan(blocks.length);
    expect([...quiz.matchAll(/explain: '(.*)',$/gm)].map((m) => m[1]).join(' ')).not.toMatch(/\b(first|second|third|fourth|last) (option|choice|answer)\b/i);
  });

  test('page: no first person, no sideways scrolling, height within the limit', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const text = await page.locator('main').innerText();
    expect(text).not.toMatch(/\bI (checked|ran|measured|tried)\b|\bmy run\b|\bwe\b/i);
    const over = await page.evaluate(() => Array.from(document.querySelectorAll('main table, main pre')).filter((e) => e.scrollWidth > e.clientWidth + 1 && !e.closest('[data-testid="fl-root"]')).map((e) => e.tagName + ':' + (e.textContent ?? '').slice(0, 30)));
    expect(over).toEqual([]);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log(`P11.4 page height at 360 px: ${h}`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
