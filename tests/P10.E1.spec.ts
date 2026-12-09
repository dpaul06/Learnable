import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/adapting-and-using-llms/prompting-techniques/';
const DATA = JSON.parse(readFileSync('src/widgets/llm/promptPlaygroundData.json', 'utf8'));
const LESSON = 'src/content/lessons/llm/adapting-and-using-llms/prompting-techniques/index.mdx';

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
const pp = (page: Page) => page.locator('[data-testid="pp-root"]');
const pm = (page: Page) => page.locator('[data-testid="pm-root"]');

// Expected numbers: lesson-plans/P10.E1.md (recomputed from the raw outputs of SmolLM2-360M-Instruct).
async function set(w: Locator, opts: { instr?: number; ex?: string; fmt?: number; con?: number; reason?: string }) {
  if (opts.instr !== undefined) await t(w, `pp-instr-${opts.instr}`).click();
  if (opts.ex !== undefined) await t(w, `pp-ex-${opts.ex}`).click();
  if (opts.fmt !== undefined) await t(w, `pp-fmt-${opts.fmt}`).click();
  if (opts.con !== undefined) await t(w, `pp-con-${opts.con}`).click();
  if (opts.reason !== undefined) await t(w, `pp-reason-${opts.reason}`).click();
}
async function outputs(w: Locator, n: number) {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    await t(w, `pp-chip-${i}`).click();
    out.push((await t(w, 'pp-output').innerText()).trim());
  }
  return out;
}
const right = (key: string, task = 'sent') => DATA.tasks[task].configs[key].k.split('1').length - 1;

