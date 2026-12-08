import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/building-blocks/the-residual-stream-view/';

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

async function openHighway(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="rh-root"]');
  await ready(w);
  await expect(t(w, 'rh-loading')).toHaveCount(0);
  return w;
}

// Expected values come from an independent NumPy forward pass over the same weights (model.py in the lesson's scratch).
test.describe('P10.A4 highway widget', () => {
  test('lens and lengths along the road for "To be, or not to b"', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await openHighway(page);
    const expectTop = [['b', '95.7%', '1.13'], ['b', '84.0%', '1.73'], ['b', '50.0%', '3.15'], ['o', '26.2%', '3.66'], ['e', '45.1%', '7.39']];
    for (let k = 0; k < 5; k++) {
      await t(w, `rh-step-${k}`).click();
      await expect(t(w, 'rh-lens-0')).toHaveText(expectTop[k][1]);
      await expect(w.locator('.rh-lens li').first().locator('.rh-ch')).toHaveText(expectTop[k][0]);
      await expect(t(w, 'rh-stream-len')).toContainText(expectTop[k][2]);
    }
    await expect(t(w, 'rh-write-len')).toContainText('6.23');
    await expect(t(w, 'rh-final')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('keyboard moves between steps, Back and Next work, presets change the text', async ({ page }) => {
    const w = await openHighway(page);
    await t(w, 'rh-step-0').focus();
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-step', '1');
    await expect(t(w, 'rh-step-1')).toBeFocused();
    await page.keyboard.press('End');
    await expect(w).toHaveAttribute('data-step', '4');
    await t(w, 'rh-back').click();
    await expect(w).toHaveAttribute('data-step', '3');
    await t(w, 'rh-next').click();
    await expect(w).toHaveAttribute('data-step', '4');
    await t(w, 'rh-preset-3').click(); // "The king "
    await expect(w).toHaveAttribute('data-step', '0');
    await t(w, 'rh-step-4').click();
    await expect(w.locator('.rh-lens li').first().locator('.rh-ch')).toHaveText('t');
    await t(w, 'rh-preset-1').click(); // "ROMEO." and a new line
    await t(w, 'rh-step-0').click();
    await expect(w.locator('.rh-lens li').first().locator('.rh-ch')).toHaveText('↵');
  });

  test('typed text works, unknown characters are dropped, empty text shows a hint', async ({ page }) => {
    const w = await openHighway(page);
    await t(w, 'rh-input').fill('Hello wör');
    await expect(w.getByText('1 character outside')).toBeVisible();
    await t(w, 'rh-step-4').click();
    const pct = await t(w, 'rh-lens-0').textContent();
    expect(pct).toMatch(/^\d+\.\d%$/);
    await t(w, 'rh-input').fill('');
    await expect(t(w, 'rh-empty')).toBeVisible();
    await expect(w.getByText('NaN')).toHaveCount(0);
  });

  test('Lite Mode: Play shows the last step at once', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
    const w = await openHighway(page);
    await t(w, 'rh-play').click();
    await expect(w).toHaveAttribute('data-step', '4');
  });

  test('Play steps through the writes and stops at the end', async ({ page }) => {
    const w = await openHighway(page);
    await t(w, 'rh-play').click();
    await expect(w).toHaveAttribute('data-step', '4', { timeout: 10000 });
  });
});

test.describe('P10.A4 contribution widget', () => {
  test('the lead of e over r splits into the parts of the lesson and sums to the model score', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.locator('[data-testid="rc-root"]');
    await ready(w);
    await expect(t(w, 'rc-loading')).toHaveCount(0);
    await t(w, 'rc-rival-1').click(); // r is the second likeliest
    const want = ['−0.26', '−0.06', '+0.61', '+0.11', '+0.40'];
    for (let k = 0; k < 5; k++) await expect(t(w, `rc-part-${k}`)).toHaveText(want[k]);
    await expect(t(w, 'rc-part-bias')).toHaveText('+0.45');
    await expect(t(w, 'rc-total')).toContainText('1.25');
    expect(errors).toEqual([]);
  });

  test('a single score: parts plus constant equal the score (e: 6.50)', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="rc-root"]');
    await ready(w);
    await expect(t(w, 'rc-total')).toContainText('6.5');
    const txt = (await t(w, 'rc-total').textContent()) ?? '';
    const nums = txt.match(/-?\d+\.\d+|−\d+\.\d+/g)!.map((s) => Number(s.replace('−', '-')));
    expect(Math.abs(nums[0] - nums[1])).toBeLessThan(0.006);
  });

  test('every preset and pick keeps the sum equal to the score', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="rc-root"]');
    await ready(w);
    for (let p = 0; p < 4; p++) {
      await t(w, `rc-preset-${p}`).click();
      for (let r = 0; r < 5; r++) {
        await t(w, `rc-pick-${r}`).click();
        const txt = (await t(w, 'rc-total').textContent()) ?? '';
        const nums = txt.match(/[−-]?\d+\.\d+/g)!.map((s) => Number(s.replace('−', '-')));
        expect(Math.abs(nums[0] - nums[1])).toBeLessThan(0.0101);
      }
    }
  });
});

test.describe('P10.A4 GPT-2 lens table', () => {
  test('shows the Eiffel rows of the lesson and steps by keyboard and buttons', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="rg-root"]');
    await ready(w);
    await expect(t(w, 'rg-top-10')).toContainText('London');
    await expect(t(w, 'rg-top-11')).toContainText('Paris');
    await expect(t(w, 'rg-top-12')).toContainText('Paris');
    await expect(t(w, 'rg-top-12')).toContainText('6%');
    await expect(t(w, 'rg-top-8')).toContainText('Ing');
    await t(w, 'rg-row-3').click();
    await expect(w).toHaveAttribute('data-block', '3');
    await t(w, 'rg-next').click();
    await expect(w).toHaveAttribute('data-block', '4');
    await t(w, 'rg-back').click();
    await t(w, 'rg-back').click();
    await expect(w).toHaveAttribute('data-block', '2');
    await expect(t(w, 'rg-norm')).toContainText('54.0');
    await t(w, 'rg-prompt-0').click();
    await expect(t(w, 'rg-top-10')).toContainText('France');
  });
});
