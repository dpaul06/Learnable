import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { PHONE_MS } from './phone-budget';
import { CASES, STAGES } from '../src/widgets/electives/scienceCases';
import { SD, LEADS, EPSILONS, ONE_STEP, MEMBERS, value, roughness, level } from '../src/widgets/electives/scienceRollout';

const URL = '/electives/ai-for-science/';
const LESSON = 'src/content/lessons/electives/ai-for-science/index.mdx';
const REF = JSON.parse(readFileSync('tests/data/P11.10-reference.json', 'utf8'));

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
const sc = (page: Page) => page.locator('[data-testid="sc-root"]');
const sr = (page: Page) => page.locator('[data-testid="sr-root"]');
const at = (x: number) => Math.round(x / 0.1);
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

test.describe('P11.10 numbers', () => {
  test('the toy weather numbers quoted in the text come from the data file', () => {
    expect(SD).toBeCloseTo(REF.sd, 12);
    expect(+SD.toFixed(2)).toBe(3.6);
    expect(MEMBERS).toBe(20);
    expect(REF.starts).toBe(49);
    expect(EPSILONS).toEqual([0.001, 0.01, 0.1]);
    expect(LEADS.length).toBe(61);
    expect(+ONE_STEP.quad.toFixed(5)).toBe(0.00592);
    expect(+(ONE_STEP.quad / SD).toFixed(4)).toBe(0.0016);
    expect(+(ONE_STEP.lin / SD).toFixed(3)).toBe(0.044);
    expect(+(ONE_STEP.persist / SD).toFixed(3)).toBe(0.052);
    const v = (e: number, id: any, lead: number) => value(e, id, at(lead));
    expect(+v(0.01, 'quad', 2).toFixed(2)).toBe(0.85);
    expect(+v(0.01, 'perfect', 2).toFixed(2)).toBe(0.17);
    expect(+v(0.01, 'perfect', 4).toFixed(2)).toBe(0.95);
    expect(+v(0.01, 'perfect', 6).toFixed(2)).toBe(1.35);
    const first = (e: number) => LEADS[(level(e) as any).perfect.findIndex((x: number) => x >= 0.5)];
    expect([0.1, 0.01, 0.001].map(first)).toEqual([1.6, 2.9, 4.3]);
    expect(+v(0.1, 'ensMeanErr', 6).toFixed(2)).toBe(1.02);
    expect(+v(0.1, 'quad', 6).toFixed(2)).toBe(1.38);
    expect(+roughness(0.1, 'mean', at(6)).toFixed(2)).toBe(0.25);
    // spread and skill in the Go-deeper box
    expect(+v(0.1, 'ensMeanErr', 3).toFixed(2)).toBe(0.95);
    expect(+v(0.1, 'ensSpread', 3).toFixed(2)).toBe(0.87);
    expect(+v(0.01, 'ensMeanErr', 2).toFixed(2)).toBe(0.84);
    expect(+v(0.01, 'ensSpread', 2).toFixed(2)).toBe(0.16);
    // saturation at sqrt(2) sigma, and the numbers in the exercises
    expect(+(Math.SQRT2 * 3.6).toFixed(2)).toBe(5.09);
    expect(v(0.1, 'perfect', 6)).toBeGreaterThan(1.3);
    expect(v(0.1, 'perfect', 6)).toBeLessThan(1.5);
    // the reference JSON holds the same values as the widget data
    expect(REF['eps0.01'].at['2.0'].quad).toBeCloseTo(v(0.01, 'quad', 2), 10);
  });

  test('arithmetic in the text', () => {
    expect(721 * 1440).toBe(1038240);
    expect(1038240 * 227).toBe(235680480);
    expect(5 + 6 * 37).toBe(227);
    expect((10 * 24) / 6).toBe(40);
    expect((15 * 24) / 12).toBe(30);
    expect(10 * 4 ** 6 + 2).toBe(40962);
    expect(20 * 4 ** 6).toBe(81920);
    expect(81920 / 2 + 2).toBe(40962);
    expect(69 * 20).toBe(1380);
    // hull examples
    const hull = (x: number) => (-0.3 * x) / 0.5;
    expect(+hull(1 / 3).toFixed(2)).toBe(-0.2);
    expect(+(-0.16 - hull(1 / 3)).toFixed(2)).toBe(0.04);
    expect(+(-0.25 - hull(1 / 3)).toFixed(2)).toBe(-0.05);
    expect(+hull(0.25).toFixed(2)).toBe(-0.15);
    expect(+(-0.12 - hull(0.25)).toFixed(2)).toBe(0.03);
  });

  test('widget text: every system has six stages with a source and no empty field', () => {
    expect(CASES.map((c) => c.id)).toEqual(['af2', 'graphcast', 'gnome']);
    expect(STAGES.length).toBe(6);
    for (const c of CASES) {
      expect(c.stages.length).toBe(6);
      for (const s of c.stages) { expect(s.head.length).toBeGreaterThan(10); expect(s.body.length).toBeGreaterThan(40); expect(s.src.length).toBeGreaterThan(5); }
    }
    const all = JSON.stringify(CASES);
    for (const q of ['0.96', '2.8', '87', '1.46', '0.76', '90.3%', '1380', '89.9%', '36.7 million', '40,962', '721 × 1440', '227', '736', '84%', '4.0 Å', '50 meV', '10 random', '18,000']) expect(all, q).toContain(q);
  });
});

