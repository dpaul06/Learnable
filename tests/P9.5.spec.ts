import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { runTriad, factorPerUpdate, factorPerCopy } from '../src/widgets/rl/dqnTriad';
import { PHONE_MS } from './phone-budget';

const URL = '/rl/deep-q-networks/';
const DATA = JSON.parse(readFileSync('src/widgets/rl/data/catch-dqn.json', 'utf8'));
const REF = JSON.parse(readFileSync('tests/data/P9.5-reference.json', 'utf8'));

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
async function openCatch(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="ct-root"]');
  await ready(w);
  return w;
}
async function openTri(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="tri-root"]');
  await ready(w);
  return w;
}
const sliderOf = (w: Locator, label: string) => w.locator('.slider', { hasText: label }).locator('input[type="range"]');
async function setSlider(page: Page, input: Locator, value: number) {
  await input.evaluate((el, v) => { (el as HTMLInputElement).value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, value);
}

// ---- the two-state engine (Sutton and Barto, Section 11.2) ----

test('P9.5: the two-state example grows by 1 + alpha(2 gamma - 1) per update and the lesson numbers hold', () => {
  const run = runTriad({ gamma: 0.9, alpha: 0.1, target: false, updates: 40 });
  expect(run.w[0]).toBe(10);
  expect(run.w[1]).toBeCloseTo(10.8, 10);
  expect(run.w[40]).toBeCloseTo(10 * 1.08 ** 40, 6);
  expect(run.w[40]).toBeCloseTo(217.245, 2); // "about 217" on the page
  expect(factorPerUpdate(0.9, 0.1)).toBeCloseTo(1.08, 12);
  // extra check of the formula (not on the page)
  const a = runTriad({ gamma: 0.8, alpha: 0.1, target: false, updates: 3 }).w;
  expect(factorPerUpdate(0.8, 0.1)).toBeCloseTo(1.06, 12);
  expect([a[1], a[2], a[3]].map((x) => Math.round(x * 1e5) / 1e5)).toEqual([10.6, 11.236, 11.91016]);
  const b = runTriad({ gamma: 0.4, alpha: 0.1, target: false, updates: 3 }).w;
  expect(factorPerUpdate(0.4, 0.1)).toBeCloseTo(0.98, 12);
  expect([b[1], b[2], b[3]].map((x) => Math.round(x * 1e5) / 1e5)).toEqual([9.8, 9.604, 9.41192]);
  // the verdict flips at gamma = 0.5 for any positive alpha
  for (const al of [0.02, 0.1, 0.5]) {
    expect(factorPerUpdate(0.5, al)).toBeCloseTo(1, 12);
    expect(factorPerUpdate(0.51, al)).toBeGreaterThan(1);
    expect(factorPerUpdate(0.49, al)).toBeLessThan(1);
  }
});

test('P9.5: with a frozen target the weight is multiplied by 2g(1-(1-a)^C)+(1-a)^C per copy: slower, still diverging at gamma 0.9', () => {
  const f = factorPerCopy(0.9, 0.1, 10);
  expect(f).toBeCloseTo(1.5208, 3); // 1.521 on the page
  expect(Math.pow(f, 0.1)).toBeCloseTo(1.043, 3);
  const run = runTriad({ gamma: 0.9, alpha: 0.1, target: true, C: 10, updates: 40 });
  for (const k of [10, 20, 30, 40]) expect(run.w[k]).toBeCloseTo(10 * f ** (k / 10), 6);
  expect(run.w[40]).toBeLessThan(10 * 1.08 ** 40);
  expect(run.w[40]).toBeGreaterThan(10);
  // the frozen copy is refreshed at the copy steps only
  expect(run.wMinus[9]).toBe(10);
  expect(run.wMinus[10]).toBeCloseTo(run.w[10], 12);
  expect(run.wMinus[19]).toBeCloseTo(run.w[10], 12);
  // both versions cross 1 at gamma = 0.5 (and stay below it under 0.5)
  expect(factorPerCopy(0.5, 0.1, 10)).toBeCloseTo(1, 12);
  expect(factorPerCopy(0.4, 0.1, 10)).toBeLessThan(1);
  expect(factorPerCopy(0.6, 0.1, 10)).toBeGreaterThan(1);
});

// ---- the recorded Catch run ----

test('P9.5: the recorded Catch data equal the numbers quoted on the page', () => {
  expect(DATA.stages.map((s: any) => s.episode)).toEqual([0, 100, 150, 200, 1000]);
  expect(DATA.stages.map((s: any) => s.score)).toEqual([-0.6, 0.04, 0.2, 0.92, 1]);
  expect(DATA.stages.map((s: any) => Math.round(s.meanMaxQ * 100) / 100)).toEqual([0.16, 0.26, 0.28, 0.27, 0.69]);
  expect(DATA.stages.map((s: any) => s.epsilon)).toEqual([1, 0.82, 0.73, 0.64, 0.1]);
  expect(DATA.game.trueStartValue).toBeCloseTo(0.6561, 4);
  // the learning curve reaches 1 at episode 225 and stays there
  const { x, score } = DATA.curve;
  expect(x.length).toBe(score.length);
  expect(x[score.findIndex((v: number) => v >= 1)]).toBe(225);
  expect(score.slice(score.findIndex((v: number) => v >= 1)).every((v: number) => v === 1)).toBe(true);
  // the curve and the stages agree
  for (const s of DATA.stages) expect(score[x.indexOf(s.episode)]).toBe(s.score);
  // untrained network: "right" in all five games, a miss in four, return -0.6 over 25 starts is the same as random play
  for (const g of DATA.stages[0].episodes) for (const st of g.steps) expect(st.a).toBe(2);
  expect(DATA.stages[0].episodes.map((g: any) => g.ret)).toEqual([-1, 1, -1, -1, -1]);
  // game 1 at 1000 episodes: three equal values at the first screen, then the best value rises towards 1
  const g1 = DATA.stages[4].episodes[0].steps;
  expect(g1[0].q).toEqual([0.65, 0.65, 0.65]);
  expect(g1.map((s: any) => Math.max(...s.q))).toEqual([0.65, 0.72, 0.79, 0.88, 0.99]);
});

test('P9.5: every recorded game follows the rules of Catch, and each choice is the largest value', () => {
  const H = DATA.game.H, W = DATA.game.W;
  for (const st of DATA.stages) for (const g of st.episodes) {
    let pad = g.pad, tot = 0;
    expect(g.steps.length).toBe(H - 1);
    g.steps.forEach((s: any, k: number) => {
      expect(s.row).toBe(k);
      expect(s.pad).toBe(pad);
      expect(s.q[s.a]).toBe(Math.max(...s.q));
      pad = Math.min(W - 1, Math.max(0, pad + s.a - 1));
      const done = k === H - 2;
      const r = done ? (g.ball === pad ? 1 : -1) : 0;
      expect(s.r).toBe(r);
      tot += r;
    });
    expect(g.ret).toBe(tot);
  }
});

test('P9.5: the ablation numbers on the page equal the reference run', async ({ page }) => {
  await page.goto(URL);
  const text = await page.locator('main').innerText();
  const c = REF.configs;
  const f2 = (x: number) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(2);
  const rows: [string, string][] = [['naive', 'neither trick'], ['replay', 'replay only'], ['target', 'target network only'], ['recent32', '32 newest, no target'], ['dqn', 'replay and target (DQN)']];
  for (const [key, label] of rows) {
    const a = f2(c[`${key}@lr=0.001`].mean_score['300']);
    const b = f2(c[`${key}@lr=0.01`].mean_score['300']);
    const row = text.split('\n').find((l) => l.startsWith(label));
    expect(row, label).toBeTruthy();
    expect(row!.replace(/\s+/g, ' ')).toContain(`${a} ${b}`);
  }
  // numbers quoted in the bullets
  expect(c['replay@lr=0.01']['seeds_ge_0.9']['1000']).toBe(10);
  expect(c['dqn@lr=0.01']['seeds_ge_0.9']['1000']).toBe(10);
  expect(c['recent32@lr=0.01']['seeds_ge_0.9']['1000']).toBe(0);
  expect(c['target@lr=0.01'].mean_score['1000']).toBeCloseTo(0.04, 2);
  expect(c['naive@lr=0.01'].mean_score['1000']).toBeCloseTo(0.51, 2);
  expect(c['replay@lr=0.001'].mean_score['200']).toBeCloseTo(0.94, 2);
  expect(c['dqn@lr=0.001'].mean_score['200']).toBeCloseTo(0.64, 2);
  for (const k of ['replay@lr=0.001', 'replay@lr=0.01', 'dqn@lr=0.001', 'dqn@lr=0.01']) expect(c[k]['seeds_ge_0.9']['300']).toBe(10);
  // Double DQN
  expect(c['dqn@lr=0.001'].mean_max_q_start_final).toBeCloseTo(0.699, 3);
  expect(c['dqn+double@lr=0.001'].mean_max_q_start_final).toBeCloseTo(0.673, 3);
  expect(REF.true_start_value).toBeCloseTo(0.6561, 4);
  for (const s of ['0.699', '0.673', '0.6561', '316.8', '240.7', '2{,}894.4']) expect(text.replace(/\s+/g, '')).toContain(s.replace('{,}', ',').replace(/\s+/g, ''));
});

// ---- the Catch widget ----

test('P9.5: the Catch widget opens at 1000 episodes, game 1; stepping shows the recorded Q values and ends in a catch', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openCatch(page);
  await expect(w).toHaveAttribute('data-stage', '1000');
  await expect(w).toHaveAttribute('data-game', '0');
  await expect(t(w, 'ct-stage-1000')).toHaveAttribute('aria-pressed', 'true');
  const steps = DATA.stages[4].episodes[0].steps;
  for (let k = 0; k < 5; k++) {
    await expect(w).toHaveAttribute('data-frame', String(k));
    for (let i = 0; i < 3; i++) expect(Number(await t(w, `ct-q-${i}`).getAttribute('data-q'))).toBeCloseTo(steps[k].q[i], 6);
    await expect(t(w, 'ct-pick')).toHaveText(`picks: ${['left', 'stay', 'right'][steps[k].a]}`);
    expect(Number(await t(w, 'ct-ball').getAttribute('data-row'))).toBe(k);
    expect(Number(await t(w, 'ct-paddle').getAttribute('data-col'))).toBe(steps[k].pad);
    await t(w, 'ct-step').click();
  }
  await expect(w).toHaveAttribute('data-frame', '5');
  await expect(t(w, 'ct-result')).toContainText('Caught');
  await expect(t(w, 'ct-step')).toBeDisabled();
  expect(Number(await t(w, 'ct-paddle').getAttribute('data-col'))).toBe(0); // the paddle ends under the ball in column 0
  await expect(t(w, 'ct-status')).toContainText('caught, return +1');
  await expect(w).not.toContainText(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P9.5: stage 0 picks "right" and misses game 1; every stage shows its recorded score', async ({ page }) => {
  const w = await openCatch(page);
  await t(w, 'ct-stage-0').click();
  await expect(w).toHaveAttribute('data-stage', '0');
  await expect(t(w, 'ct-status')).toContainText('−0.60');
  for (let k = 0; k < 5; k++) { await expect(t(w, 'ct-pick')).toHaveText('picks: right'); await t(w, 'ct-step').click(); }
  await expect(t(w, 'ct-result')).toContainText('Missed');
  await expect(t(w, 'ct-status')).toContainText('missed, return −1');
  for (const s of DATA.stages) {
    await t(w, `ct-stage-${s.episode}`).click();
    await expect(w).toHaveAttribute('data-score', String(s.score));
    await expect(w).toHaveAttribute('data-frame', '0'); // changing the stage restarts the game
  }
  // game 2 at stage 200: caught; game 1 at stage 200: missed
  await t(w, 'ct-stage-200').click();
  await t(w, 'ct-game-0').click();
  await t(w, 'ct-restart').click();
  for (let k = 0; k < 5; k++) await t(w, 'ct-step').click();
  await expect(t(w, 'ct-result')).toContainText('Missed');
  await t(w, 'ct-game-1').click();
  for (let k = 0; k < 5; k++) await t(w, 'ct-step').click();
  await expect(t(w, 'ct-result')).toContainText('Caught');
});

test('P9.5: Back, Restart and Play work; Play stops at the end; Lite Mode has no autoplay', async ({ page }) => {
  const w = await openCatch(page);
  await t(w, 'ct-step').click();
  await t(w, 'ct-step').click();
  await expect(w).toHaveAttribute('data-frame', '2');
  await t(w, 'ct-back').click();
  await expect(w).toHaveAttribute('data-frame', '1');
  await t(w, 'ct-restart').click();
  await expect(w).toHaveAttribute('data-frame', '0');
  await expect(t(w, 'ct-back')).toBeDisabled();
  await t(w, 'ct-play').click();
  await expect.poll(async () => Number(await w.getAttribute('data-frame'))).toBeGreaterThan(0);
  await expect(w).toHaveAttribute('data-frame', '5', { timeout: 10_000 });
  await expect(w).toHaveAttribute('data-playing', 'false');
  await t(w, 'ct-restart').click();
  await t(w, 'ct-play').click();
  await t(w, 'ct-play').click(); // pause
  const a = await w.getAttribute('data-frame');
  await page.waitForTimeout(1000);
  expect(await w.getAttribute('data-frame')).toBe(a);
});

test('P9.5: Lite Mode: Play is disabled and Step still works', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await openCatch(page);
  await expect(t(w, 'ct-play')).toBeDisabled();
  await t(w, 'ct-step').click();
  await expect(w).toHaveAttribute('data-frame', '1');
});

