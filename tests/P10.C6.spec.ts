import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/modern-architecture/long-context/';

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

async function open(page: Page, id: string) {
  await page.goto(URL);
  const w = page.locator(`[data-testid="${id}"]`);
  await ready(w);
  return w;
}
async function setRange(w: Locator, label: string, value: number) {
  const input = w.locator('.slider', { hasText: label }).locator('input[type="range"]');
  await input.evaluate((el, v) => {
    (el as HTMLInputElement).value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

// Expected numbers come from lesson-plans/P10.C6.md (python3 scripts: rope, cell, states) and Tables 1, 5, 6, 7 of Liu et al.
test.describe('P10.C6 angles panel', () => {
  test('starts at s = 8, position 16,000, pair 24: unseen pairs 7, 0, 8, 0; b and 1/t', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page, 'nd-root-angles');
    await expect(w).toHaveAttribute('data-unseen', '7,0,8,0');
    await expect(t(w, 'nd-unseen')).toHaveText('plain 7, PI 0, NTK 8, YaRN 0');
    await expect(t(w, 'nd-base')).toHaveText('85,550');
    await expect(t(w, 'nd-temp')).toHaveText('1.459');
    await expect(t(w, 'nd-ratio-pi')).toContainText('0.125');
    await expect(t(w, 'nd-ratio-ntk')).toContainText('0.200');
    await expect(t(w, 'nd-ratio-yarn')).toContainText('0.125');
    await expect(t(w, 'nd-status-plain')).toContainText('NEW');
    await expect(t(w, 'nd-status-yarn')).toHaveText('seen');
    expect(errors).toEqual([]);
  });

  test('the grid cells are the unseen pairs of Cell 1: plain 24 to 26 and 28 to 31; NTK 23 to 30', async ({ page }) => {
    const w = await open(page, 'nd-root-angles');
    const bad = async (m: string) =>
      (await w.locator(`[data-testid^="nd-cell-${m}-"][data-seen="false"]`).evaluateAll((els) => els.map((e) => Number((e as Element).getAttribute('data-testid')!.split('-').pop())))).sort((a, b) => a - b);
    expect(await bad('plain')).toEqual([24, 25, 26, 28, 29, 30, 31]);
    expect(await bad('pi')).toEqual([]);
    expect(await bad('ntk')).toEqual([23, 24, 25, 26, 27, 28, 29, 30]);
    expect(await bad('yarn')).toEqual([]);
  });

  test('inside the training length no pair is unseen; at 8,000 plain RoPE has 8 (P7.14)', async ({ page }) => {
    const w = await open(page, 'nd-root-angles');
    await setRange(w, 'Position m', 1024);
    await expect(w).toHaveAttribute('data-unseen', '0,0,0,0');
    await setRange(w, 'Position m', 8000);
    await expect(w).toHaveAttribute('data-unseen', '8,0,0,0');
    await expect(t(w, 'nd-status-plain')).toHaveText('seen');
  });

  test('the scale changes the NTK-aware base and the YaRN logit factor', async ({ page }) => {
    const w = await open(page, 'nd-root-angles');
    await t(w, 'nd-s-4').click();
    await expect(t(w, 'nd-base')).toHaveText('41,829');
    await expect(t(w, 'nd-temp')).toHaveText('1.296');
    await t(w, 'nd-s-16').click();
    await expect(t(w, 'nd-base')).toHaveText('174,970');
    await expect(t(w, 'nd-temp')).toHaveText('1.631');
  });

  test('pair 0: interpolation divides by 8, the others keep it; pair 12 YaRN factor 0.388', async ({ page }) => {
    const w = await open(page, 'nd-root-angles');
    await setRange(w, 'Pair i', 0);
    await expect(t(w, 'nd-ratio-pi')).toContainText('0.125');
    await expect(t(w, 'nd-ratio-ntk')).toContainText('1.000');
    await expect(t(w, 'nd-ratio-yarn')).toContainText('1.000');
    await setRange(w, 'Pair i', 12);
    await expect(t(w, 'nd-ratio-yarn')).toContainText('0.388');
    await expect(t(w, 'nd-ratio-ntk')).toContainText('0.447');
    await setRange(w, 'Pair i', 31);
    await expect(t(w, 'nd-ratio-ntk')).toContainText('0.125');
  });

  test('keyboard: scale buttons are focusable and Enter or Space selects', async ({ page }) => {
    const w = await open(page, 'nd-root-angles');
    await t(w, 'nd-s-2').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-s', '2');
    await t(w, 'nd-s-16').focus();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-s', '16');
    await expect(t(w, 'nd-s-16')).toBeFocused();
  });

  test('fits at 360 px and updates in well under 300 ms', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const w = await open(page, 'nd-root-angles');
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const ms = await page.evaluate(async () => {
      const root = document.querySelector('[data-testid="nd-root-angles"]')!;
      const b = root.querySelector('[data-testid="nd-s-4"]') as HTMLButtonElement;
      const c = root.querySelector('[data-testid="nd-s-16"]') as HTMLButtonElement;
      const t0 = performance.now();
      for (let i = 0; i < 10; i++) {
        (i % 2 ? c : b).click();
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      }
      return (performance.now() - t0) / 10;
    });
    expect(ms).toBeLessThan(300);
  });
});

