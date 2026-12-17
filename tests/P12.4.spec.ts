import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { PHONE_MS } from './phone-budget';
import { size, evaluate, p99Total, type Req } from '../src/widgets/engineering/deployment';

const URL = '/engineering/deploying-models/';
const LESSON = 'src/content/lessons/engineering/deploying-models/index.mdx';
const SRC = readFileSync(LESSON, 'utf8');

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
const dc = (page: Page) => page.locator('[data-testid="dc-root"]');
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, a: string) => Number(await w.getAttribute(a));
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
const setRange = (w: Locator, v: number) => w.locator('input[type=range]').first().evaluate((el, x) => {
  (el as HTMLInputElement).value = String(x);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, v);

const base: Req = { when: 'live', budgetMs: 1000, rps: 50, traffic: 'steady', sizeMb: 200, stay: false, modelMs: 20, busy: 0.7 };
const lv = (r: Req) => Object.fromEntries(evaluate(r).map((v) => [v.id, v.level]));

test.describe('P12.4 maths', () => {
  test('the queue table of the text', () => {
    const mean = (rho: number) => 20 / (1 - rho);
    const p99 = (rho: number) => (20 * Math.log(100)) / (1 - rho);
    const rows: [number, string, string][] = [[0.5, '40', '184'], [0.7, '67', '307'], [0.9, '200', '921'], [0.95, '400', '1,842'], [0.99, '2,000', '9,210']];
    for (const [rho, m, p] of rows) {
      expect(Math.round(mean(rho)).toLocaleString('en-US')).toBe(m);
      expect(Math.round(p99(rho)).toLocaleString('en-US')).toBe(p);
      expect(SRC).toContain(`| ${Math.round(100 * rho)}% | ${m} | ${p} |`);
    }
    expect(Math.log(100)).toBeCloseTo(4.605, 3);
  });
  test('percentiles, fan-out, batching, replicas and sizes of the text', () => {
    const times = [...Array(97).fill(20), ...Array(3).fill(1000)];
    expect(times.reduce((a, b) => a + b, 0) / 100).toBeCloseTo(49.4, 9);
    expect(1 - 0.99 ** 100).toBeCloseTo(0.634, 3);
    expect(1 - 0.9999 ** 2000).toBeCloseTo(0.181, 3);
    expect(1 - 0.995 ** 50).toBeCloseTo(0.2217, 4);
    const rate = (b: number) => (1000 * b) / (10 + 2 * b);
    expect([1, 8, 32, 64].map((b) => Math.round(rate(b) * 10) / 10)).toEqual([83.3, 307.7, 432.4, 463.8]);
    expect(rate(32) / rate(1)).toBeCloseTo(5.19, 2);
    expect(74 / 12).toBeCloseTo(6.17, 2);
    expect(1e6 * 0.02).toBe(20000);
    expect(20000 / 3600).toBeCloseTo(5.56, 2);
    for (const [u, n] of [[0.5, 80], [0.7, 58], [0.9, 45]] as const) expect(size({ ...base, rps: 2000, busy: u }).replicas).toBe(n);
    expect(size({ ...base, rps: 50, busy: 0.9 }).replicas).toBe(2);
    expect(58 * 4).toBe(232);
    expect(25e6 * 4 / 1e6).toBe(100);
    expect(150e6 * 4 / 1e6).toBe(600);
    // exercises
    const e1 = size({ ...base, rps: 400, modelMs: 25, busy: 0.6 });
    expect(e1.replicas).toBe(17);
    expect(e1.rho).toBeCloseTo(0.5882, 4);
    expect(e1.p99Ms).toBeCloseTo(279.6, 1);
    expect(1000 / 16).toBe(62.5);
    expect((1000 * 50) / 65).toBeCloseTo(769.2, 1);
    expect(769.23 / 62.5).toBeCloseTo(12.3, 1);
    expect(65 / 16).toBeCloseTo(4.06, 2);
    expect(0.05 * 200 * 3600).toBe(36000);
  });
  test('the default panel and the 90% case', () => {
    const s = size(base);
    expect(s.load).toBe(1);
    expect(s.replicas).toBe(2);
    expect(s.rho).toBe(0.5);
    expect(s.meanMs).toBe(40);
    expect(s.p99Ms).toBeCloseTo(184.2, 1);
    expect(s.totalP99).toBeCloseTo(229.2, 1);
    expect(s.overBudget).toBe(false);
    const n = size({ ...base, rps: 2000, busy: 0.9 });
    expect(n.rho).toBeCloseTo(0.8889, 4);
    expect(n.p99Ms).toBeCloseTo(828.9, 1);
    expect(p99Total(20, 0.5)).toBeCloseTo(229.2, 1);
    expect(size({ ...base, rps: 1 }).replicas).toBe(1);
    expect(size({ ...base, rps: 1, busy: 0.5, modelMs: 5 }).rho).toBeCloseTo(0.005, 9);
  });
  test('rules of thumb the text relies on', () => {
    expect(lv(base)).toEqual({ batch: 'hard', api: 'fit', serverless: 'maybe', device: 'maybe', browser: 'maybe' });
    expect(lv({ ...base, when: 'bulk' })).toEqual({ batch: 'fit', api: 'maybe', serverless: 'maybe', device: 'maybe', browser: 'maybe' });
    expect(lv({ ...base, stay: true, sizeMb: 5 })).toEqual({ batch: 'hard', api: 'hard', serverless: 'hard', device: 'fit', browser: 'fit' });
    expect(lv({ ...base, stay: true, sizeMb: 4000 })).toMatchObject({ device: 'hard', browser: 'hard' });
    expect(lv({ ...base, budgetMs: 100 }).api).toBe('maybe');
    expect(evaluate({ ...base, budgetMs: 100 }).find((v) => v.id === 'api')!.reasons.join(' ')).toContain('only a faster model');
    expect(evaluate({ ...base, budgetMs: 100, modelMs: 5, busy: 0.5, rps: 2000 }).find((v) => v.id === 'api')!.reasons.join(' ')).not.toContain('only a faster model');
    expect(lv({ ...base, budgetMs: 100, modelMs: 5, busy: 0.5 }).api).toBe('fit');
    expect(lv({ ...base, traffic: 'spiky' }).api).toBe('maybe');
    expect(lv({ ...base, traffic: 'spiky', rps: 1, sizeMb: 5 }).serverless).toBe('fit');
    expect(lv({ ...base, budgetMs: 100, traffic: 'spiky', rps: 1, sizeMb: 5 }).serverless).toBe('maybe');
    expect(lv({ ...base, sizeMb: 4000 }).serverless).toBe('maybe');
    expect(lv({ ...base, sizeMb: 5 }).device).toBe('fit');
  });
  test('the cells print what the text says', () => {
    const cells = [...SRC.matchAll(/<CodeRunner[^>]*?code=\{`(.*?)`\}/gs)].map((m) => m[1].split('\n').map((l) => (l.startsWith('  ') ? l.slice(2) : l)).join('\n'));
    expect(cells.length).toBe(3);
    const run = (c: string) => { const r = spawnSync('python3', ['-I', '-c', c], { encoding: 'utf8' }); expect(r.status, r.stderr).toBe(0); return r.stdout.trim().split('\n'); };
    expect(run(cells[0])).toEqual(['200 0.734', '400 bad input', '422 visits below 0', '422 age out of range', '400 bad input', '400 bad input']);
    expect(run(cells[1])).toEqual(['busy 0.5 mean 39.8', ' sim p50/95/99 [ 28. 119. 181.]', ' formula [ 28. 120. 184.]', 'busy 0.9 mean 191.7', ' sim p50/95/99 [136. 565. 836.]', ' formula [139. 599. 921.]']);
    expect(run(cells[2])).toEqual(['loading a pickle...', 'ran on load', '...done']);
    for (const c of cells) for (const l of c.split('\n')) expect(l.length, l).toBeLessThanOrEqual(36);
  });
});

test.describe('P12.4 chooser', () => {
  test('default view follows the worked example', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = dc(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-replicas', '2');
    await expect(t(w, 'dc-replicas')).toContainText('2, each 50% busy');
    await expect(t(w, 'dc-mean')).toContainText('40 ms');
    await expect(t(w, 'dc-p99m')).toContainText('184 ms');
    await expect(t(w, 'dc-p99')).toContainText('229 ms');
    await expect(t(w, 'dc-verdict')).toContainText('771 ms to spare');
    for (const [id, l] of Object.entries({ batch: 'hard', api: 'fit', serverless: 'maybe', device: 'maybe', browser: 'maybe' })) await expect(t(w, `dc-opt-${id}`)).toHaveAttribute('data-level', l);
    expect(errors).toEqual([]);
  });
  test('buttons change the requirements, the options and the arithmetic', async ({ page }) => {
    await page.goto(URL);
    const w = dc(page);
    await ready(w);
    await t(w, 'dc-rps-2000').click();
    await expect(w).toHaveAttribute('data-replicas', '58');
    await t(w, 'dc-busy-0.9').click();
    await expect(w).toHaveAttribute('data-replicas', '45');
    await expect(t(w, 'dc-p99m')).toContainText('829 ms');
    await t(w, 'dc-busy-0.5').click();
    await expect(w).toHaveAttribute('data-replicas', '80');
    await t(w, 'dc-rps-50').click();
    await t(w, 'dc-busy-0.7').click();
    await t(w, 'dc-budget-100').click();
    await expect(t(w, 'dc-opt-api')).toHaveAttribute('data-level', 'maybe');
    await expect(t(w, 'dc-verdict')).toContainText('over by');
    await t(w, 'dc-opt-api').click();
    await expect(t(w, 'dc-why')).toContainText('over the 100 ms budget');
    await t(w, 'dc-budget-1000').click();
    await t(w, 'dc-stay-true').click();
    await t(w, 'dc-size-5').click();
    await expect(t(w, 'dc-opt-device')).toHaveAttribute('data-level', 'fit');
    await expect(t(w, 'dc-opt-browser')).toHaveAttribute('data-level', 'fit');
    await expect(t(w, 'dc-opt-api')).toHaveAttribute('data-level', 'hard');
    await t(w, 'dc-stay-false').click();
    await t(w, 'dc-when-bulk').click();
    await expect(t(w, 'dc-opt-batch')).toHaveAttribute('data-level', 'fit');
    await expect(t(w, 'dc-batch')).toContainText('5.6 hours');
    await t(w, 'dc-when-live').click();
    await t(w, 'dc-size-4000').click();
    await expect(t(w, 'dc-opt-device')).toHaveAttribute('data-level', 'hard');
  });
  test('slider by keyboard, buttons keep focus and are at least 44 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = dc(page);
    await ready(w);
    const sl = w.locator('input[type=range]');
    await sl.focus();
    await page.keyboard.press('ArrowRight');
    await expect(t(w, 'dc-p99m')).toContainText('= 25 ×');
    await page.keyboard.press('End');
    await expect(t(w, 'dc-p99m')).toContainText('= 200 ×');
    await page.keyboard.press('Home');
    await expect(t(w, 'dc-p99m')).toContainText('= 5 ×');
    await t(w, 'dc-rps-2000').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'dc-rps-2000')).toBeFocused();
    await expect(t(w, 'dc-rps-2000')).toHaveAttribute('aria-pressed', 'true');
    await t(w, 'dc-opt-serverless').focus();
    await page.keyboard.press('Space');
    await expect(t(w, 'dc-opt-serverless')).toBeFocused();
    await expect(t(w, 'dc-opt-serverless')).toHaveAttribute('aria-pressed', 'true');
    for (const id of ['dc-when-live', 'dc-budget-100', 'dc-rps-2000', 'dc-traffic-spiky', 'dc-size-4000', 'dc-stay-true', 'dc-busy-0.9', 'dc-opt-batch', 'dc-opt-browser']) {
      const b = await t(w, id).boundingBox();
      expect(b!.height, id).toBeGreaterThanOrEqual(43.5);
    }
  });
  test('no horizontal overflow at the phone width, no animation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = dc(page);
    await ready(w);
    expect(await wide(page, 'dc-root')).toEqual([]);
    for (const id of ['dc-rps-2000', 'dc-traffic-spiky', 'dc-size-4000', 'dc-stay-true', 'dc-budget-100', 'dc-opt-device', 'dc-when-bulk']) {
      await t(w, id).click();
      expect(await wide(page, 'dc-root'), id).toEqual([]);
    }
    await t(w, 'dc-when-live').click();
    await setRange(w, 200);
    expect(await wide(page, 'dc-root')).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
  test('widget updates stay within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = dc(page);
    await ready(w);
    await w.locator('input[type=range]').evaluate((el) => el.setAttribute('data-testid', 'dc-s'));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const act = (kind: string, id: string, v?: number) => page.evaluate(async ([k, tid, x]) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      if (k === 'click') el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      else { const inp = el as HTMLInputElement; inp.value = String(x); inp.dispatchEvent(new Event('input', { bubbles: true })); }
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, [kind, id, v] as [string, string, number | undefined]);
    const ds = [
      await act('click', 'dc-rps-2000'),
      await act('click', 'dc-busy-0.9'),
      await act('range', 'dc-s', 200),
      await act('range', 'dc-s', 5),
      await act('click', 'dc-budget-100'),
      await act('click', 'dc-stay-true'),
      await act('click', 'dc-opt-device'),
      await act('click', 'dc-when-bulk'),
    ];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P12.4 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P12.4 page', () => {
  test('the page has the sections and the quoted sources', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    await expect(page.locator('h1')).toContainText('Deploying Models');
    for (const h of ['What deploying means', 'A model behind an HTTP API', 'Queues: why a busy server gets slow', 'Rolling out safely', 'Reproducible builds and security', 'Common mistakes', 'Quiz', 'Exercises']) {
      await expect(page.getByRole('heading', { name: h })).toHaveCount(1);
    }
    expect(SRC).toContain('Only unpickle data you trust');
    expect(SRC).toContain('3.15.3');
    expect(errors).toEqual([]);
  });
});
