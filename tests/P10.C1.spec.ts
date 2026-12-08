import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/llm/modern-architecture/anatomy-of-a-modern-decoder/';
// Reference counts from an independent Python count (tests/data/P10.C1-reference.py).
const REF: Record<string, { total: number; hidden: number; final: number; biases: number }[]> = JSON.parse(
  readFileSync('tests/data/P10.C1-reference.json', 'utf8'),
);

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
const num = (s: string | null) => Number((s ?? '').replace(/[^0-9]/g, ''));

async function openDiff(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="dd-root"]');
  await ready(w);
  return w;
}

test.describe('P10.C1 decoder diff widget', () => {
  test('every width and step shows the count of the independent Python reference', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await openDiff(page);
    for (const d of ['512', '768', '2048', '4096']) {
      await t(w, `dd-width-${d}`).click();
      await expect(w).toHaveAttribute('data-width', d);
      for (let k = 0; k < 8; k++) {
        await t(w, `dd-step-${k}`).click();
        const ref = REF[d][k];
        await expect(t(w, 'dd-total')).toHaveText(ref.total.toLocaleString('en-US'));
        await expect(t(w, 'dd-hidden')).toHaveText(ref.hidden.toLocaleString('en-US'));
        await expect(t(w, 'dd-outside')).toHaveText(ref.final.toLocaleString('en-US'));
        if (k > 0) {
          const delta = ref.total - REF[d][k - 1].total;
          const got = await t(w, 'dd-delta').textContent();
          const want = delta === 0 ? '0' : (delta > 0 ? '+' : '−') + Math.abs(delta).toLocaleString('en-US');
          expect(got).toBe(want);
        } else {
          await expect(t(w, 'dd-delta')).toHaveText('—');
        }
      }
    }
    expect(errors).toEqual([]);
  });

  test('the lesson numbers: 512 start 3,152,384; RMSNorm -1,024; SwiGLU +263,168; GQA at 2048 is the TinyLlama block', async ({ page }) => {
    const w = await openDiff(page);
    await expect(t(w, 'dd-total')).toHaveText('3,152,384');
    await t(w, 'dd-step-3').click();
    await expect(t(w, 'dd-delta')).toHaveText('−1,024');
    await t(w, 'dd-step-4').click();
    await expect(t(w, 'dd-delta')).toHaveText('+263,168');
    await t(w, 'dd-step-6').click();
    await expect(t(w, 'dd-delta')).toHaveText('−5,632');
    await t(w, 'dd-width-2048').click();
    await t(w, 'dd-step-7').click();
    await expect(t(w, 'dd-total')).toHaveText('44,044,288');
    await expect(t(w, 'dd-hidden')).toHaveText('5,632');
  });

  test('the diagram changes with the steps: order of the norm, labels, tags and the final norm', async ({ page }) => {
    const w = await openDiff(page);
    const y = async (id: string) => Number(await t(w, id).first().getAttribute('y'));
    // step 0: post-norm, the first norm is below the attention box
    expect(await y('dd-attn')).toBeLessThan(await y('dd-norm1'));
    await expect(t(w, 'dd-normF')).toHaveCount(0);
    await expect(t(w, 'dd-attn-tag')).toHaveText('8 K/V heads · biases');
    await t(w, 'dd-step-1').click();
    expect(await y('dd-norm1')).toBeLessThan(await y('dd-attn'));
    await expect(t(w, 'dd-normF')).toHaveCount(0);
    await t(w, 'dd-step-2').click();
    await expect(t(w, 'dd-normF')).toHaveCount(1);
    await expect(w.locator('.dd-svg')).toContainText('LayerNorm (final)');
    await t(w, 'dd-step-3').click();
    await expect(w.locator('.dd-svg')).toContainText('RMSNorm (final)');
    await expect(w.locator('.dd-svg')).not.toContainText('LayerNorm');
    await t(w, 'dd-step-4').click();
    await expect(w.locator('.dd-svg')).toContainText('SwiGLU MLP');
    await expect(t(w, 'dd-mlp-tag')).toHaveText('SiLU gate, 3 matrices · biases');
    await t(w, 'dd-step-5').click();
    await expect(t(w, 'dd-attn-tag')).toHaveText('RoPE · 8 K/V heads · biases');
    await t(w, 'dd-step-6').click();
    await expect(t(w, 'dd-attn-tag')).toHaveText('RoPE · 8 K/V heads · no biases');
    await expect(t(w, 'dd-mlp-tag')).toHaveText('SiLU gate, 3 matrices · no biases');
    await t(w, 'dd-step-7').click();
    await expect(t(w, 'dd-attn-tag')).toHaveText('RoPE · 2 K/V heads · no biases');
    await expect(t(w, 'dd-src')).toContainText('Dubey et al. 2024');
  });

  test('the changed part is outlined: one box per step for step 4', async ({ page }) => {
    const w = await openDiff(page);
    await t(w, 'dd-step-4').click();
    await expect(w.locator('.dd-box.chg')).toHaveCount(1);
    await t(w, 'dd-step-3').click();
    await expect(w.locator('.dd-box.chg')).toHaveCount(3);
  });

  test('the bias share is tiny: bar legend at width 768, step 6 has 0 biases and step 5 has 7,936 (0.1%)', async ({ page }) => {
    const w = await openDiff(page);
    await t(w, 'dd-width-768').click();
    await t(w, 'dd-step-5').click();
    await expect(w.locator('.dd-legend')).toContainText('biases: 7,936 (0.1%)');
    await t(w, 'dd-step-6').click();
    await expect(w.locator('.dd-legend')).toContainText('biases: 0 (0%)');
  });

  test('keyboard moves between steps, Back and Next work', async ({ page }) => {
    const w = await openDiff(page);
    await t(w, 'dd-step-0').focus();
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-step', '1');
    await expect(t(w, 'dd-step-1')).toBeFocused();
    await page.keyboard.press('End');
    await expect(w).toHaveAttribute('data-step', '7');
    await page.keyboard.press('Home');
    await expect(w).toHaveAttribute('data-step', '0');
    await t(w, 'dd-next').click();
    await t(w, 'dd-next').click();
    await expect(w).toHaveAttribute('data-step', '2');
    await t(w, 'dd-back').click();
    await expect(w).toHaveAttribute('data-step', '1');
  });

  test('Play steps through to the end', async ({ page }) => {
    const w = await openDiff(page);
    await t(w, 'dd-play').click();
    await expect(w).toHaveAttribute('data-step', '7', { timeout: 25000 });
  });

  test('Lite Mode: no animation, Play shows the last step', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
    const w = await openDiff(page);
    await expect(t(w, 'dd-play')).toHaveText('Show the last step');
    await t(w, 'dd-play').click();
    await expect(w).toHaveAttribute('data-step', '7');
    await expect(t(w, 'dd-total')).toHaveText('3,015,680');
  });
});

