import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/ml/classic-algorithms/decision-trees/';
const ref = JSON.parse(readFileSync('tests/data/P3.B3-sklearn.json', 'utf8'));

/** Scroll a widget into view and wait until its JavaScript has loaded (Astro removes `ssr` from the island). */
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

async function widget(page: Page) {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.tcr');
  await ready(w);
  return w;
}
const t = (page: Page, id: string) => page.getByTestId(id);
async function setDepth(page: Page, v: number) {
  await page.getByLabel('Maximum depth').fill(String(v));
}
/** Parse the widget's `data-splits` text ("x2 <= 4.90; x1 <= 7.75; ...") into sorted [feature, threshold] pairs. */
async function splitsOf(w: Locator) {
  const s = (await w.getAttribute('data-splits')) ?? '';
  return s.split('; ').filter(Boolean).map((q) => {
    const m = /x(\d) <= ([\d.]+)/.exec(q)!;
    return [Number(m[1]), Number(m[2])] as [number, number];
  }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

test.describe('P3.B3 Decision trees', () => {
  test('P3.B3 the lesson page loads with its sections, quiz and no sideways overflow', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('Decision trees');
    for (const h of ['A tree is a chain of questions', 'How mixed is a group? Gini and entropy', 'Choosing the best question: a hand-worked example',
      'Questions about a number: try the midpoints', 'Growing the whole tree', 'Watch a tree cut the plane', 'Trees that predict a number',
      'How deep? Overfitting and stopping', 'Greedy is not the best possible tree', 'Strengths and weaknesses', 'Which features matter?',
      'A tree on the Titanic data', 'Try it', 'Check yourself', 'Exercises']) {
      await expect(page.getByRole('heading', { name: h, exact: true })).toBeVisible();
    }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    expect(await page.locator('.quiz, [data-quiz]').count()).toBeGreaterThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('P3.B3 the numbers the text quotes are on the page, and earlier promises are kept', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const body = await page.locator('main').innerText();
    for (const w of ['0.805', '0.634', '0.278', '0.214', '0.1875', '58', 'Hyafil and Rivest', 'XOR', 'NP-hard',
      '0.255', '0.758', 'cost-complexity', 'P1.E5', 'P3.B4', 'P3.B5', 'P3.A11', 'P3.A5', 'gradient descent', '172']) {
      expect(body).toContain(w);
    }
  });

  for (const crit of ['gini', 'entropy']) {
    test(`P3.B3 widget: ${crit} splits equal scikit-learn's at every depth`, async ({ page }) => {
      const errors = watchErrors(page);
      const w = await widget(page);
      if (crit === 'entropy') await t(page, 'tc-entropy').check();
      for (let d = 1; d <= 5; d++) {
        await setDepth(page, d);
        const exp = ref.trees[`${crit}-${d}`];
        expect(await splitsOf(w)).toEqual(exp.splits.map((s: [number, number]) => [s[0], s[1]]));
        await expect(t(page, 'tc-leaves')).toHaveText(String(exp.leaves));
        await expect(t(page, 'tc-acc')).toHaveText(String(parseFloat(exp.accuracy.toFixed(3))));
      }
      expect(errors).toEqual([]);
    });
  }

  test('P3.B3 widget: stepping gives the accuracy and impurity quoted in the lesson', async ({ page }) => {
    const errors = watchErrors(page);
    await widget(page);
    await expect(t(page, 'tc-nsplits')).toHaveText('7');
    await expect(t(page, 'tc-acc')).toHaveText('1');
    await t(page, 'tc-restart').click();
    await expect(t(page, 'tc-nsplits')).toHaveText('0');
    await expect(t(page, 'tc-acc')).toHaveText('0.575');
    const acc = ['0.8', '0.875', '0.875', '0.95', '0.95', '0.975', '1'];
    const imp = ['0.32', '0.2', '0.158', '0.089', '0.075', '0.033', '0'];
    for (let k = 0; k < 7; k++) {
      await t(page, 'tc-step').click();
      await expect(t(page, 'tc-nsplits')).toHaveText(String(k + 1));
      await expect(t(page, 'tc-acc')).toHaveText(acc[k]);
      await expect(t(page, 'tc-leafimp')).toHaveText(imp[k]);
      if (k === 0) {
        const s = await t(page, 'tc-status').innerText();
        expect(s).toContain('x₂ ≤ 4.90');
        expect(s).toContain('0.489');
        expect(s).toContain('0.169');
      }
    }
    await expect(t(page, 'tc-step')).toBeDisabled();
    await t(page, 'tc-all').click();
    await expect(t(page, 'tc-nsplits')).toHaveText('7');
    expect(errors).toEqual([]);
  });

  test('P3.B3 widget: depth 1 to 4 give the quoted training accuracies; entropy root numbers', async ({ page }) => {
    await widget(page);
    const acc = ['0.8', '0.875', '0.95', '1'];
    for (let d = 1; d <= 4; d++) {
      await setDepth(page, d);
      await expect(t(page, 'tc-acc')).toHaveText(acc[d - 1]);
      await expect(t(page, 'tc-nsplits')).toHaveText(String([1, 3, 5, 7][d - 1]));
    }
    await setDepth(page, 5);
    await expect(t(page, 'tc-nsplits')).toHaveText('7');
    await t(page, 'tc-entropy').check();
    await t(page, 'tc-restart').click();
    await t(page, 'tc-step').click();
    const s = await t(page, 'tc-status').innerText();
    expect(s).toContain('0.984');
    expect(s).toContain('0.722');
    expect(s).toContain('0.262');
  });

  test('P3.B3 widget: the tree diagram has one node per box and nothing overflows at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const w = await widget(page);
    // 7 splits: 15 nodes in all
    expect(await page.locator('[data-testid^="tc-node-"]').count()).toBe(15);
    await t(page, 'tc-restart').click();
    expect(await page.locator('[data-testid^="tc-node-"]').count()).toBe(1);
    await t(page, 'tc-all').click();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
    for (const id of ['tc-plane', 'tc-tree']) {
      const b = await t(page, id).boundingBox();
      expect(b!.width).toBeLessThanOrEqual(360);
    }
    // no two node labels overlap in the diagram
    const rects = await page.locator('[data-testid^="tc-node-"] rect.node').evaluateAll((els) => els.map((e) => {
      const r = e.getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom];
    }));
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i], b = rects[j];
        const overlap = a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5;
        expect(overlap).toBe(false);
      }
    }
  });

  test('P3.B3 widget: node labels show two decimals, not truncated ones', async ({ page }) => {
    await widget(page);
    const labels = (await page.locator('[data-testid^="tc-node-"] text').allTextContents()).map((x) => x.trim());
    expect(labels).toContain('x₁ ≤ 4.95');
    expect(labels).toContain('x₂ ≤ 4.90');
    expect(labels).not.toContain('x₁ ≤ 4.9');
  });

  test('P3.B3 widget: node labels fit inside their boxes', async ({ page }) => {
    await widget(page);
    const bad = await page.evaluate(() => {
      const out: string[] = [];
      document.querySelectorAll('[data-testid^="tc-node-"]').forEach((g) => {
        const r = g.querySelector('rect')!.getBoundingClientRect();
        const tx = g.querySelector('text')!.getBoundingClientRect();
        if (tx.left < r.left - 0.5 || tx.right > r.right + 0.5) out.push(g.textContent ?? '');
      });
      return out;
    });
    expect(bad).toEqual([]);
  });

  test('P3.B3 widget: keyboard operation of the slider and buttons', async ({ page }) => {
    await widget(page);
    await page.getByLabel('Maximum depth').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.tcr')).toHaveAttribute('data-maxdepth', '3');
    await t(page, 'tc-restart').focus();
    await page.keyboard.press('Enter');
    await expect(t(page, 'tc-nsplits')).toHaveText('0');
    await t(page, 'tc-step').focus();
    await page.keyboard.press('Enter');
    await expect(t(page, 'tc-nsplits')).toHaveText('1');
  });

  test('P3.B3 widget: Lite Mode shows the finished tree at once and has no Play button', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
    await widget(page);
    await expect(page.locator('.tcr')).toHaveAttribute('data-lite', 'true');
    await expect(t(page, 'tc-play')).toHaveCount(0);
    await expect(t(page, 'tc-lite-note')).toBeVisible();
    await expect(t(page, 'tc-nsplits')).toHaveText('7');
    await expect(t(page, 'tc-acc')).toHaveText('1');
  });

  test('P3.B3 widget updates quickly', async ({ page }) => {
    await widget(page);
    const ms = await page.evaluate(async () => {
      const el = document.querySelector('.tcr input[type=range]') as HTMLInputElement;
      const t0 = performance.now();
      for (const v of [1, 5, 2, 4, 3]) {
        el.value = String(v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      }
      return (performance.now() - t0) / 5;
    });
    expect(ms).toBeLessThan(100);
  });

  test('P3.B3 widget: dark mode keeps the plane readable (regions and points have distinct colours)', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await widget(page);
    const fills = await page.evaluate(() => {
      const a = getComputedStyle(document.querySelector('.tcr .pt.a')!).fill;
      const b = getComputedStyle(document.querySelector('.tcr .pt.b')!).fill;
      return [a, b];
    });
    expect(fills[0]).not.toEqual(fills[1]);
  });
});
