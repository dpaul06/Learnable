import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { PHONE_MS } from './phone-budget';
import { summary, snap, rates, cm, POSITIVES, BASE_RATE, PER_GROUP, holds, histogram, type Kind } from '../src/widgets/engineering/fairnessLab';

const URL = '/engineering/fairness/';
const LESSON = 'src/content/lessons/engineering/fairness/index.mdx';
const REF = JSON.parse(readFileSync('tests/data/P12.7-reference.json', 'utf8'));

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
const stripCell = (c: string) => c.split('\n').map((l) => (l.startsWith('  ') ? l.slice(2) : l)).join('\n').replace(/\\\\/g, '\\');
const cells = () => {
  const src = readFileSync(LESSON, 'utf8');
  return [...src.matchAll(/<CodeRunner[^>]*?code=\{`([\s\S]*?)`\}\s*expected=\{`([\s\S]*?)`\}/g)].map((m) => ({ code: stripCell(m[1]), expected: m[2] }));
};
const p1 = (x: number | null) => (x === null ? '–' : (100 * x).toFixed(1));
const KINDS: Kind[] = ['dp', 'eo', 'odds', 'pp'];

test.describe('P12.7 numbers', () => {
  test('the lab logic agrees with the independent Python reference (script)', () => {
    expect(POSITIVES).toEqual(REF.positives);
    expect(PER_GROUP).toBe(1000);
    const same = summary(50, 50);
    expect(same.A).toEqual({ tp: REF.same50.A.cm[0], fp: REF.same50.A.cm[1], fn: REF.same50.A.cm[2], tn: REF.same50.A.cm[3] });
    expect(same.B).toEqual({ tp: REF.same50.B.cm[0], fp: REF.same50.B.cm[1], fn: REF.same50.B.cm[2], tn: REF.same50.B.cm[3] });
    expect(same.errors).toBe(REF.same50.errors);
    for (const k of KINDS) {
      const [ta, tb] = snap(k, 50);
      const ref = REF.snaps[k];
      expect([ta, tb], k).toEqual([ref.ta, ref.tb]);
      const s = summary(ta, tb);
      expect(s.A).toEqual({ tp: ref.A.cm[0], fp: ref.A.cm[1], fn: ref.A.cm[2], tn: ref.A.cm[3] });
      expect(s.B).toEqual({ tp: ref.B.cm[0], fp: ref.B.cm[1], fn: ref.B.cm[2], tn: ref.B.cm[3] });
      expect(s.errors, k).toBe(ref.errors);
      for (const g of ['dp', 'eo', 'fpr', 'odds', 'pp'] as const) expect(s.gaps[g]!, `${k} ${g}`).toBeCloseTo(ref.gaps[g], 10);
    }
    for (const r of [1, 2, 4]) {
      const [ta, tb] = snap('cost', 50, r);
      expect([ta, tb]).toEqual([REF.snaps[`cost${r}`].ta, REF.snaps[`cost${r}`].tb]);
      expect(summary(ta, tb, r).cost).toBe(REF.snaps[`cost${r}`].cost);
      expect(summary(50, 50, r).cost).toBe(REF.same50[`cost${r}`]);
    }
  });

  test('the numbers quoted in the text come from the data', () => {
    const s = summary(50, 50);
    expect([p1(s.ra.sel), p1(s.rb.sel), p1(s.ra.tpr), p1(s.rb.tpr), p1(s.ra.fpr), p1(s.rb.fpr), p1(s.ra.ppv), p1(s.rb.ppv)]).toEqual(['23.5', '55.1', '57.0', '76.4', '9.1', '33.8', '72.8', '69.3']);
    expect([s.A.tp, s.A.fp, s.A.fn, s.A.tn, s.B.tp, s.B.fp, s.B.fn, s.B.tn]).toEqual([171, 64, 129, 636, 382, 169, 118, 331]);
    expect(BASE_RATE).toEqual({ A: 0.3, B: 0.5 });
    expect(p1(s.gaps.pp)).toBe('3.4');
    // identity
    const idn = (p: number, ppv: number, fnr: number) => (p / (1 - p)) * ((1 - ppv) / ppv) * (1 - fnr);
    expect(idn(0.3, s.ra.ppv!, 1 - s.ra.tpr)).toBeCloseTo(s.ra.fpr, 12);
    expect(idn(0.5, s.rb.ppv!, 1 - s.rb.tpr)).toBeCloseTo(s.rb.fpr, 12);
    expect(idn(0.3, s.ra.ppv!, 1 - s.ra.tpr).toFixed(4)).toBe('0.0914');
    expect(((1 - s.rb.tpr)).toFixed(3)).toBe('0.236');
    expect(((1 - s.rb.ppv!) / s.rb.ppv!).toFixed(4)).toBe('0.4424');
    expect(s.ra.ppv!.toFixed(4)).toBe('0.7277');
    expect(s.rb.ppv!.toFixed(4)).toBe('0.6933');
    expect((0.5 / 0.5 / (0.3 / 0.7)).toFixed(2)).toBe('2.33');
    expect((0.4 / 0.6 / (0.2 / 0.8)).toFixed(2)).toBe('2.67');
    // snaps quoted in the text
    const dp = summary(...snap('dp', 50));
    expect([dp.tb, p1(dp.ra.sel), p1(dp.rb.sel), p1(dp.rb.tpr), p1(dp.ra.tpr), p1(dp.gaps.eo)]).toEqual([77, '23.5', '23.3', '39.4', '57.0', '17.6']);
    const eo = summary(...snap('eo', 50));
    expect(eo.tb).toBe(65);
    expect(eo.gaps.eo).toBeCloseTo(0, 12);
    const od = summary(...snap('odds', 50));
    expect([od.tb, p1(od.gaps.eo), p1(od.gaps.fpr)]).toEqual([68, '5.0', '5.5']);
    const pp = summary(...snap('pp', 50));
    expect([pp.tb, p1(pp.ra.ppv), p1(pp.rb.ppv), p1(pp.ra.fpr), p1(pp.rb.fpr), p1(pp.ra.tpr), p1(pp.rb.tpr)]).toEqual([55, '72.8', '72.2', '9.1', '27.0', '57.0', '70.2']);
    expect(holds(pp.gaps.pp)).toBe(true);
    expect(holds(od.gaps.odds)).toBe(false);
    // population values for the Beta set-up (script), quoted in the text and the Math tab
    const pop = REF.population50;
    expect([pop.A.ppv, pop.B.ppv, pop.A.tpr, pop.B.tpr].map((x: number) => x.toFixed(3))).toEqual(['0.682', '0.730', '0.532', '0.738']);
    expect((100 * (pop.B.ppv - pop.A.ppv)).toFixed(1)).toBe('4.8');
    expect([(0.1 / 0.9) * 0.8, (0.3 / 0.7) * 0.8].map((x) => x.toFixed(4))).toEqual(['0.0889', '0.3429']);
    expect((0.3 / 0.7 / (0.1 / 0.9)).toFixed(2)).toBe('3.86');
    // costs
    expect([snap('cost', 50, 1), summary(...snap('cost', 50, 1)).cost, s.cost]).toEqual([[53, 43], 474, 480]);
    expect([pp.errors, eo.errors, od.errors, dp.errors]).toEqual([477, 493, 506, 532]);
    // Kleinberg illustration: average scores by class (from the counts)
    const avg = (g: 'A' | 'B', y: 'pos' | 'neg') => {
      const raw = JSON.parse(readFileSync('src/widgets/engineering/fairnessData.json', 'utf8')).groups[g][y] as number[];
      return raw.reduce((a, c, i) => a + c * i, 0) / raw.reduce((a, c) => a + c, 0) / 100;
    };
    expect([avg('A', 'pos'), avg('B', 'pos'), avg('A', 'neg'), avg('B', 'neg')].map((x) => x.toFixed(3))).toEqual(['0.527', '0.659', '0.212', '0.376']);
    // reweighing, standard errors
    const w = (n: number, ny: number, ng: number, ngy: number) => (ny * ng) / (n * ngy);
    expect([w(2000, 800, 1000, 300), w(2000, 1200, 1000, 700), w(2000, 800, 1000, 500), w(2000, 1200, 1000, 500)].map((x) => x.toFixed(3))).toEqual(['1.333', '0.857', '0.800', '1.200']);
    [w(100, 40, 40, 10), w(100, 60, 40, 30), w(100, 40, 60, 30), w(100, 60, 60, 30)].forEach((x, i) => expect(x).toBeCloseTo([1.6, 0.8, 0.8, 1.2][i], 10));
    const se = (p: number, n: number) => Math.sqrt((p * (1 - p)) / n);
    const seA = se(171 / 300, 300), seB = se(382 / 500, 500);
    expect([seA.toFixed(3), seB.toFixed(3), Math.hypot(seA, seB).toFixed(3), (2 * Math.hypot(seA, seB)).toFixed(3), se(171 / 300, 40).toFixed(3)]).toEqual(['0.029', '0.019', '0.034', '0.069', '0.078']);
    expect(Math.ceil((0.6 * 0.4) / 0.03 ** 2)).toBe(267);
    expect((Math.SQRT2 * 0.03).toFixed(3)).toBe('0.042');
    // histograms use every person once
    for (const g of ['A', 'B'] as const) {
      const h = histogram(g);
      expect(h.neg.reduce((a, c) => a + c, 0) + h.pos.reduce((a, c) => a + c, 0)).toBe(1000);
    }
    // nobody selected gives no NaN
    expect(rates(cm('A', 100)).ppv === null || Number.isFinite(rates(cm('A', 100)).ppv!)).toBe(true);
  });

  test('COMPAS counts and the identity (ProPublica methodology article)', () => {
    const g = (tn: number, fp: number, fn: number, tp: number) => {
      const n = tn + fp + fn + tp, p = (tp + fn) / n, ppv = tp / (tp + fp), fnr = fn / (tp + fn), fpr = fp / (fp + tn);
      return { n, p, ppv, fnr, fpr, id: (p / (1 - p)) * ((1 - ppv) / ppv) * (1 - fnr) };
    };
    const b = g(990, 805, 532, 1369), w = g(1139, 349, 461, 505);
    expect([b.n, w.n]).toEqual([3696, 2454]);
    expect([b.p, b.ppv, b.fnr, b.fpr, b.id].map((x) => x.toFixed(4))).toEqual(['0.5143', '0.6297', '0.2799', '0.4485', '0.4485']);
    expect([w.p, w.ppv, w.fnr, w.fpr, w.id].map((x) => x.toFixed(4))).toEqual(['0.3936', '0.5913', '0.4772', '0.2345', '0.2345']);
    expect(b.id).toBeCloseTo(b.fpr, 12);
    expect(w.id).toBeCloseTo(w.fpr, 12);
  });

  test('the numbers are in the lesson text', () => {
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['$23.5\\%$ of group A is selected and $55.1\\%$ of group B', '$57.0\\%$ of A’s positives and $76.4\\%$', '$72.8\\%$ of A and $69.3\\%$ of B', 'moves B to $0.77$', '$2.33$ times A’s', '$0.527$ (A) and $0.659$ (B)', '$0.212$ and $0.376$', '$474$ errors', '$480$', '$477$', '$493$', '$506$', '$532$', '$1.333$', '$44.9\\%$', '$23.5\\%$ for White', '$18{,}610$', '| Black | 990 | 805 | 532 | 1,369 |', '| White | 1,139 | 349 | 461 | 505 |', '$26.3$ points', '$18.3$', '$1.7$', '=0.029$', '$0.034$', '$0.078$', '$p=0.5143$', '$0.4485$', '$0.2345$', 'Equation 2.6', 'Theorem 1.1', '0.15.0 on PyPI, October 12, 2026', '0.6.1 on PyPI, April 2024', '$68.2\\%$ for A and $73.0\\%$ for B', '$3.4$ points (A higher)', 'Seed 370 was picked by a search']) expect(src, s).toContain(s);
  });

  test('the Fairlearn documentation example gives the numbers in the Code tab (NumPy)', () => {
    const py = `
import numpy as np
yt=np.array([0,1,1,1,1,0,1,0,1,0,0,0,1,1,1,1,1,1]);yp=np.array([0,0,1,0,1,1,1,0,0,1,1,1,1,0,0,1,1,0])
sf=np.array(['b','b','a','b','b','c','c','c','a','a','c','a','b','c','c','b','c','c'])
r={}
for g in 'abc':
    m=sf==g; tp=((yp==1)&(yt==1)&m).sum(); fn=((yp==0)&(yt==1)&m).sum(); fp=((yp==1)&(yt==0)&m).sum(); tn=((yp==0)&(yt==0)&m).sum()
    r[g]=(float(tp/(tp+fn)),float(fp/(fp+tn)),float(yp[m].mean()))
print([round(r[g][0],3) for g in 'abc'],[round(r[g][1],3) for g in 'abc'],[round(r[g][2],3) for g in 'abc'])
print([round(max(r[g][i] for g in 'abc')-min(r[g][i] for g in 'abc'),3) for i in range(3)])
`;
    const out = execFileSync('python3', ['-I', '-c', py], { encoding: 'utf8' }).trim().split('\n');
    expect(out[0]).toBe('[0.5, 0.6, 0.4] [1.0, 0.0, 0.667] [0.75, 0.5, 0.5]');
    expect(out[1]).toBe('[0.2, 1.0, 0.25]');
  });
});

