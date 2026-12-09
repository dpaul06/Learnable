import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/post-training-and-alignment/from-base-model-to-assistant/';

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

// Expected numbers come from lesson-plans/P10.D1.md (gen.py, check.py, nums.py, verify.py in the lesson scratch).
const PROMPTS = ['question', 'haiku', 'list', 'document', 'oneline', 'sum', 'translate', 'code'];

test.describe('P10.D1 base against instruct widget', () => {
  test('starts on the capital question: base repeats to the limit, instruct stops after 8 tokens', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.locator('[data-testid="sbi-root"]');
    await ready(w);
    await expect(w).toHaveAttribute('data-prompt', 'question');
    await expect(w.locator('[data-testid^="sbi-card-"]')).toHaveCount(2);
    await expect(t(w, 'sbi-out-baseRaw')).toContainText('The capital of France is Paris.');
    await expect(t(w, 'sbi-stat-baseRaw')).toHaveText('Cut at the limit of 60 new tokens.');
    await expect(t(w, 'sbi-out-instTmpl')).toContainText('The capital of France is Paris.');
    await expect(t(w, 'sbi-out-instTmpl')).toContainText('<|im_end|>');
    await expect(t(w, 'sbi-stat-instTmpl')).toHaveText('Stopped by <|im_end|> after 8 tokens.');
    // the templated input shows the default system message and three boxed special tokens pairs
    await expect(t(w, 'sbi-in-instTmpl')).toContainText('You are a helpful AI assistant named SmolLM');
    await expect(t(w, 'sbi-in-instTmpl').locator('.sp')).toHaveCount(5);
    expect(errors).toEqual([]);
  });

  test('every prompt can be chosen and shows two non-empty cards', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="sbi-root"]');
    await ready(w);
    for (const k of PROMPTS) {
      await t(w, `sbi-prompt-${k}`).click();
      await expect(w).toHaveAttribute('data-prompt', k);
      await expect(t(w, `sbi-prompt-${k}`)).toHaveAttribute('aria-pressed', 'true');
      await expect(t(w, 'sbi-out-baseRaw')).not.toHaveText('');
      await expect(t(w, 'sbi-out-instTmpl')).not.toHaveText('');
    }
    await t(w, 'sbi-prompt-haiku').click();
    await expect(t(w, 'sbi-out-instTmpl')).toContainText('In autumn rain, the leaves turn,');
    await expect(t(w, 'sbi-out-baseRaw')).toContainText('A haiku is a short poem');
  });

  test('swapping the inputs adds two cards; the instruct model ends at once on 6 of 8 raw prompts', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="sbi-root"]');
    await ready(w);
    await t(w, 'sbi-mismatch').click();
    await expect(t(w, 'sbi-mismatch')).toHaveAttribute('aria-pressed', 'true');
    await expect(w.locator('[data-testid^="sbi-card-"]')).toHaveCount(4);
    let atOnce = 0;
    for (const k of PROMPTS) {
      await t(w, `sbi-prompt-${k}`).click();
      const s = await t(w, 'sbi-stat-instRaw').innerText();
      if (s.startsWith('Ended its turn at once')) atOnce++;
    }
    expect(atOnce).toBe(6);
    await t(w, 'sbi-prompt-question').click();
    await expect(t(w, 'sbi-out-instRaw')).toContainText('(nothing)');
    await expect(t(w, 'sbi-in-baseTmpl')).toContainText('<|im_start|>');
    await expect(t(w, 'sbi-out-baseTmpl')).toContainText('What is the capital of France?');
  });

  test('the instruct model ends by itself on 6 of 8 prompts and the base model on 0 of 8', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="sbi-root"]');
    await ready(w);
    let inst = 0;
    let base = 0;
    for (const k of PROMPTS) {
      await t(w, `sbi-prompt-${k}`).click();
      if ((await t(w, 'sbi-stat-instTmpl').innerText()).startsWith('Stopped by')) inst++;
      if ((await t(w, 'sbi-stat-baseRaw').innerText()).startsWith('Stopped by')) base++;
    }
    expect(inst).toBe(6);
    expect(base).toBe(0);
  });

  test('token view shows tokens with the special tokens boxed, and the toggle is keyboard operable', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="sbi-root"]');
    await ready(w);
    const btn = t(w, 'sbi-tokens');
    await btn.focus();
    await page.keyboard.press('Enter');
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect(btn).toBeFocused();
    const strip = t(w, 'sbi-in-instTmpl');
    await expect(strip.locator('.tk')).toHaveCount(37);
    await expect(strip.locator('.tk.sp')).toHaveCount(5);
    await expect(t(w, 'sbi-in-baseRaw').locator('.tk')).toHaveCount(7);
  });

  test('updates in under 300 ms', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="sbi-root"]');
    await ready(w);
    await t(w, 'sbi-mismatch').click();
    const dt = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="sbi-prompt-code"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    expect(dt).toBeLessThan(300);
  });
});