test('P9.5: keyboard: Enter and Space on buttons, focus stays on the control', async ({ page }) => {
  const w = await openCatch(page);
  await t(w, 'ct-step').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-frame', '1');
  await expect(t(w, 'ct-step')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-frame', '2');
  await t(w, 'ct-stage-100').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'ct-stage-100')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'ct-stage-100')).toBeFocused();
  await t(w, 'ct-game-3').focus();
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-game', '3');
  await expect(t(w, 'ct-game-3')).toBeFocused();
});

test('P9.5: Catch widget: labels do not overlap or leave the picture, nothing is wider than the screen, light and dark', async ({ page }) => {
  const w = await openCatch(page);
  for (const theme of ['light', 'dark']) {
    await page.evaluate((th) => { document.documentElement.dataset.theme = th; }, theme);
    for (const stage of [0, 1000]) {
      await t(w, `ct-stage-${stage}`).click();
      for (let k = 0; k <= 5; k++) {
        const info = await w.locator('svg.scene').evaluate((svg) => {
          const sb = svg.getBoundingClientRect();
          const boxes = Array.from(svg.querySelectorAll('text')).map((e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, txt: e.textContent }; });
          return { sb: { l: sb.left, r: sb.right, t: sb.top, b: sb.bottom }, boxes };
        });
        for (const b of info.boxes) {
          expect(b.l, b.txt ?? '').toBeGreaterThanOrEqual(info.sb.l - 0.5);
          expect(b.r, b.txt ?? '').toBeLessThanOrEqual(info.sb.r + 0.5);
        }
        for (let i = 0; i < info.boxes.length; i++) for (let j = i + 1; j < info.boxes.length; j++) {
          const a = info.boxes[i], c = info.boxes[j];
          const overlap = a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5;
          expect(overlap, `${a.txt} / ${c.txt} (stage ${stage}, frame ${k})`).toBe(false);
        }
        if (k < 5) await t(w, 'ct-step').click();
      }
      await t(w, 'ct-restart').click();
    }
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
});

