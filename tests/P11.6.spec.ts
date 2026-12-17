import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';
import { EPISODES, WAY, NQ, BOX, prototypes, distances, classify, classProbs, accuracy, regions, linearScores, sqDist } from '../src/widgets/electives/protoEpisode';
import { TASK_A, TASK_H, adapt, lossBefore, lossAfter, metaLossBefore, metaLossAfter, thetaPretrained, thetaMaml, metaGradient } from '../src/widgets/electives/mamlToy';

const URL = '/electives/meta-learning-and-few-shot-learning/';
const LESSON = 'src/content/lessons/electives/meta-learning-and-few-shot-learning/index.mdx';
const REF = JSON.parse(readFileSync('tests/data/P11.6-reference.json', 'utf8'));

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
const pe = (page: Page) => page.locator('[data-testid="pe-root"]');
const mt = (page: Page) => page.locator('[data-testid="mt-root"]');
const num = async (w: Locator, attr: string) => Number(await w.getAttribute(attr));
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
const inPoly = (p: number[], poly: number[][]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const deep = (s: number[][][]) => s.map((c) => c.map((p) => [...p]));

test.describe('P11.6 maths', () => {
  test('the TypeScript prototypes, distances and accuracy equal the NumPy reference for all eight episodes', () => {
    expect(EPISODES.length).toBe(8);
    EPISODES.forEach((ep, e) => {
      for (const K of [1, 5]) {
        const R = REF.episodes[e][String(K)];
        const P = prototypes(ep.support, K);
        P.forEach((p, c) => { expect(p[0]).toBeCloseTo(R.protos[c][0], 10); expect(p[1]).toBeCloseTo(R.protos[c][1], 10); });
        const acc = accuracy(ep.support, ep.query, K);
        expect(acc.correct, `episode ${e + 1} K=${K}`).toBe(R.correct);
        expect(acc.total).toBe(WAY * NQ);
        ep.query.forEach((cls, c) => cls.forEach((q, i) => {
          const d = distances(q, P);
          d.forEach((v, k) => expect(v).toBeCloseTo(R.d2[c][i][k], 9));
          expect(classify(q, P)).toBe(R.pred[c][i]);
        }));
      }
    });
    expect(EPISODES.map((_, e) => [REF.episodes[e]['1'].correct, REF.episodes[e]['5'].correct])).toEqual([[9, 13], [11, 15], [11, 10], [7, 13], [10, 13], [13, 15], [14, 13], [8, 10]]);
  });

  test('decision regions are the nearest-prototype regions, and class probabilities add to 1', () => {
    for (const ep of EPISODES) for (const K of [1, 5]) {
      const P = prototypes(ep.support, K);
      const R = regions(P);
      let seed = 7;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
      for (let n = 0; n < 200; n++) {
        const pt = [(rnd() * 2 - 1) * (BOX - 0.01), (rnd() * 2 - 1) * (BOX - 0.01)];
        const win = classify(pt, P);
        const d = distances(pt, P);
        const sorted = [...d].sort((a, b) => a - b);
        if (sorted[1] - sorted[0] < 1e-6) continue; // on an edge
        R.forEach((poly, c) => { if (poly.length) expect(inPoly(pt, poly), `K=${K} class ${c}`).toBe(c === win); });
      }
      const pr = classProbs(ep.query[0][0], P);
      expect(pr.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    }
    // identical prototypes: the lower index keeps the shared region
    const R = regions([[1, 1], [1, 1], [-2, -2]]);
    expect(R[1].length).toBe(0);
    expect(R[0].length).toBeGreaterThan(2);
  });

  test('the worked example and the linear form of the prototype classifier', () => {
    const S = [[[0, 1], [2, 1]], [[4, 0], [4, 2]]];
    const P = prototypes(S, 2);
    expect(P).toEqual([[1, 1], [4, 1]]);
    for (const [name, q] of [['q1', [2, 2]], ['q2', [2.8, 1.5]]] as [string, number[]][]) {
      const R = REF.worked[name];
      const d = distances(q, P);
      d.forEach((v, k) => expect(v).toBeCloseTo(R.d2[k], 10));
      const pr = classProbs(q, P);
      pr.forEach((v, k) => expect(v).toBeCloseTo(R.p[k], 10));
      expect(-Math.log(pr[0])).toBeCloseTo(R.loss, 10);
    }
    expect(distances([2, 2], P)).toEqual([2, 5]);
    expect(classProbs([2, 2], P)[0].toFixed(4)).toBe('0.9526');
    expect((-Math.log(classProbs([2, 2], P)[0])).toFixed(4)).toBe('0.0486');
    expect(distances([2.8, 1.5], P).map((v) => +v.toFixed(2))).toEqual([3.49, 1.69]);
    expect(classProbs([2.8, 1.5], P).map((v) => +v.toFixed(4))).toEqual([0.1419, 0.8581]);
    expect((-Math.log(classProbs([2.8, 1.5], P)[0])).toFixed(3)).toBe('1.953');
    expect(classify([2.8, 1.5], P)).toBe(1);
    expect(sqDist([2.8, 1.5], [2, 1]).toFixed(2)).toBe('0.89'); // the nearest single support point belongs to A
    expect(Math.min(sqDist([2.8, 1.5], [0, 1]), sqDist([2.8, 1.5], [2, 1]), sqDist([2.8, 1.5], [4, 0]), sqDist([2.8, 1.5], [4, 2]))).toBeCloseTo(0.89, 10);
    const ls = linearScores([2.8, 1.5], P);
    expect(ls.map((v) => +v.toFixed(1))).toEqual([6.6, 8.4]);
    expect(ls[1] - ls[0]).toBeCloseTo(3.49 - 1.69, 10);
    expect(REF.worked.linear.W).toEqual([[2, 2], [8, 2]]);
    expect(REF.worked.linear.b).toEqual([-2, -17]);
    expect(REF.worked.boundary_x).toBe(2.5);
    // moving one 5-shot support point by 1 unit moves the prototype by 0.2
    const ep = deep(EPISODES[0].support);
    const before = prototypes(ep, 5)[0];
    ep[0][3][0] += 1;
    const after = prototypes(ep, 5)[0];
    expect(after[0] - before[0]).toBeCloseTo(0.2, 12);
  });

  test('numbers quoted in the text: 2,000 and 10,000 random episodes, and the dragging claim', () => {
    expect(REF.bulk.k1_2000.toFixed(3)).toBe('0.792');
    expect(REF.bulk.k5_2000.toFixed(3)).toBe('0.881');
    expect(REF.bulk.k1.toFixed(3)).toBe('0.791');
    expect(REF.bulk.k5.toFixed(3)).toBe('0.882');
    expect([REF.bulk.k5_better, REF.bulk.k5_worse]).toEqual([6169, 1116]);
  });

  test('the toy MAML family: pretrained, MAML and first-order values, losses and the meta-gradient', () => {
    expect(TASK_A).toEqual(REF.maml.A);
    expect(TASK_H).toEqual(REF.maml.H);
    expect(thetaPretrained()).toBeCloseTo(REF.maml.pre, 12);
    expect(thetaPretrained().toFixed(3)).toBe('-1.159');
    for (const [k, R] of Object.entries<any>(REF.maml.alphas)) {
      const al = Number(k);
      expect(thetaMaml(al)).toBeCloseTo(R.maml, 10);
      if (al <= 1) expect(thetaMaml(al, true)).toBeCloseTo(R.fo, 10);
      expect(metaLossAfter(thetaMaml(al), al)).toBeCloseTo(R.meta_loss_at_maml, 10);
      expect(metaLossAfter(thetaPretrained(), al)).toBeCloseTo(R.meta_loss_at_pre, 10);
      adapt(thetaMaml(al), al).forEach((v, i) => expect(v).toBeCloseTo(R.adapted_at_maml[i], 10));
      lossAfter(thetaPretrained(), al).forEach((v, i) => expect(v).toBeCloseTo(R.loss_after_at_pre[i], 10));
    }
    expect(metaLossBefore(thetaPretrained())).toBeCloseTo(REF.maml.pre_loss_at_pre, 12);
    expect(thetaMaml(1)).toBe(2.25);
    expect(metaLossAfter(2.25, 1).toFixed(4)).toBe('0.0114');
    expect(metaLossAfter(thetaPretrained(), 1).toFixed(4)).toBe('0.2467');
    expect(lossBefore(2.25).map((v) => +v.toFixed(2)).slice(0, 2)).toEqual([9.03, 5.28]);
    expect(adapt(thetaPretrained(), 1).map((v) => +v.toFixed(3))).toEqual([-2, -1, -0.893, -0.743]);
    expect(lossAfter(thetaPretrained(), 1).map((v) => +v.toFixed(3))).toEqual([0, 0, 0.286, 0.701]);
    expect(thetaMaml(0.5).toFixed(4)).toBe('-0.5053');
    expect(thetaMaml(0.5, true).toFixed(4)).toBe('-0.9013');
    expect([metaLossAfter(thetaMaml(0.5), 0.5), metaLossAfter(thetaMaml(0.5, true), 0.5), metaLossAfter(thetaPretrained(), 0.5)].map((v) => v.toFixed(4))).toEqual(['0.2614', '0.2748', '0.2978']);
    // at alpha = 0 the three values agree and there is no adaptation
    expect(thetaMaml(0)).toBeCloseTo(thetaPretrained(), 12);
    expect(thetaMaml(0, true)).toBeCloseTo(thetaPretrained(), 12);
    expect(metaLossAfter(0.7, 0)).toBeCloseTo(metaLossBefore(0.7), 12);
    // the meta-gradient formula equals a finite difference, and the first-order one does not
    const e = 1e-6;
    const fd = (metaLossAfter(0.3 + e, 0.5) - metaLossAfter(0.3 - e, 0.5)) / (2 * e);
    expect(metaGradient(0.3, 0.5)).toBeCloseTo(fd, 6);
    expect(metaGradient(0.3, 0.5).toFixed(4)).toBe('0.1370');
    expect(metaGradient(0.3, 0.5, true).toFixed(4)).toBe('0.3574');
    expect(REF.maml.fd_check.full).toBeCloseTo(metaGradient(0.3, 0.5), 12);
    // the gradient of the meta objective vanishes at the MAML value and the first-order gradient at the first-order value
    for (const al of [0.25, 0.5, 0.75, 1]) {
      expect(metaGradient(thetaMaml(al), al)).toBeCloseTo(0, 10);
      expect(metaGradient(thetaMaml(al, true), al, true)).toBeCloseTo(0, 10);
    }
    let th = 0;
    for (let i = 0; i < 400; i++) th -= 10 * metaGradient(th, 1);
    expect(th).toBeCloseTo(2.25, 8);
    expect(REF.maml.gd_alpha1).toBeCloseTo(2.25, 8);
  });

  test('the lesson text quotes these numbers', () => {
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['$9$ of $15$', '$13$ of $15$', '$0.792$ with one shot and $0.881$ with five', '=0.9933$', '$6{,}169$', '$1{,}116$', '$-1.159$', '$2.25$', '$0.247$', '$0.011$', '$9.03$', '$5.28$', '$-0.505$', '$0.261$', '$0.298$', '$-0.901$', '$0.137$', '$0.3574$',
      '0.9526', '0.0486', '$0.1419$', '1.953', '$x=2.5$', '=15{,}504$', '=0.9997$', '$11$ right with 1 shot and $10$ with 5']) expect(src, s).toContain(s);
  });
});

test.describe('P11.6 widgets', () => {
  test('the prototype widget: K, episodes, dragging, keys, query details', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = pe(page);
    await ready(w);
    // initial state: episode 1, 1 shot, 9 of 15
    expect(await num(w, 'data-episode')).toBe(0);
    expect(await num(w, 'data-k')).toBe(1);
    expect(await num(w, 'data-correct')).toBe(9);
    await expect(t(w, 'pe-status')).toContainText('9 of 15 queries correct (60%)');
    await expect(t(w, 'pe-k1')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'pe-reset')).toBeDisabled();
    await expect(w.locator('[data-testid^="pe-support-"]')).toHaveCount(3);
    await t(w, 'pe-k5').click();
    await expect(t(w, 'pe-k5')).toHaveAttribute('aria-pressed', 'true');
    expect(await num(w, 'data-correct')).toBe(13);
    await expect(w.locator('[data-testid^="pe-support-"]')).toHaveCount(15);
    await expect(t(w, 'pe-status')).toContainText('13 of 15 queries correct (87%)');
    // the prototypes shown equal the maths module
    const P5 = prototypes(EPISODES[0].support, 5);
    const shown = JSON.parse((await w.getAttribute('data-protos'))!);
    shown.forEach((p: number[], c: number) => { expect(p[0]).toBeCloseTo(P5[c][0], 3); expect(p[1]).toBeCloseTo(P5[c][1], 3); });
    // every episode: counts agree with the reference at both K
    for (let e = 0; e < 8; e++) {
      expect(await num(w, 'data-episode')).toBe(e);
      for (const K of [1, 5]) {
        await t(w, K === 1 ? 'pe-k1' : 'pe-k5').click();
        expect(await num(w, 'data-correct'), `episode ${e + 1} K=${K}`).toBe(REF.episodes[e][String(K)].correct);
      }
      await t(w, 'pe-next').click();
    }
    expect(await num(w, 'data-episode')).toBe(0); // cycles back
    // keyboard: focus a support point, move it, the prototype follows (1 shot: the prototype is the point)
    await t(w, 'pe-k1').click();
    const sup = t(w, 'pe-support-0-0');
    await sup.focus();
    const protosBefore = JSON.parse((await w.getAttribute('data-protos'))!);
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    const protosAfter = JSON.parse((await w.getAttribute('data-protos'))!);
    expect(protosAfter[0][0] - protosBefore[0][0]).toBeCloseTo(0.5, 3);
    expect(protosAfter[1]).toEqual(protosBefore[1]);
    await page.keyboard.press('Shift+ArrowUp');
    const protosUp = JSON.parse((await w.getAttribute('data-protos'))!);
    expect(protosUp[0][1] - protosAfter[0][1]).toBeCloseTo(0.5, 3);
    await expect(t(w, 'pe-reset')).toBeEnabled();
    await expect(sup).toBeFocused();
    await t(w, 'pe-reset').click();
    expect(JSON.parse((await w.getAttribute('data-protos'))!)).toEqual(protosBefore);
    // pointer drag of a 5-shot point moves its prototype by one fifth of the distance
    await t(w, 'pe-k5').click();
    const target = t(w, 'pe-support-1-2');
    await target.scrollIntoViewIfNeeded();
    const b0 = JSON.parse((await w.getAttribute('data-protos'))!);
    const box = (await target.locator('circle').first().boundingBox())!;
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 40, cy + 10, { steps: 4 });
    await page.mouse.up();
    const b1 = JSON.parse((await w.getAttribute('data-protos'))!);
    const dx = b1[1][0] - b0[1][0], dy = b1[1][1] - b0[1][1];
    expect(Math.hypot(dx, dy)).toBeGreaterThan(0.1);
    expect(b1[0]).toEqual(b0[0]);
    expect(await w.getAttribute('data-moved')).toBe('true');
    // query details: the chosen query's distances equal the maths module
    await t(w, 'pe-reset').click();
    await t(w, 'pe-q-next').click();
    expect(await num(w, 'data-selq')).toBe(1);
    const q = EPISODES[0].query[0][1];
    const P = prototypes(EPISODES[0].support, 5);
    const d = distances(q, P);
    for (let c = 0; c < 3; c++) await expect(t(w, `pe-d2-${c}`)).toHaveText(new RegExp('^' + (Math.round(d[c] * 1000) / 1000).toString().replace('.', '\\.').replace('-', '[-−]') + '$'));
    const pr = classProbs(q, P);
    for (let c = 0; c < 3; c++) await expect(t(w, `pe-prob-${c}`)).toHaveText(pr[c].toFixed(3));
    await t(w, 'pe-q-prev').click();
    await t(w, 'pe-q-prev').click();
    expect(await num(w, 'data-selq')).toBe(14); // wraps around
    await expect(t(w, 'pe-q-name')).toContainText('Query 15 of 15 (true class C)');
    expect(await w.textContent()).not.toMatch(/NaN|Infinity|undefined/);
    expect(errors).toEqual([]);
  });

  test('the MAML widget: sliders, the three jump buttons and the table', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = mt(page);
    await ready(w);
    expect(await num(w, 'data-alpha')).toBe(1);
    expect(await num(w, 'data-theta')).toBeCloseTo(thetaPretrained(), 10);
    await expect(t(w, 'mt-theta-out')).toHaveText('−1.159');
    await expect(t(w, 'mt-adapted-2')).toHaveText('−0.893');
    await expect(t(w, 'mt-adapted-3')).toHaveText('−0.743');
    await expect(t(w, 'mt-after-2')).toHaveText('0.286');
    await expect(t(w, 'mt-after-3')).toHaveText('0.701');
    await expect(t(w, 'mt-mafter')).toHaveText('0.247');
    await expect(t(w, 'mt-mbefore')).toHaveText('0.396');
    await t(w, 'mt-maml').click();
    expect(await num(w, 'data-theta')).toBeCloseTo(2.25, 3);
    await expect(t(w, 'mt-mafter')).toHaveText('0.011');
    await expect(t(w, 'mt-before-0')).toHaveText('9.031');
    await expect(t(w, 'mt-before-1')).toHaveText('5.281');
    await expect(t(w, 'mt-adapted-0')).toHaveText('−2');
    await expect(t(w, 'mt-values')).toContainText('full MAML 2.25');
    // alpha = 0.5
    const sliders = w.locator('input[type=range]');
    await sliders.nth(1).fill('0.5');
    expect(await num(w, 'data-alpha')).toBe(0.5);
    await t(w, 'mt-maml').click();
    expect(await num(w, 'data-theta')).toBeCloseTo(-0.505, 3);
    await expect(t(w, 'mt-mafter')).toHaveText('0.261');
    await t(w, 'mt-fo').click();
    expect(await num(w, 'data-theta')).toBeCloseTo(-0.901, 3);
    await expect(t(w, 'mt-mafter')).toHaveText('0.275');
    await t(w, 'mt-pre').click();
    await expect(t(w, 'mt-mafter')).toHaveText('0.298');
    await expect(t(w, 'mt-values')).toContainText('first-order MAML stops −0.901');
    // alpha = 0: no adaptation, before = after
    await sliders.nth(1).fill('0');
    await expect(t(w, 'mt-mafter')).toHaveText(await t(w, 'mt-mbefore').textContent() as string);
    // the theta slider moves the black line
    await sliders.nth(0).fill('3');
    expect(await num(w, 'data-theta')).toBe(3);
    expect(await w.textContent()).not.toMatch(/NaN|Infinity|undefined/);
    expect(errors).toEqual([]);
  });

  test('the MAML widget: task labels never sit under the black theta line', async ({ page }) => {
    await page.goto(URL);
    const w = mt(page);
    await ready(w);
    for (const th of [thetaPretrained(), -2, -1, 0, 1.5, 3, 2.25, 4]) {
      await w.locator('input[type=range]').nth(0).evaluate((el, v) => { (el as HTMLInputElement).value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, th);
      const hits = await page.evaluate(() => {
        const line = document.querySelector('[data-testid="mt-theta-line"]')!.getBoundingClientRect();
        return [0, 1, 2, 3].filter((i) => {
          const r = document.querySelector(`[data-testid="mt-label-${i}"]`)!.getBoundingClientRect();
          return r.left < line.right && r.right > line.left;
        });
      });
      expect(hits, `theta ${th}`).toEqual([]);
    }
  });

  test('tap targets of the lesson’s own controls are at least 44 px', async ({ page }) => {
    await page.goto(URL);
    const w = pe(page);
    await ready(w);
    await t(w, 'pe-k5').click();
    const sizes = async (loc: Locator) => (await loc.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })));
    for (const id of ['pe-k1', 'pe-k5', 'pe-next', 'pe-q-prev', 'pe-q-next']) for (const [wd, ht] of await sizes(t(w, id))) { expect(wd, id).toBeGreaterThanOrEqual(44); expect(ht, id).toBeGreaterThanOrEqual(44); }
    for (const [wd, ht] of await sizes(w.locator('[data-testid^="pe-support-"] circle:first-child'))) { expect(wd).toBeGreaterThanOrEqual(43); expect(ht).toBeGreaterThanOrEqual(43); }
    for (const [wd, ht] of await sizes(w.locator('[data-testid^="pe-query-"] circle:first-child'))) { expect(wd).toBeGreaterThanOrEqual(43); expect(ht).toBeGreaterThanOrEqual(43); }
    const m = mt(page);
    for (const id of ['mt-pre', 'mt-maml', 'mt-fo']) for (const [, ht] of await sizes(t(m, id))) expect(ht, id).toBeGreaterThanOrEqual(44);
    for (const [, ht] of await sizes(m.locator('input[type=range]'))) expect(ht).toBeGreaterThanOrEqual(44);
  });

  test('no horizontal overflow of the widgets at the phone width, and no animation (Lite Mode safe)', async ({ page }) => {
    await page.goto(URL);
    for (const id of ['pe-root', 'mt-root']) {
      const w = page.locator(`[data-testid="${id}"]`);
      await ready(w);
      expect(await wide(page, id), id).toEqual([]);
    }
    const w = pe(page);
    await t(w, 'pe-k5').click();
    await t(w, 'pe-next').click();
    await t(w, 'pe-q-next').click();
    expect(await wide(page, 'pe-root')).toEqual([]);
    const m = mt(page);
    await t(m, 'mt-maml').click();
    expect(await wide(page, 'mt-root')).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    // Lite Mode: the same still state, no transitions on the widgets
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await expect(w.locator('svg').first()).toBeVisible();
  });

  test('widget updates stay within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = pe(page);
    await ready(w);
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
    const key = async (name: string) => {
      const t0 = Date.now();
      await page.keyboard.press(name);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
      return Date.now() - t0;
    };
    await mt(page).locator('input[type=range]').nth(0).evaluate((el) => el.setAttribute('data-testid', 'mt-slider-theta'));
    await mt(page).locator('input[type=range]').nth(1).evaluate((el) => el.setAttribute('data-testid', 'mt-slider-alpha'));
    const ds = [
      await act('click', 'pe-k5'),
      await act('click', 'pe-next'),
      await act('click', 'pe-q-next'),
      await act('click', 'pe-k1'),
      await act('click', 'mt-maml'),
      await act('range', 'mt-slider-alpha', 0.5),
      await act('range', 'mt-slider-theta', 1.5),
    ];
    await t(w, 'pe-support-0-0').focus();
    ds.push(await key('ArrowLeft'));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P11.6 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P11.6 cells and page', () => {
  test('the cells print what the lesson says', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [i, expect_] of [[0, ['[2. 5.]', '[0.1419 0.8581]', '1-shot 0.792', '5-shot 0.881']], [1, ['first-order 0.3574', 'MAML start 2.25', 'MAML loss 0.0114']]] as [number, string[]][]) {
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
      const r = runners.nth(i);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of expect_) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('no line of a cell is longer than 36 characters or prints 40 or more', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(2);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
    const src = readFileSync(LESSON, 'utf8');
    for (const blk of src.split('expected={`').slice(1)) {
      const out = blk.split('`}')[0];
      for (const l of out.split('\n')) expect(l.length, l).toBeLessThan(40);
    }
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
      const opts = [...blk.split('],')[0].matchAll(/^\s+'(.*)',\s*$/gm)].map((m) => m[1].replace(/\$|\\\\/g, '').length);
      expect(opts.length).toBe(4);
      const c = opts[0];
      expect(c).toBeLessThan(Math.max(...opts));
      if (c === Math.min(...opts)) shortest++;
    }
    expect(shortest).toBeLessThan(blocks.length);
    expect([...quiz.matchAll(/explain: '(.*)',$/gm)].map((m) => m[1]).join(' ')).not.toMatch(/\b(first|second|third|fourth|last) (option|choice|answer)\b/i);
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
    console.log(`P11.6 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
