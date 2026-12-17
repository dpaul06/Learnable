import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { PHONE_MS } from './phone-budget';
import { ROWS, PASSES, CLAIMS, EVIDENCE, mean, sd, se, ci95, gap } from '../src/widgets/engineering/miniPaper';

const URL = '/engineering/how-to-read-a-research-paper/';
const LESSON = 'src/content/lessons/engineering/how-to-read-a-research-paper/index.mdx';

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
const ap = (page: Page) => page.locator('[data-testid="ap-root"]');
const cc = (page: Page) => page.locator('[data-testid="cc-root"]');
const wide = async (page: Page, rootId: string) => (await wideRaw(page, rootId)).filter((x) => !x.startsWith('text overflow: yl')); // rotated SVG axis label: measured wrongly by scrollWidth
const wideRaw = (page: Page, rootId: string) => page.evaluate((rid) => {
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
const r = (x: number, d: number) => +x.toFixed(d);

test.describe('P12.8 numbers', () => {
  test('the numbers of the made-up paper and of the text', () => {
    const [plain, skip, grs] = ROWS.map((x) => x.seeds);
    expect(ROWS.map((x) => `${mean(x.seeds).toFixed(1)} ${sd(x.seeds).toFixed(1)}`)).toEqual(['81.2 0.6', '82.0 0.7', '82.9 0.8']);
    expect(r(se(grs), 2)).toBe(0.46);
    expect(r(ci95(grs), 2)).toBe(1.99);
    expect(r(4.303 / Math.sqrt(3), 2)).toBe(2.48);
    const g1 = gap(grs, plain), g2 = gap(grs, skip);
    expect([r(g1.d, 1), r(g1.lo, 1), r(g1.hi, 1)]).toEqual([1.7, 0.1, 3.3]);
    expect([r(g2.d, 1), r(g2.lo, 1), r(g2.hi, 1)]).toEqual([0.9, -0.8, 2.6]);
    expect(r(g2.se, 3)).toBe(0.614);
    expect(r(1.7 * 0 + 2.776 * g2.se, 2)).toBe(1.70);
    expect([r(82.9 - 80, 1), r(81.2 - 80, 1), r((82.9 - 80) / (81.2 - 80), 1)]).toEqual([2.9, 1.2, 2.4]);
    expect(r((82.9 - 81.2) / 81.2, 2)).toBe(0.02);
    expect(330 - 310).toBe(20);
    // population standard deviation of GRS, quoted as 0.65 in the Math tab
    const m = mean(grs);
    expect(r(Math.sqrt(grs.reduce((s, v) => s + (v - m) ** 2, 0) / 3), 2)).toBe(0.65);
    // worked equation
    const gate = 1 / (1 + Math.exp(-2.5));
    expect([r(gate, 3), r(1 + gate * 2.5, 2)]).toEqual([0.924, 3.31]);
    // best of six
    expect(r(1.2676 * 0.462, 2)).toBe(0.59);
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['$\\sigma(2.5)=0.924$', '=(2,\\,3.31)$', '$0.46$ and the 95% interval is $\\pm 2.0$', '$-0.8$ to $2.6$', '$0.1$ to $3.3$', '$1.27\\times0.46\\approx0.6$', '$1.2676$', '$0.65$ rather than $0.8$', '$0.9\\pm1.70$', 'ratio of $2.4$']) expect(src, s).toContain(s);
  });

  test('the notes quote the same numbers, and every note points at something in the paper', () => {
    expect(PASSES.map((p) => p.notes.length)).toEqual([5, 7, 6]);
    const all = PASSES.flatMap((p) => p.notes).map((n) => n.see).join(' ');
    for (const s of ['0.46', '\u22120.8 to 2.6', '0.1 to 3.3', '2.4 times', '2.48 times', '330 \u2212 310 = 20', 'u\u22a4x = 1.25', '\u03c3(2.5) = 0.924', '(2, 3.31)']) expect(all, s).toContain(s);
    expect(CLAIMS.map((c) => c.best)).toEqual(['plain', 'skip', 'params', 'none', 'none']);
    expect(CLAIMS.every((c) => EVIDENCE.some((e) => e.id === c.best))).toBe(true);
  });
});

test.describe('P12.8 annotated paper', () => {
  test('passes, notes, reveal, next and the axis toggle', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = ap(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-pass', '1');
    await expect(t(w, 'ap-goal')).toContainText('about 5 to 10 minutes');
    await expect(w.locator('[data-testid^="ap-chip-"]')).toHaveCount(5);
    await expect(t(w, 'ap-ask')).toContainText('Category');
    await expect(t(w, 'ap-see')).toHaveCount(0);
    // faded parts in pass 1: the equation, the table, the figure
    await expect(w.locator('.p-eq.dim')).toHaveCount(1);
    await expect(w.locator('.p-tab.dim')).toHaveCount(1);
    await t(w, 'ap-show').click();
    await expect(t(w, 'ap-show')).toHaveAttribute('aria-expanded', 'true');
    await expect(t(w, 'ap-see')).toContainText('method paper');
    await t(w, 'ap-chip-1').click();
    await expect(t(w, 'ap-see')).toHaveCount(0);
    await expect(w.locator('.seg.act')).toHaveCount(5); // the five claims (the abstract block itself is outlined too)
    await t(w, 'ap-pass-2').click();
    await expect(w).toHaveAttribute('data-pass', '2');
    await expect(t(w, 'ap-goal')).toContainText('up to an hour');
    await expect(w.locator('[data-testid^="ap-chip-"]')).toHaveCount(7);
    await t(w, 'ap-chip-5').click();
    await expect(t(w, 'ap-ask')).toContainText('Where does the y-axis start?');
    await t(w, 'ap-show').click();
    await expect(t(w, 'ap-see')).toContainText('At 80');
    const heights = () => w.locator('rect.bar').evaluateAll((els) => els.map((e) => +(e.getAttribute('height') ?? 0)));
    const h1 = await heights();
    expect(+(h1[2] / h1[0]).toFixed(1)).toBe(2.4);
    await t(w, 'ap-zero').click();
    await expect(w).toHaveAttribute('data-zero', 'true');
    await expect(t(w, 'ap-zero')).toHaveAttribute('aria-pressed', 'true');
    const h2 = await heights();
    expect(+(h2[2] / h2[0]).toFixed(2)).toBe(1.02);
    await t(w, 'ap-pass-3').click();
    await expect(w.locator('[data-testid^="ap-chip-"]')).toHaveCount(6);
    await expect(t(w, 'ap-ask')).toContainText('Find its definition');
    await expect(w.locator('.seg.act[data-seg="eq-lambda"]')).toHaveCount(1);
    await expect(w.locator('.seg.act[data-seg="setup-lambda"]')).toHaveCount(1);
    await expect(w.locator('.dim')).toHaveCount(0);
    for (let i = 0; i < 5; i++) await t(w, 'ap-next').click();
    await expect(w).toHaveAttribute('data-note', 'p3-claims');
    await t(w, 'ap-next').click();
    await expect(w).toHaveAttribute('data-note', 'p3-sym');
    expect(errors).toEqual([]);
  });

  test('keyboard: buttons work with Enter and Space and focus stays on the control', async ({ page }) => {
    await page.goto(URL);
    const w = ap(page);
    await ready(w);
    await t(w, 'ap-pass-2').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-pass', '2');
    await expect(t(w, 'ap-pass-2')).toBeFocused();
    await t(w, 'ap-chip-3').focus();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-note', 'p2-bold');
    await expect(t(w, 'ap-chip-3')).toBeFocused();
    await t(w, 'ap-show').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'ap-show')).toBeFocused();
    await expect(t(w, 'ap-see')).toContainText('GRS is 0.9 above Skip');
    await t(w, 'ap-next').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'ap-next')).toBeFocused();
    await expect(w).toHaveAttribute('data-note', 'p2-params');
  });

  test('every note of every pass can be opened and its text fits the box', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = ap(page);
    await ready(w);
    for (const p of PASSES) {
      await t(w, `ap-pass-${p.id}`).click();
      for (let i = 0; i < p.notes.length; i++) {
        await t(w, `ap-chip-${i}`).click();
        await t(w, 'ap-show').click();
        await expect(t(w, 'ap-see')).toContainText(p.notes[i].see.slice(0, 20));
        expect(await wide(page, 'ap-root'), `${p.id}/${i}`).toEqual([]);
      }
    }
    await t(w, 'ap-pass-2').click();
    await t(w, 'ap-zero').click();
    expect(await wide(page, 'ap-root')).toEqual([]);
  });
});