// ---- the two-state widget ----

test('P9.5: the two-state widget starts at gamma 0.9, alpha 0.1 with w about 217 after 40 updates; the frozen target is slower', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openTri(page);
  await expect(t(w, 'tri-plain')).toHaveAttribute('aria-pressed', 'true');
  expect(Number(await w.getAttribute('data-last'))).toBeCloseTo(217.245, 2);
  await expect(t(w, 'tri-status')).toContainText('217.25');
  await expect(t(w, 'tri-status')).toContainText('1.080');
  await expect(w).toHaveAttribute('data-diverging', 'true');
  await t(w, 'tri-target').click();
  await expect(t(w, 'tri-target')).toHaveAttribute('aria-pressed', 'true');
  const frozen = Number(await w.getAttribute('data-last'));
  expect(frozen).toBeCloseTo(runTriad({ gamma: 0.9, alpha: 0.1, target: true, C: 10, updates: 40 }).w[40], 6);
  expect(frozen).toBeLessThan(217.245);
  await expect(t(w, 'tri-status')).toContainText('1.521');
  await expect(w).toHaveAttribute('data-diverging', 'true'); // slower, not cured
  await expect(w).not.toContainText(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P9.5: below gamma 0.5 the weight shrinks, with and without the frozen target; alpha changes the speed only', async ({ page }) => {
  const w = await openTri(page);
  await setSlider(page, sliderOf(w, 'Discount'), 0.4);
  await expect(w).toHaveAttribute('data-diverging', 'false');
  await expect(t(w, 'tri-status')).toContainText('Converging');
  expect(Number(await w.getAttribute('data-last'))).toBeLessThan(10);
  await t(w, 'tri-target').click();
  await expect(w).toHaveAttribute('data-diverging', 'false');
  await setSlider(page, sliderOf(w, 'Discount'), 0.9);
  await t(w, 'tri-plain').click();
  for (const al of [0.02, 0.5]) {
    await setSlider(page, sliderOf(w, 'Step size'), al);
    await expect(w).toHaveAttribute('data-diverging', 'true');
    expect(Number(await w.getAttribute('data-factor'))).toBeCloseTo(factorPerUpdate(0.9, al), 6);
  }
  // large values stay readable
  await setSlider(page, sliderOf(w, 'Discount'), 0.99);
  await expect(t(w, 'tri-status')).toContainText('million');
});