test.describe('P10.C1 lesson page', () => {
  test('the page keeps its promises: the numbers and names the other lessons rely on', async ({ page }) => {
    await page.goto(URL);
    const body = await page.locator('main').innerText();
    for (const s of ['3,152,384', '1,100,048,384', '124,439,808', '123,551,232', '888,576', '44,044,288', '494,032,768', 'RMSNorm', 'SwiGLU', 'rope_theta', 'tie_word_embeddings', 'divine benevolence']) {
      expect(body).toContain(s);
    }
    const links = await page.locator('main a[href]').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href')));
    for (const slug of ['modern-positional-methods-rope-and-alibi', 'the-residual-stream-view', 'the-transformer-block', 'normalization-layers', 'activation-functions']) {
      expect(links.some((h) => h?.includes(slug))).toBe(true);
    }
  });

  test('no horizontal overflow and the runnable cells fit their editors', async ({ page }) => {
    await page.goto(URL);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    const areas = page.locator('.runner-code');
    const n = await areas.count();
    expect(n).toBe(3);
    for (let i = 0; i < n; i++) {
      const a = areas.nth(i);
      await a.scrollIntoViewIfNeeded();
      const d = await a.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(d).toBeLessThanOrEqual(1);
    }
  });

  test('the three cells run in the browser and print what the lesson shows', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS && !process.env.P10C1_NETWORK, 'Downloads Python from a CDN; set NETWORK_TESTS=1 to run.');
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    const runners = page.locator('.runner');
    const want = [
      ['LN   [-1.342 -0.447  0.447  1.342]', 'RMS  [0.365 0.73  1.095 1.461]'],
      ['out  [-0.345  4.209]', 'h    [ 0.731  5.285 -1.076]'],
      ['4096 201379840 202383360 177217536', 'difference -888576'],
    ];
    for (let i = 0; i < 3; i++) {
      const r = runners.nth(i);
      await ready(r);
      await r.getByRole('button', { name: /run/i }).first().click();
      for (const s of want[i]) await expect(r).toContainText(s, { timeout: 180_000 });
    }
    expect(errors).toEqual([]);
  });
});