test.describe('P12.7 lab', () => {
  test('initial state, the lock, the snaps and the costs show the data file values', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = fl(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-ta', '50');
    await expect(w).toHaveAttribute('data-tb', '50');
    await expect(t(w, 'fl-A-sel')).toHaveText('23.5%');
    await expect(t(w, 'fl-B-sel')).toHaveText('55.1%');
    await expect(t(w, 'fl-A-tpr')).toHaveText('57.0%');
    await expect(t(w, 'fl-B-fpr')).toHaveText('33.8%');
    await expect(t(w, 'fl-B-ppv')).toHaveText('69.3%');
    await expect(t(w, 'fl-A-tpfp')).toHaveText('171 / 64');
    await expect(t(w, 'fl-B-fntn')).toHaveText('118 / 331');
    await expect(t(w, 'fl-A-pos')).toHaveText('300');
    await expect(t(w, 'fl-B-pos')).toHaveText('500');
    await expect(t(w, 'fl-gap-pp')).toContainText('3.4');
    await expect(t(w, 'fl-verdict')).toContainText('Not holding: demographic parity, equal opportunity, equalized odds, predictive parity.');
    await expect(t(w, 'fl-costv')).toHaveText('480');
    await expect(t(w, 'fl-lowest')).toHaveText('474');
    await expect(t(w, 'fl-extra')).toHaveText('+6');
    // the lock moves both thresholds
    const sa = page.getByRole('slider', { name: /Group A threshold/ });
    const sb = page.getByRole('slider', { name: /Group B threshold/ });
    await sa.fill('60');
    await expect(w).toHaveAttribute('data-tb', '60');
    await expect(sb).toHaveValue('60');
    await sb.fill('50');
    await expect(w).toHaveAttribute('data-ta', '50');
    // unlock, move only B
    await t(w, 'fl-lock').click();
    await expect(t(w, 'fl-lock')).toHaveAttribute('aria-pressed', 'false');
    await sb.fill('77');
    await expect(w).toHaveAttribute('data-ta', '50');
    await expect(w).toHaveAttribute('data-tb', '77');
    await expect(t(w, 'fl-verdict')).toContainText('Holding now: demographic parity.');
    // the snaps
    for (const [id, tb] of [['dp', 77], ['eo', 65], ['odds', 68], ['pp', 55]] as const) {
      await t(w, 'fl-snap-same').click();
      await expect(w).toHaveAttribute('data-tb', '50');
      await expect(w).toHaveAttribute('data-locked', 'true');
      await t(w, `fl-snap-${id}`).click();
      await expect(w).toHaveAttribute('data-ta', '50');
      await expect(w).toHaveAttribute('data-tb', String(tb));
      await expect(w).toHaveAttribute('data-locked', 'false');
    }
    await expect(t(w, 'fl-verdict')).toContainText('Holding now: predictive parity.');
    await expect(t(w, 'fl-A-ppv')).toHaveText('72.8%');
    await expect(t(w, 'fl-B-ppv')).toHaveText('72.2%');
    await expect(t(w, 'fl-B-fpr')).toHaveText('27.0%');
    await t(w, 'fl-snap-eo').click();
    await expect(t(w, 'fl-A-tpr')).toHaveText('57.0%');
    await expect(t(w, 'fl-B-tpr')).toHaveText('57.0%');
    await expect(t(w, 'fl-verdict')).toContainText('Holding now: equal opportunity.');
    await expect(t(w, 'fl-note')).toContainText('Group B moved to 0.65');
    await t(w, 'fl-snap-odds').click();
    await expect(t(w, 'fl-note')).toContainText('cannot meet both rates exactly');
    await expect(t(w, 'fl-gap-odds')).toHaveAttribute('data-holds', 'false');
    // the note about two thresholds appears only when the odds gap is not met
    await t(w, 'fl-lock').click();
    await page.getByRole('slider', { name: /Group A threshold/ }).fill('0');
    await t(w, 'fl-snap-odds').click();
    await expect(t(w, 'fl-gap-odds')).toHaveAttribute('data-holds', 'true');
    await expect(t(w, 'fl-note')).not.toContainText('cannot meet');
    await t(w, 'fl-snap-same').click();
    await t(w, 'fl-snap-odds').click();
    // cost buttons and the lowest-cost snap
    await t(w, 'fl-r-2').click();
    await expect(t(w, 'fl-r-2')).toHaveAttribute('aria-pressed', 'true');
    await t(w, 'fl-snap-cost').click();
    await expect(w).toHaveAttribute('data-ta', '47');
    await expect(w).toHaveAttribute('data-tb', '36');
    await expect(t(w, 'fl-costv')).toHaveText('663');
    await expect(t(w, 'fl-extra')).toHaveText('+0');
    await t(w, 'fl-r-4').click();
    await expect(t(w, 'fl-lowest')).toHaveText('824');
    expect(errors).toEqual([]);
  });

  test('extreme thresholds show no NaN or infinity', async ({ page }) => {
    await page.goto(URL);
    const w = fl(page);
    await ready(w);
    await t(w, 'fl-lock').click();
    await page.getByRole('slider', { name: /Group A threshold/ }).fill('100');
    await page.getByRole('slider', { name: /Group B threshold/ }).fill('100');
    await page.getByRole('slider', { name: /Group B threshold/ }).fill('0');
    const txt = await w.innerText();
    expect(txt).not.toMatch(/NaN|Infinity|undefined/);
    expect(txt).toContain('1,000 of 1,000 selected');
    expect(txt).not.toMatch(/\b1000 of/);
  });

  test('keyboard: sliders move with the arrow keys, and focus stays on the button after a snap', async ({ page }) => {
    await page.goto(URL);
    const w = fl(page);
    await ready(w);
    const sa = page.getByRole('slider', { name: /Group A threshold/ });
    await sa.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-ta', '52');
    await expect(w).toHaveAttribute('data-tb', '52');
    await t(w, 'fl-snap-dp').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'fl-snap-dp')).toBeFocused();
    await t(w, 'fl-lock').focus();
    await page.keyboard.press('Space');
    await expect(t(w, 'fl-lock')).toBeFocused();
    await expect(w).toHaveAttribute('data-locked', 'true');
    await expect(w).toHaveAttribute('data-tb', '52');
  });

  test('no horizontal overflow at the phone width in every state, targets of 44 px, no animation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = fl(page);
    await ready(w);
    expect(await wide(page, 'fl-root')).toEqual([]);
    for (const id of ['dp', 'eo', 'odds', 'pp', 'cost', 'same']) {
      await t(w, `fl-snap-${id}`).click();
      expect(await wide(page, 'fl-root'), id).toEqual([]);
    }
    await t(w, 'fl-r-4').click();
    expect(await wide(page, 'fl-root')).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    for (const id of ['fl-lock', 'fl-snap-same', 'fl-snap-dp', 'fl-snap-eo', 'fl-snap-odds', 'fl-snap-pp', 'fl-snap-cost', 'fl-r-1', 'fl-r-2', 'fl-r-4']) {
      const b = await page.locator(`[data-testid="${id}"]`).boundingBox();
      expect(b!.height, id).toBeGreaterThanOrEqual(43.5);
      expect(b!.width, id).toBeGreaterThanOrEqual(43.5);
    }
    for (const s of ['Group A threshold', 'Group B threshold']) {
      const b = await page.getByRole('slider', { name: new RegExp(s) }).boundingBox();
      expect(b!.height).toBeGreaterThanOrEqual(43.5);
    }
  });

  test('widget updates stay within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    await ready(fl(page));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const act = (id: string) => page.evaluate(async (tid) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const slide = () => page.evaluate(async () => {
      const el = document.querySelector('[data-testid="fl-root"] input[type="range"]') as HTMLInputElement;
      const t0 = performance.now();
      el.value = '63';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    const ds = [await slide(), await act('fl-snap-dp'), await act('fl-snap-eo'), await act('fl-snap-odds'), await act('fl-snap-pp'), await act('fl-snap-cost'), await act('fl-r-2'), await act('fl-r-4'), await act('fl-lock'), await act('fl-snap-same')];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P12.7 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });

  test('Lite Mode: no animation or transition inside the widget', async ({ page }) => {
    await page.addInitScript(() => document.documentElement.setAttribute('data-lite', 'true'));
    await page.goto(URL);
    const w = fl(page);
    await ready(w);
    await t(w, 'fl-snap-dp').click();
    const tr = await page.evaluate(() => Array.from(document.querySelectorAll('[data-testid="fl-root"] *')).filter((e) => { const s = getComputedStyle(e); return parseFloat(s.transitionDuration) > 0 || parseFloat(s.animationDuration) > 0; }).length);
    expect(tr).toBe(0);
  });
});