test.describe('P10.C6 retrieval panel (Liu et al., 2023 tables)', () => {
  test('starts at 20 documents, GPT-3.5-Turbo, 10th document: 53.8%, below closed-book 56.1 by 2.3', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page, 'nd-root-retrieval');
    await expect(w).toHaveAttribute('data-model', 'gpt35');
    await expect(t(w, 'nd-acc')).toHaveText('53.8%');
    await expect(t(w, 'nd-spread')).toHaveText('22.0 points');
    await expect(t(w, 'nd-ref')).toHaveText('56.1% / 88.3%');
    await expect(t(w, 'nd-below')).toHaveText('yes, by 2.3 points');
    expect(errors).toEqual([]);
  });

  test('moving the slider to the first and last document gives 75.8% and 63.2%', async ({ page }) => {
    const w = await open(page, 'nd-root-retrieval');
    await setRange(w, 'Document with the answer', 0);
    await expect(t(w, 'nd-acc')).toHaveText('75.8%');
    await expect(t(w, 'nd-below')).toHaveText('no');
    await setRange(w, 'Document with the answer', 4);
    await expect(t(w, 'nd-acc')).toHaveText('63.2%');
  });

  test('Claude-1.3 and LongChat spreads for 20 documents are 4.2 and 16.1 points', async ({ page }) => {
    const w = await open(page, 'nd-root-retrieval');
    await t(w, 'nd-model-claude').click();
    await expect(t(w, 'nd-spread')).toHaveText('4.2 points');
    await t(w, 'nd-model-longchat').click();
    await expect(t(w, 'nd-spread')).toHaveText('16.1 points');
  });

  test('10 documents have 3 positions, 30 documents 7; the 4K GPT-3.5-Turbo has no 30-document row', async ({ page }) => {
    const w = await open(page, 'nd-root-retrieval');
    await t(w, 'nd-docs-10').click();
    await expect(w.locator('[data-testid^="nd-pt-"]')).toHaveCount(3);
    await t(w, 'nd-docs-30').click();
    await expect(w.locator('[data-testid^="nd-pt-"]')).toHaveCount(7);
    await expect(t(w, 'nd-model-gpt35')).toHaveCount(0);
    await t(w, 'nd-model-gpt3516').click();
    await setRange(w, 'Document with the answer', 0);
    await expect(t(w, 'nd-acc')).toHaveText('73.4%');
    await setRange(w, 'Document with the answer', 2);
    await expect(t(w, 'nd-acc')).toHaveText('50.5%');
  });

  test('fits at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const w = await open(page, 'nd-root-retrieval');
    expect((await w.boundingBox())!.width).toBeLessThanOrEqual(360);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
});

test.describe('P10.C6 ring schedule', () => {
  test('4 hosts, causal, step 1: each host holds its own block; 4 of 10 products', async ({ page }) => {
    const w = await open(page, 'rg-root');
    await expect(w).toHaveAttribute('data-holding', '0,1,2,3');
    await expect(w).toHaveAttribute('data-total', '10');
    await expect(t(w, 'rg-count')).toHaveText('4 of 10');
    await expect(t(w, 'rg-max')).toHaveText('4');
    await expect(t(w, 'rg-min')).toHaveText('1');
  });

  test('step 2 shifts the blocks round the ring, the last step finishes all products', async ({ page }) => {
    const w = await open(page, 'rg-root');
    await setRange(w, 'Step', 1);
    await expect(w).toHaveAttribute('data-holding', '3,0,1,2');
    await setRange(w, 'Step', 3);
    await expect(t(w, 'rg-count')).toHaveText('10 of 10');
    await expect(t(w, 'rg-cell-0-1')).toHaveAttribute('data-state', 'masked');
    await expect(t(w, 'rg-cell-3-0')).toHaveAttribute('data-state', 'now');
  });

  test('without the causal mask every host does all blocks (16 of 16)', async ({ page }) => {
    const w = await open(page, 'rg-root');
    await t(w, 'rg-causal').click();
    await expect(w).toHaveAttribute('data-total', '16');
    await setRange(w, 'Step', 3);
    await expect(t(w, 'rg-count')).toHaveText('16 of 16');
    await t(w, 'rg-n-6').click();
    await expect(w).toHaveAttribute('data-total', '36');
  });

  test('6 hosts causal total 21; chips give 1,040 and 24,960', async ({ page }) => {
    const w = await open(page, 'rg-root');
    await t(w, 'rg-n-6').click();
    await expect(w).toHaveAttribute('data-total', '21');
    await expect(t(w, 'rg-chipnote')).toContainText('1,040');
    await t(w, 'rg-chip-ib').click();
    await expect(t(w, 'rg-chipnote')).toContainText('24,960');
  });

  test('fits at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const w = await open(page, 'rg-root');
    await t(w, 'rg-n-6').click();
    expect((await w.boundingBox())!.width).toBeLessThanOrEqual(360);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
});

test.describe('P10.C6 lesson page', () => {
  test('the text quotes the numbers of the lesson', async ({ page }) => {
    await page.goto(URL);
    const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    for (const s of ['85,550.4', '1.459', '5,158.07', '5.40', '24,960', '1,040', '75.8', '53.8', '56.1', '131,072', '56 KiB', '0.585', '0.189', '131K']) {
      expect(body).toContain(s);
    }
  });

  test('Python cell prints the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runner = page.locator('.runner').first();
    await ready(runner);
    await runner.getByRole('button', { name: /Run/ }).click();
    const out = runner.locator('.runner-out');
    for (const e of ["b' = 85550.4", '1/t = 1.459', '16    628 0.125 0.342 0.189', '24   6283 0.125 0.200 0.125', 'inside: []', 'plain [24 25 26 28 29 30 31]', 'PI []', 'NTK [23 24 25 26 27 28 29 30]', 'YaRN []']) {
      await expect(out).toContainText(e, { timeout: 90_000 });
    }
  });
});