test.describe('P10.D1 loss mask widget', () => {
  test('starts on the base model with the response only: 8 tokens, mean 4.300; every token: 45, 6.505', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.locator('[data-testid="slm-root"]');
    await ready(w);
    await expect(w).toHaveAttribute('data-model', 'base');
    await expect(w).toHaveAttribute('data-mode', 'resp');
    await expect(t(w, 'slm-count')).toHaveText('8');
    await expect(t(w, 'slm-mean')).toHaveText('4.300');
    await expect(w.locator('[data-testid="slm-token"][data-on="1"]')).toHaveCount(8);
    await expect(w.locator('[data-testid="slm-token"]')).toHaveCount(46);
    await expect(t(w, 'slm-compare')).toContainText('Every token (45): 6.505. Response only (8): 4.300.');
    await t(w, 'slm-mode-all').click();
    await expect(t(w, 'slm-count')).toHaveText('45');
    await expect(t(w, 'slm-mean')).toHaveText('6.505');
    await expect(w.locator('[data-testid="slm-token"][data-on="1"]')).toHaveCount(45);
    expect(errors).toEqual([]);
  });

  test('the instruct model: 0.186 on the response and 3.052 over every token; the end token costs 20.97 against 0.99', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="slm-root"]');
    await ready(w);
    const last = w.locator('[data-testid="slm-token"][data-on="1"]').last();
    await expect(last).toContainText('<|im_end|>');
    await expect(last.locator('[data-testid="slm-loss"]')).toHaveText('20.97');
    await t(w, 'slm-model-inst').click();
    await expect(t(w, 'slm-mean')).toHaveText('0.186');
    await expect(last.locator('[data-testid="slm-loss"]')).toHaveText('0.99');
    await t(w, 'slm-mode-all').click();
    await expect(t(w, 'slm-mean')).toHaveText('3.052');
    await expect(t(w, 'slm-compare')).toContainText('Every token (45): 3.052. Response only (8): 0.186.');
  });

  test('the buttons are pressed buttons that keep focus', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="slm-root"]');
    await ready(w);
    const b = t(w, 'slm-mode-all');
    await b.focus();
    await page.keyboard.press('Space');
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    await expect(b).toBeFocused();
    await expect(t(w, 'slm-mode-resp')).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('P10.D1 lesson text and cell', () => {
  test('the numbers of the text are on the page', async ({ page }) => {
    await page.goto(URL);
    const body = (await page.locator('main').innerText()).replace(/ /g, ' ');
    for (const s of ['12,725', '11,295', '1,430', '52,445', '1.200', '0.518', '10.799', '2.071', '6.505', '4.300', '20.969', '0.986',
      '49,152', '<|im_start|>', '<|im_end|>']) {
      expect(body, s).toContain(s);
    }
  });

  test('Python cell prints the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runner = page.locator('.runner').first();
    await ready(runner);
    await runner.getByRole('button', { name: /Run/ }).click();
    const out = runner.locator('.runner-out');
    for (const e of ['What    2.996  -', 'It      1.386  R', '<end>   0.105  R', 'all tokens: 1.200', 'response:   0.518']) {
      await expect(out).toContainText(e, { timeout: 90_000 });
    }
  });
});
