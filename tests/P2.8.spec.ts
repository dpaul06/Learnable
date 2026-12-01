import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/tools/tooling-git-environments-hugging-face-hub/';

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

test.describe('P2.8 Tooling: Git, environments, Hugging Face Hub', () => {
  test('P2.8 lesson page loads with its sections, quiz and no sideways overflow', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('Tooling: Git, environments, Hugging Face Hub');
    for (const h of ['Why every project needs its own environment', 'venv and pip: the built-in way', 'conda and uv: two other tools',
      'Git: a save point for every version', 'The Hugging Face Hub: pretrained models', 'Load a model in 5 lines', 'Common mistakes',
      'Check yourself', 'Exercises', 'Interview questions']) {
      await expect(page.getByRole('heading', { name: h, exact: true })).toBeVisible();
    }
    // Wide commands scroll inside their own box; the page itself never scrolls sideways.
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    expect(await page.locator('.quiz, [data-quiz]').count()).toBeGreaterThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('P2.8 the Colab link points at the notebook that exists in the repository, with saved outputs', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const href = await page.getByRole('link', { name: /open it in Colab/i }).getAttribute('href');
    expect(href).toBe('https://colab.research.google.com/github/dpaul06/Learnable/blob/main/notebooks/P2.8-tooling-git-environments-hugging-face-hub.ipynb');
    const nb = JSON.parse(readFileSync('notebooks/P2.8-tooling-git-environments-hugging-face-hub.ipynb', 'utf8'));
    const text = JSON.stringify(nb);
    expect(text).toContain('0.9998805522918701');
    expect(text).toContain('714eb0fa89d2f80546fda750413ed43d93601a13');
    // The lesson quotes the same pipeline output as the notebook.
    const body = await page.locator('main').innerText();
    expect(body).toContain("'score': 0.9998805522918701");
    expect(body).toContain('714eb0fa89d2f80546fda750413ed43d93601a13');
  });

  test('P2.8 it keeps the promises made in P0.4 and the lesson links to real lessons', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const body = await page.locator('main').innerText();
    for (const w of ['venv', 'conda', 'uv', 'requirements.txt', '.gitignore', 'revision', 'trust_remote_code', 'safetensors', 'revoke', 'P1.G3', 'P5.10']) {
      expect(body).toContain(w);
    }
  });

  test('P2.8 the pickle cell runs in the browser and prints what the lesson shows', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS && !process.env.P28_NETWORK, 'Downloads ~6 MB of Python from a CDN; set NETWORK_TESTS=1 to run.');
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    const runner = page.locator('.runner').first();
    await ready(runner);
    await runner.getByRole('button', { name: /run/i }).first().click();
    await expect(runner).toContainText('this code ran while loading the data', { timeout: 180_000 });
    await expect(runner).toContainText('loaded value: None');
    expect(errors).toEqual([]);
  });
});