test.describe('P12.8 claim checker', () => {
  test('the best match, a wrong pick and the verdicts', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = cc(page);
    await ready(w);
    await expect(t(w, 'cc-claim')).toContainText('1.7 points');
    await expect(t(w, 'cc-feedback')).toHaveCount(0);
    await t(w, 'cc-opt-fig').click();
    await expect(t(w, 'cc-feedback')).toContainText('Not the best match. The best match is: Table 1: Plain against GRS.');
    await expect(t(w, 'cc-feedback')).toContainText('Supported, with caveats');
    await t(w, 'cc-opt-plain').click();
    await expect(t(w, 'cc-feedback')).toContainText('Best match.');
    await expect(t(w, 'cc-feedback')).toContainText('0.1 to 3.3');
    await t(w, 'cc-chip-1').click();
    await t(w, 'cc-opt-skip').click();
    await expect(t(w, 'cc-feedback')).toContainText('Not shown by its evidence');
    await expect(t(w, 'cc-feedback')).toContainText('\u22120.8 to 2.6');
    await t(w, 'cc-chip-2').click();
    await t(w, 'cc-opt-params').click();
    await expect(t(w, 'cc-feedback')).toContainText('Supported.');
    await t(w, 'cc-chip-3').click();
    await t(w, 'cc-opt-none').click();
    await expect(t(w, 'cc-feedback')).toContainText('No evidence');
    await t(w, 'cc-chip-4').click();
    await t(w, 'cc-opt-none').click();
    await expect(t(w, 'cc-total')).toContainText('5 of 5 claims checked, 5 matched');
    await expect(w).toHaveAttribute('data-matched', '5');
    expect(errors).toEqual([]);
  });

  test('keyboard works and focus stays on the option', async ({ page }) => {
    await page.goto(URL);
    const w = cc(page);
    await ready(w);
    await t(w, 'cc-opt-none').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'cc-opt-none')).toBeFocused();
    await expect(t(w, 'cc-opt-none')).toHaveAttribute('aria-pressed', 'true');
  });

  test('no horizontal overflow at 360 px, touch targets, no animation, throttled updates', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = cc(page);
    await ready(w);
    for (let i = 0; i < 5; i++) {
      await t(w, `cc-chip-${i}`).click();
      await t(w, 'cc-opt-none').click();
      expect(await wide(page, 'cc-root'), `claim ${i}`).toEqual([]);
    }
    const a = ap(page);
    await ready(a);
    expect(await wide(page, 'ap-root')).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    for (const id of ['ap-pass-1', 'ap-chip-0', 'ap-show', 'ap-next', 'cc-chip-0', 'cc-opt-plain']) {
      const b = await page.locator(`[data-testid="${id}"]`).boundingBox();
      expect(b!.height, id).toBeGreaterThanOrEqual(43.5);
      expect(b!.width, id).toBeGreaterThanOrEqual(43.5);
    }
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const act = (id: string) => page.evaluate(async (tid) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const ds = [await act('ap-pass-2'), await act('ap-chip-5'), await act('ap-show'), await act('ap-zero'), await act('ap-next'), await act('ap-pass-3'), await act('cc-chip-1'), await act('cc-opt-skip'), await act('cc-opt-plain')];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P12.8 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });

  test('Lite Mode: no transitions or animations in the widgets', async ({ page }) => {
    await page.goto(URL);
    await page.evaluate(() => document.documentElement.setAttribute('data-lite', 'true'));
    await ready(ap(page));
    await t(ap(page), 'ap-pass-2').click();
    await t(ap(page), 'ap-zero').click();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});

