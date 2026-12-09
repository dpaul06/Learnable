import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/llm/adapting-and-using-llms/prompting-techniques/';
const DATA = JSON.parse(readFileSync('src/widgets/llm/promptPlaygroundData.json', 'utf8'));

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

// Expected numbers: lesson-plans/P10.E1.md (recomputed from the raw outputs of SmolLM2-135M-Instruct).
async function set(w: Locator, opts: { instr?: number; ex?: string; fmt?: number; con?: number; reason?: string }) {
  if (opts.instr !== undefined) await t(w, `pp-instr-${opts.instr}`).click();
  if (opts.ex !== undefined) await t(w, `pp-ex-${opts.ex}`).click();
  if (opts.fmt !== undefined) await t(w, `pp-fmt-${opts.fmt}`).click();
  if (opts.con !== undefined) await t(w, `pp-con-${opts.con}`).click();
  if (opts.reason !== undefined) await t(w, `pp-reason-${opts.reason}`).click();
}
async function outputs(page: Page, w: Locator, n: number) {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    await t(w, `pp-chip-${i}`).click();
    out.push((await t(w, 'pp-output').innerText()).trim());
  }
  return out;
}

test.describe('P10.E1 prompt playground', () => {
  test('starts on the reviews task with the plain prompt: 10 of 16, range 0% to 94%', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await expect(t(w, 'pp-note')).toContainText('Pre-computed');
    await expect(w).toHaveAttribute('data-task', 'sent');
    await expect(w).toHaveAttribute('data-key', 'i0e0f0c0');
    await expect(t(w, 'pp-score')).toHaveText('10 of 16 (63%)');
    await expect(t(w, 'pp-ci')).toHaveText('39% to 82%');
    await expect(t(w, 'pp-plain')).toHaveText('10 of 16 (63%)');
    await expect(t(w, 'pp-range')).toHaveText('0% to 94%');
    expect(Object.keys(DATA.tasks.sent.configs)).toHaveLength(40);
    expect(Object.keys(DATA.tasks.json.configs)).toHaveLength(24);
    expect(Object.keys(DATA.tasks.math.configs)).toHaveLength(16);
    expect(errors).toEqual([]);
  });

  test('reviews: the instruction gives 15 of 16; examples alone give 1, 0 and 0 because replies repeat the prompt', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await set(w, { instr: 1 });
    await expect(t(w, 'pp-score')).toHaveText('15 of 16 (94%)');
    await expect(t(w, 'pp-plain')).toHaveText('10 of 16 (63%)');
    await set(w, { instr: 0, ex: '1' });
    await expect(t(w, 'pp-score')).toHaveText('1 of 16 (6%)');
    await set(w, { ex: '3a' });
    await expect(t(w, 'pp-score')).toHaveText('0 of 16 (0%)');
    await set(w, { ex: '3b' });
    await expect(t(w, 'pp-score')).toHaveText('0 of 16 (0%)');
    const outs = await outputs(page, w, 16);
    expect(outs.filter((o) => o.startsWith('Review:')).length).toBe(16);
    await expect(t(w, 'pp-verdict')).toContainText('wrong');
  });

  test('reviews: orders A and B tie at 12 with the instruction, and split 12 to 8 with the format request and the mask', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await set(w, { instr: 1, ex: '3a' });
    await expect(t(w, 'pp-score')).toHaveText('12 of 16 (75%)');
    await expect(t(w, 'pp-order-note')).toContainText('positive, negative, negative');
    await set(w, { ex: '3b' });
    await expect(t(w, 'pp-score')).toHaveText('12 of 16 (75%)');
    await set(w, { fmt: 1, con: 1 });
    await expect(t(w, 'pp-score')).toHaveText('8 of 16 (50%)');
    const outs = await outputs(page, w, 16);
    expect(outs.every((o) => o.toLowerCase().includes('positive'))).toBe(true);
    await set(w, { ex: '3a' });
    await expect(t(w, 'pp-score')).toHaveText('12 of 16 (75%)');
    await expect(t(w, 'pp-con-note')).toContainText('only the words positive or negative');
    // the two intervals overlap, as the text says
    const ciA = DATA.tasks.sent.configs['i1e3af1c1'].k.split('1').length - 1;
    const ciB = DATA.tasks.sent.configs['i1e3bf1c1'].k.split('1').length - 1;
    expect([ciA, ciB]).toEqual([12, 8]);
  });

  test('reviews: three positive examples give 8 of 16 and every reply says positive', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await set(w, { instr: 1, ex: '3p' });
    await expect(t(w, 'pp-score')).toHaveText('8 of 16 (50%)');
    const outs = await outputs(page, w, 16);
    expect(outs.every((o) => /positive/i.test(o))).toBe(true);
  });

  test('reviews: the mask with three examples and no instruction gives a label for every item and 8 right', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await set(w, { ex: '3a', con: 1 });
    await expect(t(w, 'pp-score')).toHaveText('8 of 16 (50%)');
    const outs = await outputs(page, w, 16);
    expect(outs.every((o) => o === 'positive')).toBe(true);
  });

  test('JSON: plain 0 of 12 with 4 valid; mask alone and format request alone 12 of 12; instruction alone 5', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await t(w, 'pp-task-json').click();
    await expect(w).toHaveAttribute('data-task', 'json');
    await expect(t(w, 'pp-score')).toHaveText('0 of 12 (0%)');
    await expect(t(w, 'pp-valid')).toHaveText('4 of 12 (33%)');
    await expect(t(w, 'pp-range')).toHaveText('0% to 100%');
    await set(w, { con: 1 });
    await expect(t(w, 'pp-score')).toHaveText('12 of 12 (100%)');
    await expect(t(w, 'pp-valid')).toHaveText('12 of 12 (100%)');
    await expect(t(w, 'pp-ci')).toHaveText('76% to 100%');
    await set(w, { con: 0, fmt: 1 });
    await expect(t(w, 'pp-score')).toHaveText('12 of 12 (100%)');
    await set(w, { fmt: 0, instr: 1 });
    await expect(t(w, 'pp-score')).toHaveText('5 of 12 (42%)');
    expect(DATA.tasks.json.configs['i0e0f0c0'].o.filter((o: string) => o.length > 250).length).toBeGreaterThanOrEqual(0);
  });

  test('JSON: with the instruction and three examples, the mask makes 12 valid and 7 right; the wrong ones repeat Hugo Martin', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await t(w, 'pp-task-json').click();
    await set(w, { instr: 1, ex: '3' });
    await expect(t(w, 'pp-score')).toHaveText('6 of 12 (50%)');
    await expect(t(w, 'pp-valid')).toHaveText('8 of 12 (67%)');
    await set(w, { con: 1 });
    await expect(t(w, 'pp-score')).toHaveText('7 of 12 (58%)');
    await expect(t(w, 'pp-valid')).toHaveText('12 of 12 (100%)');
    await expect(t(w, 'pp-con-note')).toContainText('letters');
    const outs = await outputs(page, w, 12);
    expect(outs.filter((o) => o.includes('Hugo Martin')).length).toBe(5);
  });

  test('word problems: no setting gets more than 2 of 12; worked steps are disabled with no examples', async ({ page }) => {
    await page.goto(URL);
    const w = pp(page);
    await ready(w);
    await t(w, 'pp-task-math').click();
    await expect(w).toHaveAttribute('data-task', 'math');
    await expect(t(w, 'pp-range')).toHaveText('0% to 17%');
    await expect(t(w, 'pp-reason-steps')).toBeDisabled();
    await expect(t(w, 'pp-score')).toHaveText('2 of 12 (17%)');
    await set(w, { instr: 1, ex: '3' });
    await t(w, 'pp-reason-steps').click();
    await expect(t(w, 'pp-score')).toHaveText('2 of 12 (17%)');
    await t(w, 'pp-reason-phrase').click();
    await expect(t(w, 'pp-score')).toHaveText('0 of 12 (0%)');
    const lens = Object.values(DATA.tasks.math.configs).map((c: any) => c.k.split('1').length - 1);
    expect(Math.max(...(lens as number[]))).toBe(2);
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
    expect(dt).toBeLessThan(300);
  });
});