test('P9.5: the two-state widget: sliders work by keyboard, labels fit, nothing is wider than the screen, light and dark', async ({ page }) => {
  const w = await openTri(page);
  const g = sliderOf(w, 'Discount');
  await g.focus();
  await page.keyboard.press('ArrowLeft');
  expect(Number(await g.inputValue())).toBeCloseTo(0.89, 2);
  for (const theme of ['light', 'dark']) {
    await page.evaluate((th) => { document.documentElement.dataset.theme = th; }, theme);
    for (const target of [false, true]) {
      await t(w, target ? 'tri-target' : 'tri-plain').click();
      const info = await w.locator('svg.plot').evaluate((svg) => {
        const sb = svg.getBoundingClientRect();
        const boxes = Array.from(svg.querySelectorAll('text')).map((e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, txt: e.textContent }; });
        return { sb: { l: sb.left, r: sb.right }, boxes };
      });
      for (const b of info.boxes) { expect(b.l, b.txt ?? '').toBeGreaterThanOrEqual(info.sb.l - 0.5); expect(b.r, b.txt ?? '').toBeLessThanOrEqual(info.sb.r + 0.5); }
      for (let i = 0; i < info.boxes.length; i++) for (let j = i + 1; j < info.boxes.length; j++) {
        const a = info.boxes[i], c = info.boxes[j];
        expect(a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5, `${a.txt} / ${c.txt}`).toBe(false);
      }
    }
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
});