test.describe('P12.7 cells and page', () => {
  test('both cells print what the lesson says (run with python3, after the two-space strip)', () => {
    const cs = cells();
    expect(cs.length).toBe(2);
    for (const c of cs) {
      const out = execFileSync('python3', ['-I', '-c', c.code], { encoding: 'utf8', cwd: '/tmp' }).trimEnd();
      expect(out).toBe(c.expected.trimEnd());
      const again = execFileSync('python3', ['-I', '-c', c.code], { encoding: 'utf8', cwd: '/tmp' }).trimEnd();
      expect(again).toBe(out);
    }
    // the first cell reproduces the lab at 0.50
    expect(cells()[0].expected).toContain('sel 0.235 0.551 gap 0.316');
  });

  test('both cells run in the browser (Pyodide) and print the same text as python3', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Python and NumPy from a CDN; set NETWORK_TESTS=1 to run.');
    test.setTimeout(180_000);
    await page.goto(URL);
    const cs = cells();
    for (let i = 0; i < 2; i++) {
      const r = page.locator('.runner').nth(i);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      await expect(r.locator('.runner-out')).toHaveText(cs[i].expected.trimEnd(), { timeout: 120_000 });
    }
  });

  test('the Code tab block stays within 33 characters per line', () => {
    const src = readFileSync(LESSON, 'utf8');
    const tab = src.slice(src.indexOf('<Tab name="Code">'));
    const code = tab.split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
  });

  test('cell lines are at most 36 characters in the page and printed lines under 40', async ({ page }) => {
    const src = readFileSync(LESSON, 'utf8');
    for (const blk of src.split('expected={`').slice(1)) for (const l of blk.split('`}')[0].split('\n')) expect(l.length, l).toBeLessThan(40);
    const outside = src.replace(/<Depth>[\s\S]*?<\/Depth>/, '').replace(/<CodeRunner[\s\S]*?\/>/g, '');
    for (const blk of outside.split('```').filter((_, i) => i % 2 === 1)) for (const l of blk.split('\n')) expect(l.length, l).toBeLessThanOrEqual(38);
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(2);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
  });

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest in every question, and no explanation uses a position word', () => {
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

  test('sources are named, and no prices or endorsements appear', () => {
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['Suresh and Guttag', 'Hardt, Price and Srebro', 'Kleinberg, Mullainathan and Raghavan', 'Chouldechova', 'Dwork et al.', 'Angwin et al., May 23, 2016', 'Kamiran and Calders', 'Agarwal et al.', 'Corbett-Davies et al.', 'Mitchell et al.', 'MIT licence', 'Apache 2.0', 'This lesson is not legal advice', 'could not be retrieved', '2026-12-17']) expect(src, s).toContain(s);
    expect(src).not.toMatch(/pricing|free tier|\bprices?\b|best toolkit|we recommend/);
  });

  test('page: no first person, no sideways scrolling of tables and code at 360 px, height within the limit', async ({ page }) => {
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
    console.log(`P12.7 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