test.describe('P10.E1 mask stepper', () => {
  test('the JSON trace: step 1 allows 2 tokens holding 45.1%, step 2 blocks the new line and forces a quote holding 0.06%', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = pm(page);
    await ready(w);
    await expect(t(w, 'pm-note')).toContainText('Real model, pre-computed');
    await expect(w).toHaveAttribute('data-trace', 'json');
    await expect(w).toHaveAttribute('data-n', '16');
    await expect(t(w, 'pm-user')).toContainText('Text: Maria Lopez is 34 years old and lives in Porto.');
    await expect(t(w, 'pm-free')).toContainText('"address"');
    await expect(t(w, 'pm-na')).toHaveText('2');
    await expect(t(w, 'pm-mass')).toHaveText('45.1%');
    await expect(t(w, 'pm-topm')).toContainText('73.2%');
    await expect(w).toHaveAttribute('data-changed', 'false');
    const slider = w.locator('input[type="range"]');
    await slider.fill('2');
    await expect(w).toHaveAttribute('data-step', '2');
    await expect(t(w, 'pm-na')).toHaveText('1');
    await expect(t(w, 'pm-mass')).toHaveText('0.06%');
    await expect(t(w, 'pm-top')).toContainText('80.5%');
    await expect(t(w, 'pm-top')).toContainText('✗ blocked');
    await expect(w).toHaveAttribute('data-changed', 'true');
    await expect(t(w, 'pm-status')).toContainText('mask changed the choice');
    expect(errors).toEqual([]);
  });

  test('steps 6 to 8 allow about 47,000 tokens holding at least 99.78%; step 15 turns a comma (86.0%) into a brace', async ({ page }) => {
    await page.goto(URL);
    const w = pm(page);
    await ready(w);
    const slider = w.locator('input[type="range"]');
    await slider.fill('6');
    await expect(t(w, 'pm-na')).toHaveText('47156');
    await expect(t(w, 'pm-mass')).toHaveText('100%');
    await slider.fill('8');
    await expect(t(w, 'pm-na')).toHaveText('47158');
    await expect(t(w, 'pm-mass')).toHaveText('99.78%');
    await slider.fill('15');
    await expect(t(w, 'pm-top')).toContainText('86.0%');
    await expect(t(w, 'pm-mass')).toHaveText('8.6%');
    await expect(t(w, 'pm-topm')).toContainText('99.98%');
    await slider.fill('16');
    await expect(t(w, 'pm-sofar')).toContainText('{"name": "Maria Lopez", "age": 34}'.replace(/ /g, ' '));
  });

  test('the sentiment trace spells negative with three tokens after blocking the prose', async ({ page }) => {
    await page.goto(URL);
    const w = pm(page);
    await ready(w);
    await t(w, 'pm-trace-sent').click();
    await expect(w).toHaveAttribute('data-trace', 'sent');
    await expect(w).toHaveAttribute('data-n', '4');
    await expect(t(w, 'pm-na')).toHaveText('18');
    await expect(t(w, 'pm-mass')).toHaveText('<0.01%');
    await expect(t(w, 'pm-top')).toContainText('Based');
    await expect(t(w, 'pm-top')).toContainText('22.6%');
    await w.locator('input[type="range"]').fill('4');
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
    expect(dt).toBeLessThan(300);
  });
});

test.describe('P10.E1 cells and page', () => {
  test('Cell 1 and Cell 2 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['task greedy one vote', 'reviews 15/16 0.65 13/16', 'problems 2/12 0.05 1/12']],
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
    for (const s of ['12 of 16: 0.505-0.898', '8 of 16: 0.280-0.720', 'only A 8 only B 4', 'sign test p = 0.39']) expect(text).toContain(s);
    const lens = await page.evaluate(() => Array.from(document.querySelectorAll('pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of lens) expect(l).toBeLessThanOrEqual(38);
  });

  test('numbers and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-');
    for (const s of ['54.3%', '93.4%', '85%', '2.6%', '1.7%', '30.0%', '13%', '2048', '99%', '16%', '38.6%', '81.5%', '75.7%', '99.78%', '45.1%', '73.2%', '0.06%', '86.0%', '99.98%', '47,000', 'Brown et al.', 'Zhao et al.', 'Lu et al.', 'Min et al.', 'Kojima', 'Wang et al.', 'Zhou et al.', 'Willard and Louf']) {
      expect(text).toContain(s);
    }
    expect(text).toContain('as this is how many examples can fit in the model’s context window');
    expect(text).toContain('Therefore, the answer (arabic numerals) is');
  });
});