test('P9.5: a Catch step and a two-state update take under 300 ms at 4x CPU throttling', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CPU throttling needs Chrome DevTools');
  const w = await openCatch(page);
  const tri = page.locator('[data-testid="tri-root"]');
  await ready(tri);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms1 = await page.evaluate(async () => {
    const b = document.querySelector('[data-testid="ct-stage-100"]') as HTMLElement;
    const t0 = performance.now(); b.click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t0;
  });
  const ms2 = await page.evaluate(async () => {
    const b = document.querySelector('[data-testid="tri-target"]') as HTMLElement;
    const t0 = performance.now(); b.click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t0;
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  expect(ms1).toBeLessThan(PHONE_MS);
  expect(ms2).toBeLessThan(PHONE_MS);
  void w;
});

// ---- the page ----

test('P9.5: the cells and widgets are on the page; stored outputs are at most 40 characters wide; the Go-deeper boxes the text points to exist', async ({ page }) => {
  await page.goto(URL);
  await expect(page.locator('[data-testid="rl-runner"]')).toHaveCount(2);
  for (const o of await page.locator('.expected-out').allInnerTexts()) for (const line of o.split('\n')) expect(line.length).toBeLessThanOrEqual(40);
  for (const title of ['Why the factor is', 'Huber loss and error clipping', 'Beyond DQN']) {
    await expect(page.locator('details', { hasText: title }).first()).toHaveCount(1);
  }
  const text = await page.locator('main').innerText();
  expect(text).toContain('Go-deeper below');
  expect(text).toContain('Catch');
});

test('P9.5: running the two Python cells in order reproduces the stored outputs', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  test.setTimeout(240_000);
  await page.goto(URL);
  const runners = page.locator('[data-testid="rl-runner"]');
  for (let i = 0; i < 2; i++) {
    const r = runners.nth(i);
    await ready(r);
    const exp = r.locator('.expected-out');
    const expected = (await exp.count()) ? (await exp.innerText()).trim() : '';
    await r.getByRole('button', { name: /Run/ }).click();
    if (expected) await expect(r.locator('.runner-out')).toHaveText(expected, { timeout: 120_000 });
    else await expect(r.getByRole('button', { name: /Run/ })).toBeEnabled({ timeout: 120_000 });
  }
});

test('P9.5: static code blocks fit their boxes, also inside tabs and open Go-deeper boxes', async ({ page }) => {
  await page.goto(URL);
  await page.getByRole('tab', { name: 'Code' }).first().click();
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  const pres = page.locator('pre:not(.runner-out):not(.expected-out)');
  expect(await pres.count()).toBeGreaterThan(0);
  for (const pr of await pres.all()) {
    await pr.scrollIntoViewIfNeeded();
    const ok = await pr.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    expect(ok, (await pr.innerText()).slice(0, 40)).toBe(true);
  }
});
