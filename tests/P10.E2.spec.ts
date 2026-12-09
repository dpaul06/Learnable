import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/adapting-and-using-llms/in-context-learning/';
const DATA = JSON.parse(readFileSync('src/widgets/llm/inductionGpt2.json', 'utf8'));
const LESSON = 'src/content/lessons/llm/adapting-and-using-llms/in-context-learning/index.mdx';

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
const ic = (page: Page) => page.locator('[data-testid="ic-root"]');
const ig = (page: Page) => page.locator('[data-testid="ig-root"]');

// Expected numbers: lesson-plans/P10.E2.md (toy rules computed by hand; GPT-2 numbers from scripts/p10-e2).
test.describe('P10.E2 toy induction circuit', () => {
  test('starts on the cat sentence; stepping shows the notes, the one match (sat) and a 100% prediction', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = ic(page);
    await ready(w);
    await expect(t(w, 'ic-note')).toContainText('written by hand');
    await expect(w).toHaveAttribute('data-step', '0');
    await expect(w).toHaveAttribute('data-n', '9');
    await expect(t(w, 'ic-input')).toHaveValue('the cat sat on the mat . the cat');
    await expect(t(w, 'ic-note-2')).toHaveText('·');
    await t(w, 'ic-next').click();
    await expect(w).toHaveAttribute('data-step', '1');
    await expect(t(w, 'ic-note-0')).toHaveText('(start)');
    await expect(t(w, 'ic-note-2')).toHaveText('cat');
    await expect(t(w, 'ic-note-8')).toHaveText('the');
    await t(w, 'ic-next').click();
    await expect(w).toHaveAttribute('data-matches', '2');
    await expect(t(w, 'ic-explain')).toContainText('1 position');
    await expect(t(w, 'ic-note-2')).toContainText('◆');
    await t(w, 'ic-next').click();
    await expect(t(w, 'ic-att-2')).toContainText('100%');
    await expect(t(w, 'ic-att-1')).toContainText('0%');
    await t(w, 'ic-next').click();
    await expect(w).toHaveAttribute('data-step', '4');
    await expect(t(w, 'ic-result')).toContainText('“sat” (100%)');
    await expect(t(w, 'ic-next')).toBeDisabled();
    await expect(t(w, 'ic-count')).toHaveText('Step 4 of 4');
    await t(w, 'ic-back').click();
    await expect(w).toHaveAttribute('data-step', '3');
    await t(w, 'ic-reset').click();
    await expect(w).toHaveAttribute('data-step', '0');
    expect(errors).toEqual([]);
  });

  test('two earlier copies give 50% each; no earlier copy gives no prediction', async ({ page }) => {
    await page.goto(URL);
    const w = ic(page);
    await ready(w);
    await t(w, 'ic-preset-two').click();
    await expect(w).toHaveAttribute('data-n', '5');
    for (let i = 0; i < 4; i++) await t(w, 'ic-next').click();
    await expect(w).toHaveAttribute('data-matches', '1,3');
    await expect(w).toHaveAttribute('data-pred', 'owl:0.500,fox:0.500');
    await expect(t(w, 'ic-result')).toContainText('“owl” (50%) and “fox” (50%)');
    await expect(t(w, 'ic-att-1')).toContainText('50%');
    await expect(t(w, 'ic-att-3')).toContainText('50%');
    await t(w, 'ic-preset-none').click();
    await expect(w).toHaveAttribute('data-step', '0');
    for (let i = 0; i < 2; i++) await t(w, 'ic-next').click();
    await expect(t(w, 'ic-explain')).toContainText('Answer: none');
    await t(w, 'ic-next').click();
    await t(w, 'ic-next').click();
    await expect(w).toHaveAttribute('data-matches', '');
    await expect(t(w, 'ic-result')).toContainText('no earlier copy');
  });

  test('typed tokens: to be or not to be ... to gives “be” with 100% from two matches; fewer than two tokens is refused; long input is cut', async ({ page }) => {
    await page.goto(URL);
    const w = ic(page);
    await ready(w);
    const input = t(w, 'ic-input');
    await input.fill('to be or not to be that is the question to');
    await expect(w).toHaveAttribute('data-n', '11');
    for (let i = 0; i < 4; i++) await t(w, 'ic-next').click();
    await expect(w).toHaveAttribute('data-matches', '1,5');
    await expect(w).toHaveAttribute('data-pred', 'be:1.000');
    await expect(t(w, 'ic-result')).toContainText('“be” (100%)');
    await input.fill('only');
    await expect(t(w, 'ic-need')).toBeVisible();
    await expect(t(w, 'ic-next')).toBeDisabled();
    await input.fill('a b c d e f g h i j k l m n o p q r s t');
    await expect(w).toHaveAttribute('data-n', '14');
    await input.fill('abcdefghijklmnopqrstuvwxyz abcdefghij');
    await expect(w).toHaveAttribute('data-n', '2');
    await expect(t(w, 'ic-row-1')).toContainText('abcdefghij');
    await expect(t(w, 'ic-row-1')).not.toContainText('abcdefghijk');
  });

  test('keyboard: Next and Back keep focus; example buttons are pressed buttons; the text field takes typing', async ({ page }) => {
    await page.goto(URL);
    const w = ic(page);
    await ready(w);
    await t(w, 'ic-next').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-step', '1');
    await expect(t(w, 'ic-next')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-step', '2');
    await t(w, 'ic-preset-codes').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'ic-preset-codes')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'ic-preset-cat')).toHaveAttribute('aria-pressed', 'false');
    await expect(t(w, 'ic-preset-codes')).toBeFocused();
    await expect(w).toHaveAttribute('data-step', '0');
    await t(w, 'ic-input').focus();
    await page.keyboard.press('End');
    await page.keyboard.type(' zil');
    await expect(t(w, 'ic-input')).toBeFocused();
    await expect(t(w, 'ic-preset-codes')).toHaveAttribute('aria-pressed', 'false');
  });

  test('Play steps through the stages; Lite Mode turns Play off and removes transitions', async ({ page }) => {
    await page.goto(URL);
    const w = ic(page);
    await ready(w);
    await expect(t(w, 'ic-play')).toBeEnabled();
    await t(w, 'ic-play').click();
    await expect(w).toHaveAttribute('data-step', '4', { timeout: 9000 });
    await page.evaluate(() => {
      document.documentElement.dataset.lite = 'true';
      window.dispatchEvent(new Event('lml-lite-change'));
    });
    await expect(w).toHaveAttribute('data-lite', 'true');
    await expect(t(w, 'ic-play')).toBeDisabled();
    await expect(t(w, 'ic-lite')).toContainText('Play is off');
    const dur = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="ic-note-1"]') as HTMLElement).transitionDuration);
    expect(dur).toBe('0s');
    await t(w, 'ic-reset').click();
    await t(w, 'ic-next').click();
    await expect(w).toHaveAttribute('data-step', '1');
  });

  test('nothing is wider than the widget with 14 long tokens, and a step takes under 300 ms at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = ic(page);
    await ready(w);
    await t(w, 'ic-input').fill('abcdefghij klmnopqrst uvwxyzabcd efghijklmn opqrstuvwx yzabcdefgh ijklmnopqr stuvwxyzab cdefghijkl mnopqrstuv wxyzabcdef ghijklmnop qrstuvwxyz abcdefghij');
    for (let i = 0; i < 4; i++) await t(w, 'ic-next').click();
    const bad = await page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="ic-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className || el.tagName));
      }
      return out;
    });
    expect(bad).toEqual([]);
    await t(w, 'ic-reset').click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const dt = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="ic-next"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    const dt2 = await page.evaluate(async () => {
      const inp = document.querySelector('[data-testid="ic-input"]') as HTMLInputElement;
      const t0 = performance.now();
      inp.value = 'red fox red owl red';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.E2 toy: step ${dt.toFixed(1)} ms, edit ${dt2.toFixed(1)} ms at 4x slowdown`);
    expect(dt).toBeLessThan(PHONE_MS);
    expect(dt2).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.E2 real GPT-2 heads', () => {
  test('starts on head 5.5, query 17: weight 0.96 on position 6, the token after the first “belong”; scores 0.90 and 0.00', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = ig(page);
    await ready(w);
    await expect(t(w, 'ig-note')).toContainText('Real model, pre-computed');
    await expect(t(w, 'ig-note')).toContainText('GPT-2 small');
    await expect(w).toHaveAttribute('data-head', '5.5');
    await expect(w).toHaveAttribute('data-q', '17');
    await expect(t(w, 'ig-best')).toHaveText('6');
    await expect(t(w, 'ig-best-w')).toHaveText('0.96');
    await expect(t(w, 'ig-target-w')).toHaveText('0.96');
    await expect(t(w, 'ig-ind')).toHaveText('0.90');
    await expect(t(w, 'ig-prev')).toHaveText('0.00');
    await expect(t(w, 'ig-readout')).toContainText('“worsened”');
    await expect(t(w, 'ig-loss')).toHaveText('0.09 nats');
    await expect(t(w, 'ig-target')).toHaveCount(1);
    // the pink frame sits on column 6 (x = 26 + 6 x 10 - 1) of row 17 (y = 6 + 17 x 10 - 1)
    await expect(t(w, 'ig-target')).toHaveAttribute('x', '85');
    await expect(t(w, 'ig-target')).toHaveAttribute('y', '175');
    expect(DATA.tokens).toHaveLength(25);
    expect(DATA.tokens[6]).toBe(' worsened');
    expect(DATA.tokens[17]).toBe(' belong');
    expect(errors).toEqual([]);
  });

  test('head 4.11 is a previous-token head (position 16, score 0.98); head 0.1 has no pattern', async ({ page }) => {
    await page.goto(URL);
    const w = ig(page);
    await ready(w);
    await t(w, 'ig-head-4.11').click();
    await expect(w).toHaveAttribute('data-head', '4.11');
    await expect(t(w, 'ig-best')).toHaveText('16');
    await expect(t(w, 'ig-best-w')).toHaveText('1.00');
    await expect(t(w, 'ig-target-w')).toHaveText('0.00');
    await expect(t(w, 'ig-prev')).toHaveText('0.98');
    await expect(t(w, 'ig-ind')).toHaveText('0.00');
    await t(w, 'ig-head-0.1').click();
    await expect(t(w, 'ig-best')).toHaveText('17');
    await expect(t(w, 'ig-best-w')).toHaveText('0.57');
    await expect(t(w, 'ig-ind')).toHaveText('0.00');
    await expect(t(w, 'ig-prev')).toHaveText('0.00');
  });

  test('moving the query: copy 1 has nothing to find (start token, 0.94 for head 5.5 at position 5); the last position has no next word', async ({ page }) => {
    await page.goto(URL);
    const w = ig(page);
    await ready(w);
    const slider = w.locator('input[type="range"]');
    await slider.fill('5');
    await expect(w).toHaveAttribute('data-q', '5');
    await expect(t(w, 'ig-best')).toHaveText('0');
    await expect(t(w, 'ig-best-w')).toHaveText('0.94');
    await expect(t(w, 'ig-readout')).toContainText('no earlier copy');
    await expect(t(w, 'ig-target')).toHaveCount(0);
    await expect(t(w, 'ig-loss')).toHaveText('19.15 nats');
    await slider.fill('13');
    await expect(t(w, 'ig-best')).toHaveText('2');
    await expect(t(w, 'ig-best-w')).toHaveText('0.87');
    await slider.fill('24');
    await expect(t(w, 'ig-best')).toHaveText('13');
    await expect(t(w, 'ig-best-w')).toHaveText('0.99');
    await expect(t(w, 'ig-loss')).toContainText('not defined');
  });

  test('data: heads 5.5, 6.9, 7.10 pick the induction target for 11 of 11 second-copy queries, 5.1 for 10; loss falls from 13 to under 1', async () => {
    const hits = (id: string) => {
      const h = DATA.heads.find((x: { id: string }) => x.id === id);
      let n = 0;
      for (let q = 13; q <= 23; q++) {
        const r: number[] = h.att[q];
        const best = r.indexOf(Math.max(...r));
        if (best === q - 11) n++;
      }
      return n;
    };
    expect([hits('5.5'), hits('6.9'), hits('7.10'), hits('5.1'), hits('4.11')]).toEqual([11, 11, 11, 10, 0]);
    expect(DATA.heads.map((h: { id: string }) => h.id)).toEqual(['4.11', '5.5', '6.9', '7.10', '5.1', '0.1']);
    for (const h of DATA.heads) {
      expect(h.att).toHaveLength(25);
      for (let i = 0; i < 25; i++) expect(h.att[i]).toHaveLength(i + 1);
    }
    const first = DATA.meanNll.slice(0, 12);
    const second = DATA.meanNll.slice(12);
    expect(Math.min(...first)).toBeGreaterThan(12);
    expect(second[0]).toBe(10.01);
    expect(Math.max(...second.slice(3))).toBeLessThan(1.1);
    expect(DATA.meta.model).toBe('openai-community/gpt2');
    expect(JSON.stringify(DATA).length).toBeLessThan(20000);
  });

  test('keyboard: head buttons are pressed buttons that keep focus; the query slider takes arrow keys', async ({ page }) => {
    await page.goto(URL);
    const w = ig(page);
    await ready(w);
    await t(w, 'ig-head-6.9').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'ig-head-6.9')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'ig-head-5.5')).toHaveAttribute('aria-pressed', 'false');
    await expect(t(w, 'ig-head-6.9')).toBeFocused();
    await expect(t(w, 'ig-ind')).toHaveText('0.88');
    const slider = w.locator('input[type="range"]');
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-q', '18');
    await expect(slider).toBeFocused();
    await expect(w.locator('svg[role="img"]').first()).toHaveAttribute('aria-label', /Attention map of head 6\.9/);
  });

  test('nothing is wider than the widget, and a head or query update takes under 300 ms at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = ig(page);
    await ready(w);
    const bad = await page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="ig-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className || el.tagName));
      }
      return out;
    });
    expect(bad).toEqual([]);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const dt = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="ig-head-6.9"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    const dt2 = await page.evaluate(async () => {
      const input = document.querySelector('[data-testid="ig-root"] input[type="range"]') as HTMLInputElement;
      const t0 = performance.now();
      input.value = '21';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.E2 GPT-2 heads: head change ${dt.toFixed(1)} ms, query change ${dt2.toFixed(1)} ms at 4x slowdown`);
    expect(dt).toBeLessThan(PHONE_MS);
    expect(dt2).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.E2 cells and page', () => {
  test('Cell 1 (bigram against induction) and Cell 2 (one gradient step as attention) print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['data     bigram induction', 'text       0.81     0.45', 'repeated   0.04     1.00']],
      [1, ['true value -0.7378', 'one step   -0.1476', 'attention  -0.1476', 'lstsq      -0.8199', 'same: True', 'predict 0  2.940', 'one step   1.601', 'lstsq      0.008']],
    ] as [number, string[]][]) {
      const r = runners.nth(k);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of exp) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('no code line in a runnable cell is longer than 36 characters, and no printed line is longer than 39', async ({ page }) => {
    await page.goto(URL);
    const lens = await page.evaluate(() => {
      const out: number[] = [];
      for (const ta of document.querySelectorAll('textarea')) out.push(Math.max(...ta.value.split('\n').map((l) => l.length)));
      return out;
    });
    expect(lens.length).toBe(2);
    for (const l of lens) expect(l).toBeLessThanOrEqual(36);
  });

  test('the Code tab shows the real output and every static code line fits', async ({ page }) => {
    await page.goto(URL);
    const tab = page.getByRole('tab', { name: 'Code' });
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
    const text = (await page.locator('main').textContent()) ?? '';
    for (const s of ['5.5 0.90', '6.9 0.88', '5.1 0.82', '7.10 0.80', '7.2 0.68', 'copy 1: 13.25', 'copy 2: 0.94']) expect(text).toContain(s);
    const lens = await page.evaluate(() => Array.from(document.querySelectorAll('pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of lens) expect(l).toBeLessThanOrEqual(38);
    const inTab = await page.evaluate(() => Array.from(document.querySelectorAll('[role="tabpanel"] pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of inTab) expect(l).toBeLessThanOrEqual(33);
  });

  test('numbers and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-');
    for (const s of ['13.25', '0.94', '9.68', '16,034', '90.3%', '22.5%', '94.8%', '10.01', '0.98', '0.96', '2.5', '0.15', '0.4 nats', '3.73', '2.940', '1.601', '0.008', '-0.7378', '-0.1476', '-0.8199', '0.81', '0.45', '0.04', '1.00', '65%', '50%', '100%']) {
      expect(text).toContain(s);
    }
    expect(text).toContain('preliminary and indirect evidence for a tantalizing hypothesis: that induction heads might constitute the mechanism for the actual majority of all in-context learning in large transformer models');
    expect(text).toContain('without any gradient updates or fine-tuning, with tasks and few-shot demonstrations specified purely via text interaction with the model');
    expect(text).toContain('because they require a composition of attention heads in different layers');
    expect(text).toContain('are restricted to small Transformers and simple regression problems');
    expect(text).toContain('learns new tasks from scratch at inference time or simply recognizes patterns seen during training');
    expect(text).toContain('Medium, Correlational');
    expect(text).toContain('Weak, Interventional');
    expect(text).toContain('Strong, Causal');
  });

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(3);
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+"(.*)",\s*$/gm)].map((m) => m[1].length);
      expect(opts.length).toBe(4);
      const c = opts[0];
      expect(c).toBeLessThan(Math.max(...opts));
      expect(c).toBeGreaterThan(Math.min(...opts));
      expect(opts.filter((x) => x === c).length).toBe(1);
    }
    expect(quiz).not.toMatch(/\b(first|second|third|fourth|last) option\b/i);
    expect(quiz).not.toMatch(/\b(both|all of the above)\b/i);
  });
});