test.describe('P10.E1 prompt playground', () => {
  test('starts on the reviews task with the plain prompt: 8 of 16, range 0% to 100%', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await expect(t(w, 'pp-note')).toContainText('Pre-computed');
    await expect(t(w, 'pp-note')).toContainText('SmolLM2-360M-Instruct');
    await expect(t(w, 'pp-note')).toContainText('default system message');
    await expect(w).toHaveAttribute('data-task', 'sent');
    await expect(w).toHaveAttribute('data-key', 'i0e0f0c0');
    await expect(t(w, 'pp-score')).toHaveText('8 of 16 (50%)');
    await expect(t(w, 'pp-ci')).toHaveText('28% to 72%');
    await expect(t(w, 'pp-plain')).toHaveText('8 of 16 (50%)');
    await expect(t(w, 'pp-range')).toHaveText('0% to 100%');
    expect(Object.keys(DATA.tasks.sent.configs)).toHaveLength(40);
    expect(Object.keys(DATA.tasks.json.configs)).toHaveLength(24);
    expect(Object.keys(DATA.tasks.math.configs)).toHaveLength(16);
    expect(DATA.meta.model).toBe('HuggingFaceTB/SmolLM2-360M-Instruct');
    expect(errors).toEqual([]);
  });

  test('reviews: instruction only 10, format request only 16; examples alone give 1, 0 and 0 because replies repeat the prompt', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await set(w, { instr: 1 });
    await expect(t(w, 'pp-score')).toHaveText('10 of 16 (63%)');
    await set(w, { instr: 0, fmt: 1 });
    await expect(t(w, 'pp-score')).toHaveText('16 of 16 (100%)');
    await set(w, { fmt: 0, ex: '1' });
    await expect(t(w, 'pp-score')).toHaveText('1 of 16 (6%)');
    await set(w, { ex: '3a' });
    await expect(t(w, 'pp-score')).toHaveText('0 of 16 (0%)');
    await set(w, { ex: '3b' });
    await expect(t(w, 'pp-score')).toHaveText('0 of 16 (0%)');
    const outs = await outputs(w, 16);
    expect(outs.filter((o) => o.startsWith('Review:') || o.startsWith('Sentiment:')).length).toBe(16);
    await expect(t(w, 'pp-verdict')).toContainText('wrong');
  });

  test('reviews: with the instruction and the mask, orders A and B split 12 to 8, and B says negative every time; the format request removes it', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await set(w, { instr: 1, con: 1, ex: '3a' });
    await expect(t(w, 'pp-score')).toHaveText('12 of 16 (75%)');
    await expect(t(w, 'pp-order-note')).toContainText('positive, negative, negative');
    await set(w, { ex: '3b' });
    await expect(t(w, 'pp-score')).toHaveText('8 of 16 (50%)');
    await expect(t(w, 'pp-order-note')).toContainText('negative, negative, positive');
    const outs = await outputs(w, 16);
    expect(outs.every((o) => o === 'negative')).toBe(true);
    await expect(t(w, 'pp-con-note')).toContainText('only the words positive or negative');
    await set(w, { fmt: 1 });
    await expect(t(w, 'pp-score')).toHaveText('15 of 16 (94%)');
    await set(w, { ex: '3a' });
    await expect(t(w, 'pp-score')).toHaveText('15 of 16 (94%)');
    // the paired counts of the sign test in the lesson: 7 only A, 3 only B, 5 both, 1 neither
    const a = DATA.tasks.sent.configs['i1e3af0c1'].k as string;
    const b = DATA.tasks.sent.configs['i1e3bf0c1'].k as string;
    const cnt = (f: (x: string, y: string) => boolean) => [...a].filter((x, i) => f(x, b[i])).length;
    expect([cnt((x, y) => x > y), cnt((x, y) => x < y), cnt((x, y) => x === '1' && y === '1'), cnt((x, y) => x === '0' && y === '0')]).toEqual([7, 3, 5, 1]);
  });

  test('reviews: with the mask on and no instruction, three examples give 8 of 16 and every label is positive; without the mask 0 of 16', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await set(w, { ex: '3a', con: 1 });
    await expect(t(w, 'pp-score')).toHaveText('8 of 16 (50%)');
    const outs = await outputs(w, 16);
    expect(outs.every((o) => o === 'positive')).toBe(true);
    await set(w, { con: 0 });
    await expect(t(w, 'pp-score')).toHaveText('0 of 16 (0%)');
    expect(right('i0e3af0c0')).toBe(0);
  });

  test('JSON: plain 0 of 12 with 10 valid; mask alone and format request alone 12 of 12; instruction alone 9', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await t(w, 'pp-task-json').click();
    await expect(w).toHaveAttribute('data-task', 'json');
    await expect(t(w, 'pp-score')).toHaveText('0 of 12 (0%)');
    await expect(t(w, 'pp-valid')).toHaveText('10 of 12 (83%)');
    await expect(t(w, 'pp-range')).toHaveText('0% to 100%');
    await set(w, { con: 1 });
    await expect(t(w, 'pp-score')).toHaveText('12 of 12 (100%)');
    await expect(t(w, 'pp-valid')).toHaveText('12 of 12 (100%)');
    await expect(t(w, 'pp-ci')).toHaveText('76% to 100%');
    await set(w, { con: 0, fmt: 1 });
    await expect(t(w, 'pp-score')).toHaveText('12 of 12 (100%)');
    await set(w, { fmt: 0, instr: 1 });
    await expect(t(w, 'pp-score')).toHaveText('9 of 12 (75%)');
  });

  test('JSON: with the instruction and three examples, 12 without the mask and 9 with it; the 3 wrong replies repeat Hugo Martin', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await t(w, 'pp-task-json').click();
    await set(w, { instr: 1, ex: '3' });
    await expect(t(w, 'pp-score')).toHaveText('12 of 12 (100%)');
    await set(w, { con: 1 });
    await expect(t(w, 'pp-score')).toHaveText('9 of 12 (75%)');
    await expect(t(w, 'pp-valid')).toHaveText('12 of 12 (100%)');
    await expect(t(w, 'pp-con-note')).toContainText('letters');
    const outs = await outputs(w, 12);
    expect(outs.filter((o) => o.includes('Hugo Martin')).length).toBe(3);
    for (const k of Object.keys(DATA.tasks.json.configs)) {
      if (k.endsWith('c1')) expect(DATA.tasks.json.configs[k].v).toBe('111111111111');
    }
  });

  test('word problems: plain 3 of 12; worked steps in three examples 7 and 6; the phrase at most 3; the best setting is 7 of 12', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await t(w, 'pp-task-math').click();
    await expect(w).toHaveAttribute('data-task', 'math');
    await expect(t(w, 'pp-range')).toHaveText('0% to 58%');
    await expect(t(w, 'pp-reason-steps')).toBeDisabled();
    await expect(t(w, 'pp-score')).toHaveText('3 of 12 (25%)');
    await set(w, { ex: '3' });
    await t(w, 'pp-reason-steps').click();
    await expect(t(w, 'pp-score')).toHaveText('7 of 12 (58%)');
    await set(w, { instr: 1 });
    await expect(t(w, 'pp-score')).toHaveText('6 of 12 (50%)');
    await t(w, 'pp-reason-none').click();
    await expect(t(w, 'pp-score')).toHaveText('0 of 12 (0%)');
    await t(w, 'pp-reason-phrase').click();
    await expect(t(w, 'pp-score')).toHaveText('1 of 12 (8%)');
    const phrase = Object.entries(DATA.tasks.math.configs).filter(([k]) => k.endsWith('rphrase')).map(([k]) => right(k, 'math'));
    expect(Math.max(...phrase)).toBe(3);
    expect(Math.min(...phrase)).toBe(1);
    await expect(t(w, 'pp-fmt-0')).toHaveCount(0);
    await expect(t(w, 'pp-con-0')).toHaveCount(0);
  });

  test('the prompt shows labelled blocks with the chosen item; choosing an item changes prompt, output and verdict', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await set(w, { instr: 1, ex: '1', fmt: 1 });
    const prompt = t(w, 'pp-prompt');
    await expect(prompt).toContainText('Classify the sentiment of the review as positive or negative.');
    await expect(prompt).toContainText('Reply with one word: positive or negative.');
    await expect(prompt).toContainText('Example 1');
    await expect(prompt).toContainText('The coffee was fresh and the staff smiled.');
    await expect(prompt).toContainText('The battery lasts all day and the screen is lovely.');
    await t(w, 'pp-chip-1').click();
    await expect(w).toHaveAttribute('data-idx', '1');
    await expect(prompt).toContainText('It broke after two days and support never answered.');
    await expect(t(w, 'pp-gold')).toHaveText('negative');
    expect(await prompt.innerText()).not.toContain('{ITEM}');
  });

  test('block stripes use one neutral colour (no orange gradient colour, no green), and the stepper bars after the mask are not green', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await set(w, { instr: 1, ex: '1', fmt: 1 });
    const cols = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-testid="pp-prompt"] .seg')).map((e) => getComputedStyle(e).borderLeftColor),
    );
    expect(cols.length).toBeGreaterThanOrEqual(4);
    expect(new Set(cols).size).toBe(1);
    const src = readFileSync('src/widgets/llm/PromptPlayground.svelte', 'utf8') + readFileSync('src/widgets/llm/PromptMaskStepper.svelte', 'utf8');
    expect(src).not.toMatch(/\.seg\.[a-z]+\s*\{[^}]*--c-(grad|good|bad)/);
    expect(src).not.toMatch(/\.fill\.after\s*\{[^}]*--c-(good|bad|grad)/);
  });

  test('keyboard: toggles are pressed buttons that keep focus', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await t(w, 'pp-instr-1').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'pp-instr-1')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'pp-instr-0')).toHaveAttribute('aria-pressed', 'false');
    await expect(t(w, 'pp-instr-1')).toBeFocused();
    await t(w, 'pp-chip-2').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'pp-chip-2')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'pp-chip-2')).toBeFocused();
    await expect(t(w, 'pp-prompt')).toHaveAttribute('tabindex', '0');
  });

  test('nothing is wider than the widget for each task, and an update takes under 300 ms at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    for (const task of ['sent', 'json', 'math']) {
      await t(w, `pp-task-${task}`).click();
      const bad = await page.evaluate(() => {
        const r0 = document.querySelector('[data-testid="pp-root"]') as HTMLElement;
        const box = r0.getBoundingClientRect();
        const out: string[] = [];
        for (const el of r0.querySelectorAll<HTMLElement>('*')) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className || el.tagName));
        }
        return out;
      });
      expect(bad).toEqual([]);
    }
    await t(w, 'pp-task-sent').click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const dt = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="pp-instr-1"]') as HTMLElement).click();
      (document.querySelector('[data-testid="pp-ex-3b"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    expect(dt).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.E1 mask stepper', () => {
  test('the JSON trace: step 1 allows 2 tokens holding 76.7%, step 2 blocks the new line and forces a quote that held under 0.01%', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = pm(page);
    await ready(w);
    await expect(t(w, 'pm-note')).toContainText('Real model, pre-computed');
    await expect(t(w, 'pm-note')).toContainText('SmolLM2-360M-Instruct');
    await expect(w).toHaveAttribute('data-trace', 'json');
    await expect(w).toHaveAttribute('data-n', '16');
    await expect(t(w, 'pm-user')).toContainText('Text: Maria Lopez is 34 years old and lives in Porto.');
    await expect(t(w, 'pm-free')).toContainText('"city"');
    await expect(t(w, 'pm-na')).toHaveText('2');
    await expect(t(w, 'pm-mass')).toHaveText('76.7%');
    await expect(t(w, 'pm-topm')).toContainText('81.0%');
    await expect(w).toHaveAttribute('data-changed', 'false');
    const slider = w.locator('input[type="range"]');
    await slider.fill('2');
    await expect(w).toHaveAttribute('data-step', '2');
    await expect(t(w, 'pm-na')).toHaveText('1');
    await expect(t(w, 'pm-mass')).toHaveText('<0.01%');
    await expect(t(w, 'pm-top')).toContainText('62.4%');
    await expect(t(w, 'pm-top')).toContainText('✗ blocked');
    await expect(w).toHaveAttribute('data-changed', 'true');
    await expect(t(w, 'pm-status')).toContainText('mask changed the choice');
    expect(errors).toEqual([]);
  });

  test('steps 6 to 8 allow about 47,000 tokens; step 12 turns a quoted age into a number; step 15 turns a comma (99.5%) into a brace', async ({ page }) => {
    await page.goto(URL);
    const w = pm(page);
    await ready(w);
    const slider = w.locator('input[type="range"]');
    await slider.fill('6');
    await expect(t(w, 'pm-na')).toHaveText('47156');
    await expect(t(w, 'pm-mass')).toHaveText('100%');
    await slider.fill('8');
    await expect(t(w, 'pm-na')).toHaveText('47158');
    await expect(t(w, 'pm-mass')).toHaveText('99.95%');
    await slider.fill('12');
    await expect(t(w, 'pm-top')).toContainText('66.7%');
    await expect(t(w, 'pm-mass')).toHaveText('33.2%');
    await slider.fill('15');
    await expect(t(w, 'pm-top')).toContainText('99.50%');
    await expect(t(w, 'pm-mass')).toHaveText('0.43%');
    await expect(t(w, 'pm-topm')).toContainText('99.87%');
    await slider.fill('16');
    await expect(t(w, 'pm-sofar')).toContainText('{"name": "Maria Lopez", "age": 34}');
  });

  test('the sentiment trace blocks the prose: 18 allowed tokens hold 0.18%, negative goes to 42.9%', async ({ page }) => {
    await page.goto(URL);
    const w = pm(page);
    await ready(w);
    await t(w, 'pm-trace-sent').click();
    await expect(w).toHaveAttribute('data-trace', 'sent');
    await expect(w).toHaveAttribute('data-n', '2');
    await expect(t(w, 'pm-na')).toHaveText('18');
    await expect(t(w, 'pm-mass')).toHaveText('0.18%');
    await expect(t(w, 'pm-top')).toContainText('The');
    await expect(t(w, 'pm-top')).toContainText('18.4%');
    await expect(t(w, 'pm-topm')).toContainText('42.9%');
    await expect(t(w, 'pm-topm')).toContainText('33.5%');
    await w.locator('input[type="range"]').fill('2');
    await expect(t(w, 'pm-sofar')).toContainText('negative');
  });

  test('keyboard: trace buttons are pressed buttons; the step slider takes arrow keys', async ({ page }) => {
    await page.goto(URL);
    const w = pm(page);
    await ready(w);
    await t(w, 'pm-trace-sent').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'pm-trace-sent')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'pm-trace-json')).toHaveAttribute('aria-pressed', 'false');
    const slider = w.locator('input[type="range"]');
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-step', '2');
    await expect(slider).toBeFocused();
  });

  test('nothing is wider than the widget and a step update takes under 300 ms at 4x slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = pm(page);
    await ready(w);
    const bad = await page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="pm-root"]') as HTMLElement;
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
      const input = document.querySelector('[data-testid="pm-root"] input[type="range"]') as HTMLInputElement;
      const t0 = performance.now();
      input.value = '9';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    expect(dt).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.E1 cells and page', () => {
  test('Cell 1 (vote) and Cell 2 (toy mask) print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['task greedy one vote', 'reviews 10/16 0.66 10/16', 'problems 6/12 0.35 7/12']],
      [1, ['t top p kept pick p', '0 Sure 0.56 0.13 { 1.0', '3 42 0.3 0.47 42 0.62', '5 <end> 0.59 0.59 <end> 1.0']],
    ] as [number, string[]][]) {
      const r = runners.nth(k);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of exp) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('no code line in a runnable cell is longer than 36 characters', async ({ page }) => {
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
    for (const s of ['12 of 16: 0.505-0.898', '8 of 16: 0.280-0.720', 'only A 7 only B 3', 'sign test p = 0.34']) expect(text).toContain(s);
    const lens = await page.evaluate(() => Array.from(document.querySelectorAll('pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of lens) expect(l).toBeLessThanOrEqual(38);
  });

  test('numbers and quotations in the text match the plan, and no 135M number is left', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-');
    for (const s of ['54.3%', '93.4%', '85%', '2.6%', '1.7%', '30.0%', '13%', '2048', '99%', '16%', '36.0%', '25.9%', '38.6%', '81.5%', '75.7%', '76.7%', '81.0%', '62.4%', '99.95%', '66.7%', '33.2%', '99.5%', '99.87%', '47,000', '0.34', 'SmolLM2-360M-Instruct', 'Brown et al.', 'Zhao et al.', 'Lu et al.', 'Min et al.', 'Kojima', 'Wang et al.', 'Zhou et al.', 'Willard and Louf']) {
      expect(text).toContain(s);
    }
    expect(text).not.toContain('135M');
    expect(text).toContain('as this is how many examples can fit in the model’s context window');
    expect(text).toContain('Therefore, the answer (arabic numerals) is');
    expect(text).toContain('where chain of thought reached');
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
  });
});
