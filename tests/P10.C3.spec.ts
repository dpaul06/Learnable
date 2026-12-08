import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/modern-architecture/mqa-gqa-and-mla/';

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
  const w = page.locator('[data-testid="ks-root"]');
  await ready(w);
  return w;
}

// Expected bytes come from the arithmetic in the lesson plan: 2 L n_kv d_k * 2 bytes; MLA (d_c + d_R) L * 2.
test.describe('P10.C3 head-sharing widget', () => {
  test('starts on Mistral GQA with 131,072 bytes per token and 4.00 GiB at 32,768', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page);
    await expect(w).toHaveAttribute('data-bytes', '131072');
    await expect(t(w, 'ks-pertok')).toContainText('131,072 bytes per token');
    await expect(t(w, 'ks-total')).toHaveText('4.00 GiB');
    await expect(t(w, 'ks-mha')).toHaveText('524,288 B');
    await expect(t(w, 'ks-ratio')).toHaveText('4.00×');
    await expect(t(w, 'ks-whatif')).toHaveCount(0);
    await expect(t(w, 'ks-source')).toContainText('Apache-2.0');
    expect(errors).toEqual([]);
  });

  test('MHA, MQA, GQA groups and MLA for Mistral', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ks-s-mha').click();
    await expect(w).toHaveAttribute('data-bytes', '524288');
    await expect(t(w, 'ks-whatif')).toBeVisible();
    await expect(t(w, 'ks-kv-7')).toHaveCount(1);
    await t(w, 'ks-s-mqa').click();
    await expect(w).toHaveAttribute('data-bytes', '16384');
    await expect(t(w, 'ks-kv-1')).toHaveCount(0);
    await t(w, 'ks-s-gqa').click();
    await t(w, 'ks-g-16').click();
    await expect(w).toHaveAttribute('data-bytes', '262144');
    await t(w, 'ks-g-8').click();
    await expect(w).toHaveAttribute('data-bytes', '131072');
    await t(w, 'ks-s-mla').click();
    // d_c = 4 * 128 = 512, d_R = 64, 32 layers, 2 bytes
    await expect(w).toHaveAttribute('data-bytes', String((512 + 64) * 32 * 2));
    await expect(t(w, 'ks-latent')).toHaveCount(1);
    await expect(t(w, 'ks-whatif')).toContainText('not a measurement');
  });

  test('Falcon-7B: MQA as published, GQA is off because 71 is prime', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ks-model-falcon7').click();
    await expect(w).toHaveAttribute('data-scheme', 'mqa');
    await expect(w).toHaveAttribute('data-bytes', '8192');
    await expect(t(w, 'ks-ratio')).toHaveText('71.0×');
    await expect(t(w, 'ks-prime')).toContainText('71 is a prime number');
    await expect(t(w, 'ks-s-gqa')).toHaveAttribute('aria-disabled', 'true');
    await t(w, 'ks-s-gqa').click({ force: true });
    await expect(w).toHaveAttribute('data-scheme', 'mqa');
  });

  test('DeepSeek-V2 published MLA: 69,120 bytes; GQA with 2 groups is 61,440', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ks-model-dsv2').click();
    await expect(w).toHaveAttribute('data-scheme', 'mla');
    await expect(w).toHaveAttribute('data-bytes', '69120');
    await expect(t(w, 'ks-total')).toHaveText('2.11 GiB');
    await expect(t(w, 'ks-mha')).toHaveText('3,932,160 B');
    await expect(t(w, 'ks-ratio')).toHaveText('56.9×');
    await expect(t(w, 'ks-whatif')).toHaveCount(0);
    await t(w, 'ks-s-gqa').click();
    await t(w, 'ks-g-2').click();
    await expect(w).toHaveAttribute('data-bytes', '61440');
    await expect(t(w, 'ks-whatif')).toBeVisible();
  });

  test('Qwen and GPT-2, context buttons and the over-limit note', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ks-model-qwen').click();
    await expect(w).toHaveAttribute('data-bytes', '57344');
    await expect(t(w, 'ks-total')).toHaveText('1.75 GiB');
    await t(w, 'ks-model-gpt2').click();
    await expect(w).toHaveAttribute('data-bytes', '36864');
    await expect(t(w, 'ks-ratio')).toHaveText('1×');
    await t(w, 'ks-ctx-1024').click();
    await expect(t(w, 'ks-total')).toHaveText('36.0 MiB');
    await expect(t(w, 'ks-over')).toHaveCount(0);
    await t(w, 'ks-ctx-8192').click();
    await expect(t(w, 'ks-over')).toContainText('1,024 tokens');
  });

  test('keyboard: buttons are focusable and Enter or Space selects', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ks-model-falcon7').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-model', 'falcon7');
    await t(w, 'ks-s-mha').focus();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-bytes', '581632');
  });
});

test.describe('P10.C3 lesson page', () => {
  test('the text quotes the numbers of the lesson', async ({ page }) => {
    await page.goto(URL);
    const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    for (const s of ['36,864', '131,072', '524,288', '8,192', '57,344', '69,120', '34,560', '194,560', '93.3%', '7,248,023,552']) expect(body).toContain(s);
  });

  test('Python cells print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    expect(await runners.count()).toBe(2);
    const expected = [
      ['g=4 equals MHA: True', '80 40 20', 'MQA = shared MHA: True'],
      ['cache per token: 4', 'MHA would store: 12', 'same output: True'],
    ];
    for (let i = 0; i < 2; i++) {
      await ready(runners.nth(i));
      await runners.nth(i).getByRole('button', { name: /Run/ }).click();
      const out = runners.nth(i).locator('.runner-out');
      for (const e of expected[i]) await expect(out).toContainText(e, { timeout: 90_000 });
    }
  });
});
