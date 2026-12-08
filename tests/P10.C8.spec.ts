import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/modern-architecture/architecture-reading-lab/';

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

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="ar-root"]');
  await ready(w);
  return w;
}

// Expected numbers come from lesson-plans/P10.C8.md (calc.py, calc2.py, shapes.py, tiny.py in the lesson scratch).
test.describe('P10.C8 reading lab widget', () => {
  test('starts with TinyLlama and num_key_value_heads: k_proj (256, 2048), 8 per group, 22,528 B per token', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page);
    await expect(w).toHaveAttribute('data-model', 'tiny');
    await expect(w).toHaveAttribute('data-field', 'num_key_value_heads');
    await expect(t(w, 'ar-title')).toHaveText('num_key_value_heads = 4');
    const facts = t(w, 'ar-facts');
    await expect(facts).toContainText('(256, 2048)');
    await expect(facts).toContainText('32 / 4 = 8');
    await expect(facts).toContainText('22,528 bytes per token');
    await expect(t(w, 'ar-lesson')).toContainText('P10.C3');
    // 3 lines in the attention constructor (205, 214, 217) and 4 in repeat_kv (164, 165, 167, 168)
    await expect(w).toHaveAttribute('data-hl', '7');
    await expect(t(w, 'ar-source')).toContainText('4.57.6');
    expect(errors).toEqual([]);
  });

  test('the field buttons show the 22 lines of the TinyLlama config plus two dashed ones', async ({ page }) => {
    const w = await open(page);
    const n = await w.locator('[data-testid^="ar-field-"]').count();
    // 22 real fields, minus 'rope_scaling' counts as real; plus head_dim and attn_implementation
    expect(n).toBe(24);
    await t(w, 'ar-field-hidden_size').click();
    await expect(t(w, 'ar-facts')).toContainText('embed_tokens.weight: (32000, 2048)');
    await t(w, 'ar-field-intermediate_size').click();
    await expect(t(w, 'ar-facts')).toContainText('= 34,603,008');
    await t(w, 'ar-field-num_hidden_layers').click();
    await expect(t(w, 'ar-facts')).toContainText('22 layers × 44,044,288 = 968,974,336');
    await expect(t(w, 'ar-facts')).toContainText('1 + 2 × 22 = 45');
    await t(w, 'ar-field-tie_word_embeddings').click();
    await expect(t(w, 'ar-facts')).toContainText('Untied: two tables of 65,536,000');
    await t(w, 'ar-field-torch_dtype').click();
    await expect(t(w, 'ar-facts')).toContainText('2,200,096,768 bytes');
    await expect(t(w, 'ar-facts')).toContainText('4,400,193,536');
  });

  test('head_dim is absent and the code falls back to 2048 // 32 = 64; the load option is dashed', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ar-field-head_dim').click();
    await expect(t(w, 'ar-kind')).toContainText('not in the file');
    await expect(t(w, 'ar-facts')).toContainText('2048 // 32 = 64');
    await t(w, 'ar-field-attn_implementation').click();
    await expect(t(w, 'ar-kind')).toContainText('load option');
    await expect(t(w, 'ar-facts')).toContainText('sdpa');
    await expect(t(w, 'ar-ex-kernel')).toContainText('ALL_ATTENTION_FUNCTIONS');
  });

  test('fields never read by the code say so, and have no code box', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ar-field-pretraining_tp').click();
    await expect(t(w, 'ar-nocode')).toBeVisible();
    await expect(w.locator('.codebox')).toHaveCount(0);
    await expect(t(w, 'ar-what')).toContainText('does not read it');
  });

  test('Qwen2.5-0.5B: the dashed bias button gives 1,152 per layer and 27,648; sliding_window is stored as None', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ar-model-qwen').click();
    await expect(w).toHaveAttribute('data-model', 'qwen');
    await t(w, 'ar-field-qkv_bias').click();
    await expect(t(w, 'ar-facts')).toContainText('896 + 128 + 128 = 1,152');
    await expect(t(w, 'ar-facts')).toContainText('27,648');
    await expect(t(w, 'ar-ex-attninit')).toContainText('bias=True');
    await expect(t(w, 'ar-ex-attninit')).toContainText('modeling_qwen2.py');
    await t(w, 'ar-field-sliding_window').click();
    await expect(t(w, 'ar-facts')).toContainText('None');
    await expect(t(w, 'ar-ex-qwencfg')).toContainText('self.sliding_window = sliding_window if self.use_sliding_window else None');
    await t(w, 'ar-field-tie_word_embeddings').click();
    await expect(t(w, 'ar-facts')).toContainText('Tied: one table of 136,134,656');
    await t(w, 'ar-field-num_key_value_heads').click();
    await expect(t(w, 'ar-facts')).toContainText('(128, 896)');
    await expect(t(w, 'ar-facts')).toContainText('14 / 2 = 7');
    await expect(t(w, 'ar-facts')).toContainText('12,288 bytes per token');
  });

  test('a field that the other model lacks falls back to a field that exists', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ar-field-attention_bias').click();
    await t(w, 'ar-model-qwen').click();
    await expect(w).not.toHaveAttribute('data-field', 'attention_bias');
    await expect(t(w, 'ar-title')).toBeVisible();
  });

  test('tour: step 5 stores (1, 4, 5, 64), step 6 repeats to (1, 32, 5, 64); Qwen 2 and 14 heads', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ar-mode-tour').click();
    await expect(t(w, 'ar-stepno')).toHaveText('1');
    await expect(t(w, 'ar-facts')).toContainText('(1, 5, 2048)');
    await t(w, 'ar-step-4').click();
    await expect(t(w, 'ar-title')).toHaveText('Update the cache');
    await expect(t(w, 'ar-facts')).toContainText('(1, 4, 5, 64)');
    await expect(t(w, 'ar-ex-cache')).toContainText('past_key_values.update');
    await t(w, 'ar-next').click();
    await expect(t(w, 'ar-stepno')).toHaveText('6');
    await expect(t(w, 'ar-facts')).toContainText('(1, 32, 5, 64)');
    await expect(t(w, 'ar-facts')).toContainText('copies per key head: 8');
    await t(w, 'ar-model-qwen').click();
    await expect(t(w, 'ar-facts')).toContainText('(1, 14, 5, 64)');
    await expect(t(w, 'ar-facts')).toContainText('copies per key head: 7');
    await t(w, 'ar-step-10').click();
    await expect(t(w, 'ar-facts')).toContainText('(1, 5, 151936)');
    await expect(t(w, 'ar-next')).toBeDisabled();
  });

  test('tour: RoPE comes before the cache (line 241 before line 246)', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ar-mode-tour').click();
    await t(w, 'ar-step-3').click();
    await expect(t(w, 'ar-ex-rope')).toContainText('241');
    await t(w, 'ar-step-4').click();
    await expect(t(w, 'ar-ex-cache')).toContainText('246');
  });

  test('keyboard: buttons take focus, Enter selects, focus stays on the pressed button', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ar-field-vocab_size').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'ar-title')).toHaveText('vocab_size = 32000');
    await expect(t(w, 'ar-field-vocab_size')).toBeFocused();
    await t(w, 'ar-mode-tour').focus();
    await page.keyboard.press('Space');
    await t(w, 'ar-next').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'ar-stepno')).toHaveText('2');
    await expect(t(w, 'ar-next')).toBeFocused();
  });

  test('code boxes are scrollable regions, with an arrow marking each highlighted line', async ({ page }) => {
    const w = await open(page);
    const box = w.locator('.codebox').first();
    await expect(box).toHaveAttribute('tabindex', '0');
    await expect(box).toHaveAttribute('role', 'region');
    const marked = await w.locator('.cl.on .mk').allTextContents();
    expect(marked.length).toBe(7);
    expect(marked.every((x) => x === '▶')).toBe(true);
  });

  test('fits at 360 px: the page has no sideways scroll, long code scrolls inside its box', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ar-field-attn_implementation').click();
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sw).toBeLessThanOrEqual(page.viewportSize()!.width);
    const box = w.locator('.codebox').first();
    const ok = await box.evaluate((el) => el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1);
    expect(ok).toBe(true);
  });

  test('the first marked name is scrolled into view inside its code box', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ar-field-num_key_value_heads').click();
    const box = w.locator('.codebox').first();
    await expect(box.locator('mark.h').first()).toBeVisible();
    const inside = await box.evaluate((el) => {
      const mk = el.querySelector('mark.h')!.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      return mk.left >= b.left - 1 && mk.right <= b.right + 1;
    });
    expect(inside).toBe(true);
    await t(w, 'ar-field-rope_theta').click();
    const box2 = w.locator('.codebox').first();
    const inside2 = await box2.evaluate((el) => {
      const mk = el.querySelector('mark.h')!.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      return mk.left >= b.left - 1 && mk.right <= b.right + 1;
    });
    expect(inside2).toBe(true);
  });

  test('a click updates the panel in well under 300 ms', async ({ page }) => {
    const w = await open(page);
    const dt = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="ar-root"]') as HTMLElement;
      const b = root.querySelector('[data-testid="ar-field-hidden_size"]') as HTMLElement;
      const t0 = performance.now();
      b.click();
      return new Promise<number>((res) => requestAnimationFrame(() => res(performance.now() - t0)));
    });
    expect(dt).toBeLessThan(300);
    await expect(t(w, 'ar-title')).toHaveText('hidden_size = 2048');
  });
});

test.describe('P10.C8 lesson text and cell', () => {
  test('the numbers of the text are on the page', async ({ page }) => {
    await page.goto(URL);
    const body = (await page.locator('main').innerText()).replace(/ /g, ' ');
    for (const s of ['1,100,048,384', '22,528', '2,200,096,768', '44,044,288', '968,974,336', '131,072,000', '494,005,120',
      '27,648', '180,224', '46,137,344', '2,200,119,864', '23,096', '46,702,792,704', '(256, 2048)', '2,048']) {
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
    for (const e of ['tiny', ' layer   44044288', ' total   1100048384', ' = Hub?  True', ' cache/t 22528', ' weights 2200096768',
      'qwen', ' layer   14912384', ' total   494032768', ' cache/t 12288', ' weights 988065536']) {
      await expect(out).toContainText(e, { timeout: 90_000 });
    }
  });
});