test.describe('P11.10 widgets', () => {
  test('the anatomy widget: switching system keeps the stage; each stage shows its text and source', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = sc(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-case', 'af2');
    await expect(w).toHaveAttribute('data-stage', '0');
    await t(w, 'sc-stage-4').click();
    await expect(t(w, 'sc-stage-4')).toHaveAttribute('aria-expanded', 'true');
    await expect(t(w, 'sc-detail')).toContainText('0.96 Å');
    await t(w, 'sc-case-1').click();
    await expect(t(w, 'sc-case-1')).toHaveAttribute('aria-pressed', 'true');
    await expect(w).toHaveAttribute('data-stage', '4');
    await expect(t(w, 'sc-detail')).toContainText('90.3%');
    await t(w, 'sc-case-2').click();
    await expect(t(w, 'sc-detail')).toContainText('736');
    await t(w, 'sc-stage-5').click();
    await expect(t(w, 'sc-detail')).toContainText('Cheetham and Seshadri');
    await expect(t(w, 'sc-detail')).toContainText('Source:');
    for (let c = 0; c < 3; c++) {
      await t(w, `sc-case-${c}`).click();
      for (let s = 0; s < 6; s++) {
        await t(w, `sc-stage-${s}`).click();
        await expect(t(w, 'sc-detail')).toContainText(CASES[c].stages[s].body.slice(0, 40));
      }
    }
    expect(errors).toEqual([]);
  });

  test('the rollout widget shows the data file: values, views, start errors, line toggles', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = sr(page);
    await ready(w);
    const slider = w.locator('input[type=range]');
    await slider.fill('20');
    await expect(w).toHaveAttribute('data-k', '20');
    const vals = async () => Object.fromEntries(JSON.parse((await w.getAttribute('data-values'))!));
    let v = await vals();
    expect(v.quad).toBeCloseTo(value(0.01, 'quad', 20), 4);
    expect(v.perfect).toBeCloseTo(value(0.01, 'perfect', 20), 4);
    expect(v.lin).toBeUndefined();
    await t(w, 'sr-line-lin').click();
    await expect(t(w, 'sr-line-lin')).toHaveAttribute('aria-pressed', 'true');
    v = await vals();
    expect(v.lin).toBeCloseTo(value(0.01, 'lin', 20), 4);
    await t(w, 'sr-eps-0.1').click();
    await expect(w).toHaveAttribute('data-eps', '0.1');
    v = await vals();
    expect(v.perfect).toBeCloseTo(value(0.1, 'perfect', 20), 4);
    await slider.fill('60');
    await t(w, 'sr-view-ensemble').click();
    await expect(t(w, 'sr-view-ensemble')).toHaveAttribute('aria-pressed', 'true');
    v = await vals();
    expect(v.ensMeanErr).toBeCloseTo(value(0.1, 'ensMeanErr', 60), 4);
    expect(v.ensSpread).toBeCloseTo(value(0.1, 'ensSpread', 60), 4);
    expect(v.quad).toBeCloseTo(value(0.1, 'quad', 60), 4);
    await expect(t(w, 'sr-rough')).toContainText('0.25');
    await expect(t(w, 'sr-val-ensMeanErr')).toHaveText('1.02');
    await slider.press('ArrowLeft');
    await expect(w).toHaveAttribute('data-k', '59');
    expect(errors).toEqual([]);
  });

  test('no horizontal overflow at the phone width, and no animation (Lite Mode safe)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    for (const id of ['sc-root', 'sr-root']) {
      const w = page.locator(`[data-testid="${id}"]`);
      await ready(w);
      expect(await wide(page, id), id).toEqual([]);
    }
    const w = sc(page);
    await t(w, 'sc-case-2').click();
    await t(w, 'sc-stage-5').click();
    expect(await wide(page, 'sc-root')).toEqual([]);
    await t(w, 'sc-case-1').click();
    await t(w, 'sc-stage-4').click();
    expect(await wide(page, 'sc-root')).toEqual([]);
    const r = sr(page);
    for (const id of ['sr-line-lin', 'sr-line-quadExact', 'sr-line-persist']) await t(r, id).click();
    expect(await wide(page, 'sr-root')).toEqual([]);
    await t(r, 'sr-view-ensemble').click();
    expect(await wide(page, 'sr-root')).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('widget updates stay within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = sr(page);
    await ready(w);
    await ready(sc(page));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await w.locator('input[type=range]').evaluate((el) => el.setAttribute('data-testid', 'sr-slider'));
    const act = (kind: string, id: string, v?: number) => page.evaluate(async ([k, tid, x]) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      if (k === 'click') el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      else { const inp = el as HTMLInputElement; inp.value = String(x); inp.dispatchEvent(new Event('input', { bubbles: true })); }
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, [kind, id, v] as [string, string, number | undefined]);
    const ds = [
      await act('click', 'sr-eps-0.1'),
      await act('range', 'sr-slider', 45),
      await act('click', 'sr-line-lin'),
      await act('click', 'sr-view-ensemble'),
      await act('click', 'sr-eps-0.001'),
      await act('click', 'sc-case-1'),
      await act('click', 'sc-stage-4'),
      await act('click', 'sc-case-2'),
    ];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P11.10 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P11.10 cells and page', () => {
  test('both cells print what the lesson says (run with python3, after the two-space strip)', () => {
    const cs = cells();
    expect(cs.length).toBe(2);
    for (const c of cs) {
      const out = execFileSync('python3', ['-c', c.code], { encoding: 'utf8' }).trimEnd();
      expect(out).toBe(c.expected.trimEnd());
    }
  });

  test('cell numbers agree with the lesson text', () => {
    const out = execFileSync('python3', ['-c', cells()[1].code], { encoding: 'utf8' });
    expect(out).toContain('one step: 0.0016');
    expect(out).toContain('0.5   0.112 0.053');
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['$1.06\\,\\sigma$ against $0.80\\,\\sigma$']) expect(src).toContain(s);
  });

  test('the second cell with a start error of 0.001 gives the numbers the exercise relies on', () => {
    const c = cells()[1].code.replace('0.1 * noise', '0.001 * noise');
    const out = execFileSync('python3', ['-c', c], { encoding: 'utf8' });
    expect(out).toContain('[5.000e-01 7.800e-02 1.000e-03 1.479e+00]');
    expect(out).toContain('[4.    1.245 0.682 1.531]');
  });

  test('the Code tab snippet prints the quoted saturation level', () => {
    const src = readFileSync(LESSON, 'utf8');
    const tab = src.slice(src.indexOf('<Tab name="Code">'));
    const code = tab.split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
    const quoted = tab.split('```text')[1].split('```')[0].trim();
    const full = cells()[1].code + '\nimport numpy as np\n' + code;
    const out = execFileSync('python3', ['-c', full], { encoding: 'utf8' }).trim().split('\n').pop();
    // the last digit of a 17-digit float can differ between NumPy builds
    expect(Math.abs(Number(out) - Number(quoted)), out).toBeLessThan(1e-12);
    expect(Number(quoted)).toBeGreaterThan(1.4);
    expect(Number(quoted)).toBeLessThan(1.43);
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

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest in every question, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(5);
    let shortest = 0;
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+'(.*)',\s*$/gm)].map((m) => m[1].length);
      expect(opts.length).toBe(4);
      const c = opts[0];
      expect(c).toBeLessThan(Math.max(...opts));
      if (c === Math.min(...opts)) shortest++;
    }
    expect(shortest).toBeLessThan(blocks.length);
    expect([...quiz.matchAll(/explain: '(.*)',$/gm)].map((m) => m[1]).join(' ')).not.toMatch(/\b(first|second|third|fourth|last) (option|choice|answer)\b/i);
  });

  test('every figure of the sources the lesson names is in the lesson, and the video is not mentioned', () => {
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['0.96 Å', '2.8 Å', '1.46 Å', '90.3%', '1380', '97.4%', '1320', '381,000', '421,000', '2.2 million', '736', '84%']) expect(src, s).toContain(s);
    expect(src).not.toMatch(/\bvideo\b/i);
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
    console.log(`P11.10 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
