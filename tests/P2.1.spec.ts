import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/tools/python-essentials-for-ml/';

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

const norm = (s: string) => s.split('\n').map((l) => l.trimEnd()).join('\n').trim();

test.describe('P2.1 Python essentials for ML', () => {
  test('P2.1 lesson page loads at its URL with its code cells, quiz and no overflow', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('Python essentials for ML');
    const cells = page.locator('.runner');
    expect(await cells.count()).toBeGreaterThanOrEqual(22);
    // The page itself never scrolls sideways; wide code scrolls inside its own box.
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    for (const h of ['Values and types', 'Variables are names, not boxes', 'Lists', 'Functions', 'Comprehensions', 'Classes',
      'Errors and exceptions', 'Practice: in-browser exercises', 'Mini project: a tiny word classifier', 'Exercises']) {
      await expect(page.getByRole('heading', { name: h, exact: true })).toBeVisible();
    }
    expect(await page.locator('.quiz, [data-quiz]').count()).toBeGreaterThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('P2.1 there are six Practice cells', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const practice = page.locator('.runner').filter({ hasText: /Practice \d/ });
    expect(await practice.count()).toBe(6);
  });

  test('P2.1 cells run in the browser and match the printed output', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS && !process.env.P21_NETWORK, 'Downloads ~6 MB of Python from a CDN; set NETWORK_TESTS=1 to run.');
    test.setTimeout(300_000);
    const errors = watchErrors(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: 'Code' }).first().click();
    const runners = page.locator('.runner');
    const n = await runners.count();
    let compared = 0;
    for (let i = 0; i < n; i++) {
      const r = runners.nth(i);
      const title = (await r.locator('.runner-title').innerText()).trim();
      if (/^Practice|^Exercise/.test(title)) continue;
      const expected = await r.evaluate((el) => {
        const island = el.closest('astro-island') ?? el;
        const next = island.nextElementSibling;
        return next && next.tagName === 'PRE' ? (next as HTMLElement).innerText : null;
      });
      if (expected === null) continue;
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      const out = r.locator('.runner-out');
      await expect(r.getByRole('button', { name: '▶ Run' })).toBeEnabled({ timeout: 120_000 });
      await expect(out).not.toContainText('Downloading Python');
      expect(norm(await out.innerText()), `cell "${title}"`).toBe(norm(expected));
      compared++;
    }
    expect(compared).toBeGreaterThanOrEqual(15);
    expect(errors).toEqual([]);
  });

  test('P2.1 practice solutions give the stated output', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS && !process.env.P21_NETWORK, 'Downloads ~6 MB of Python from a CDN; set NETWORK_TESTS=1 to run.');
    test.setTimeout(300_000);
    await page.goto(URL, { waitUntil: 'networkidle' });
    const cases: [string, string, string][] = [
      ['Practice 1', 'correct = 87\ntotal = 120\nprint(f"Accuracy: {correct / total:.1%}")', 'Accuracy: 72.5%'],
      ['Practice 2', 'a = list(range(10, 20))\nprint(a[-3:])\nprint(a[::2])', '[17, 18, 19]\n[10, 12, 14, 16, 18]'],
      ['Practice 3', 'counts = {}\nfor ch in "banana":\n    counts[ch] = counts.get(ch, 0) + 1\nprint(counts)', "{'b': 1, 'a': 3, 'n': 2}"],
      ['Practice 4', 'def normalize(xs):\n    lo, hi = min(xs), max(xs)\n    return [(x - lo) / (hi - lo) for x in xs]\nprint(normalize([2, 4, 6, 10]))', '[0.0, 0.25, 0.5, 1.0]'],
      ['Practice 5', 'class RunningMean:\n    def __init__(self):\n        self.total = 0.0\n        self.count = 0\n    def add(self, x):\n        self.total += x\n        self.count += 1\n    def mean(self):\n        return self.total / self.count\nrm = RunningMean()\nfor x in [2, 4, 9]:\n    rm.add(x)\nprint(rm.count, rm.mean())', '3 5.0'],
      ['Practice 6', 'scores = [3, 1, 2]\nbackup = scores.copy()\nscores.sort()\nprint(backup, scores)', '[3, 1, 2] [1, 2, 3]'],
    ];
    for (const [title, code, expected] of cases) {
      const r = page.locator('.runner').filter({ hasText: title }).first();
      await ready(r);
      await r.locator('textarea').fill(code);
      await r.getByRole('button', { name: /Run/ }).click();
      const out = r.locator('.runner-out');
      await expect(out).toContainText(expected.split('\n')[0], { timeout: 120_000 });
      expect(norm(await out.innerText()), title).toBe(expected);
    }
    // Practice 6 as written (the bug) shows the aliasing: both lists sorted.
    const six = page.locator('.runner').filter({ hasText: 'Practice 6' }).first();
    await six.getByRole('button', { name: /Reset/ }).click();
    await six.getByRole('button', { name: /Run/ }).click();
    await expect(six.locator('.runner-out')).toHaveText(/\[1, 2, 3\] \[1, 2, 3\]/, { timeout: 60_000 });
  });
});