test.describe('P12.8 cells and page', () => {
  test('both cells print what the lesson says (run with python3, after the two-space strip)', () => {
    const cs = cells();
    expect(cs.length).toBe(2);
    for (const c of cs) {
      const out = execFileSync('python3', ['-c', c.code], { encoding: 'utf8', cwd: '/tmp' }).trimEnd();
      expect(out).toBe(c.expected.trimEnd());
    }
  });

  test('the Code tab prints the quoted value', () => {
    const src = readFileSync(LESSON, 'utf8');
    const tab = src.slice(src.indexOf('<Tab name="Code">'));
    const code = tab.split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
    const quoted = tab.split('```text')[1].split('```')[0].trim();
    expect(execFileSync('python3', ['-c', code], { encoding: 'utf8' }).trim()).toBe(quoted);
  });

  test('static code blocks stay within 38 characters, cell lines within 36, printed lines under 40', async ({ page }) => {
    const src = readFileSync(LESSON, 'utf8');
    const outside = src.replace(/<Depth>[\s\S]*?<\/Depth>/, '').replace(/<CodeRunner[\s\S]*?\/>/g, '');
    for (const blk of outside.split('```').filter((_, i) => i % 2 === 1)) for (const l of blk.split('\n')) expect(l.length, l).toBeLessThanOrEqual(38);
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(2);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
    for (const blk of src.split('expected={`').slice(1)) for (const l of blk.split('`}')[0].split('\n')) expect(l.length, l).toBeLessThan(40);
  });

  test('quiz options: the correct option is neither the longest nor the shortest in every question; no position words', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(5);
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

  test('sources named in the lesson are in it, and prices and endorsements are not', () => {
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['Keshav', 'five Cs', 'virtually re-implement', 'Lipton and Steinhardt', 'arXiv 1807.03341', 'NeurIPS Paper Checklist', '16 questions', '2026-12-17', 'not peer-reviewed by arXiv', 'not a peer-review process', 'P1.A4', 'P1.D13', 'P3.A4', 'P3.A11', 'P10.G1', 'P12.3']) expect(src, s).toContain(s);
    expect(src).not.toMatch(/pricing|free tier|\bprice|\bbest tool/i);
  });

  test('page: no first person in the lesson text, no sideways scrolling, height within the limit', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const text = await page.evaluate(() => {
      const m = document.querySelector('main')!.cloneNode(true) as HTMLElement;
      m.querySelectorAll('.widget, figure').forEach((e) => e.remove()); // the invented paper may say "we"
      return m.innerText.replace('“We set λ = 2 in all runs.”', ''); // a quotation from the invented paper
    });
    expect(text).not.toMatch(/\bI (checked|ran|measured|tried)\b|\bmy run\b|\bwe\b/i);
    const over = await page.evaluate(() => {
      const out: string[] = [];
      const vw = document.documentElement.clientWidth;
      for (const el of document.querySelectorAll<HTMLElement>('main table, main pre, main .runner')) {
        const rr = el.getBoundingClientRect();
        if (rr.right > vw + 0.5 || el.scrollWidth > el.clientWidth + 1) out.push(el.tagName + ' ' + el.className + ' ' + Math.round(rr.right) + ' ' + el.scrollWidth + '/' + el.clientWidth);
      }
      return out;
    });
    expect(over).toEqual([]);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log(`P12.8 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
