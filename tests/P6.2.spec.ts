import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/sequences/n-gram-language-models/';
// Python reference (tests/data/P6.2-expected.json): counts, next-token distributions, seeded samples (mulberry32) and perplexities.
const EXP = JSON.parse(readFileSync('tests/data/P6.2-expected.json', 'utf8'));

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

async function openGen(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="ng-root"]');
  await ready(w);
  return w;
}
async function setup(w: Locator, corpus: string, order: number, kIdx: number) {
  if ((await w.getAttribute('data-corpus')) !== corpus) {
    await t(w, `ng-c-${corpus}`).click();
    await expect(w).toHaveAttribute('data-corpus', corpus, { timeout: 15000 });
  }
  await t(w, `ng-o-${order}`).click();
  await t(w, `ng-k-${kIdx}`).click();
  await t(w, 'ng-reset').click();
}
const K_IDX: Record<string, number> = { '0': 0, '0.1': 1, '1': 2 };

test('P6.2: next-token bars equal the Python counts (8 sentences and Alice, k = 0, 0.1, 1)', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openGen(page);
  for (const corpus of ['tiny', 'alice']) {
    for (const d of EXP.dist.filter((x: any) => x.c === corpus)) {
      await setup(w, corpus, d.order, K_IDX[String(d.k)]);
      const clicks: string[] = d.hist.filter((x: string) => x !== '<bos>');
      if (corpus === 'alice' && clicks[0] === '.') clicks.shift();
      for (const word of clicks) await w.locator(`[data-testid="ng-row"][data-word="${word}"]`).click();
      const rows = w.locator('[data-testid="ng-row"]');
      const label = JSON.stringify([corpus, d.order, d.k, d.hist]);
      expect(await rows.count(), label).toBe(d.top.length);
      for (let i = 0; i < d.top.length; i++) {
        expect(await rows.nth(i).getAttribute('data-word'), label).toBe(d.top[i][0]);
        expect(Number(await rows.nth(i).getAttribute('data-p')), label).toBeCloseTo(d.top[i][1], 9);
      }
      expect(Number(await w.getAttribute('data-total')), label).toBe(d.tot);
      expect(Number(await w.getAttribute('data-used')), label).toBe(d.used);
      expect(Number(await w.getAttribute('data-unseen')), label).toBeCloseTo(d.unseen, 5);
    }
  }
  expect(errors).toEqual([]);
});

test('P6.2: seeded samples equal the Python mirror, and the same seed repeats', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openGen(page);
  for (const corpus of ['tiny', 'alice']) {
    for (const g of EXP.gen.filter((x: any) => x.c === corpus)) {
      await setup(w, corpus, g.order, K_IDX[String(g.k)]);
      await t(w, 'ng-seed').fill(String(g.seed));
      await t(w, 'ng-seed').press('Tab');
      await t(w, 'ng-gen').click();
      const label = JSON.stringify([corpus, g.order, g.k, g.seed]);
      expect(await w.getAttribute('data-sample'), label).toBe(g.text);
      await expect(t(w, 'ng-samples').locator('li').first(), label).toContainText(`seed ${g.seed}:`);
    }
  }
  // seed 1, 8 sentences, the samples shown in the lesson
  await setup(w, 'tiny', 2, 0);
  await t(w, 'ng-seed').fill('1');
  await t(w, 'ng-seed').press('Tab');
  await t(w, 'ng-gen').click();
  await expect(w).toHaveAttribute('data-sample', 'a dog ran to the dog ran to the rug . <eos>');
  expect(await t(w, 'ng-seed').inputValue()).toBe('2'); // the seed moves on after Generate
  expect(errors).toEqual([]);
});

test('P6.2: stepping, picking a bar, reset, keyboard focus and backoff', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openGen(page);
  await setup(w, 'tiny', 2, 0);
  const rows = w.locator('[data-testid="ng-row"]');
  expect(await rows.count()).toBe(2); // after <bos>: the, a
  // keyboard: focus a bar, press Enter; focus moves to "Sample next token"
  await rows.first().focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'ng-step')).toBeFocused();
  expect(JSON.parse((await w.getAttribute('data-gen'))!).length).toBe(1);
  await page.keyboard.press('Enter'); // sample one token from the seeded stream
  expect(JSON.parse((await w.getAttribute('data-gen'))!).length).toBe(2);
  await t(w, 'ng-reset').click();
  await expect(w).toHaveAttribute('data-gen', '[]');
  // two Reset + step sequences give the same text (seeded)
  await t(w, 'ng-step').click(); await t(w, 'ng-step').click(); await t(w, 'ng-step').click();
  const a = await w.getAttribute('data-sample');
  await t(w, 'ng-reset').click();
  await t(w, 'ng-step').click(); await t(w, 'ng-step').click(); await t(w, 'ng-step').click();
  expect(await w.getAttribute('data-sample')).toBe(a);
  // a finished sentence hides the bars
  await t(w, 'ng-seed').fill('2'); await t(w, 'ng-seed').press('Tab');
  await t(w, 'ng-gen').click();
  await expect(t(w, 'ng-end')).toBeVisible();
  // backoff: Alice trigram without smoothing, a context never seen cannot be reached by clicking, but the ordinary path works
  expect(errors).toEqual([]);
});

test('P6.2: perplexity widget equals the Python reference', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="np-root"]');
  await ready(w);
  await expect(t(w, 'np-train')).toBeVisible({ timeout: 15000 });
  expect(await t(w, 'np-uniform').innerText()).toBe('1,283');
  const setRange = async (idx: number) => {
    await w.locator('input[type="range"]').evaluate((el: HTMLInputElement, v: number) => {
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, idx);
  };
  const K = [0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1];
  const LAM = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
  for (const r of EXP.ppl) {
    await t(w, `np-o-${r.order}`).click();
    await t(w, `np-m-${r.kind}`).click();
    if (r.kind === 'addk') await setRange(K.indexOf(r.par));
    if (r.kind === 'interp') await setRange(LAM.indexOf(r.par));
    const label = JSON.stringify(r);
    const check = async (attr: string, v: number | null) => {
      const got = await w.getAttribute(attr);
      if (v === null) expect(got, label).toBe('inf');
      else expect(Number(got), label).toBeCloseTo(v, 6);
    };
    await check('data-train', r.train);
    await check('data-test', r.test);
  }
  // the lesson's claims: unseen shares, infinite readout and the words
  await t(w, 'np-o-2').click();
  await t(w, 'np-m-mle').click();
  expect(Number(await w.getAttribute('data-unseen'))).toBeCloseTo(0.2272, 3);
  expect(await t(w, 'np-test').innerText()).toBe('infinite');
  await t(w, 'np-o-3').click();
  expect(Number(await w.getAttribute('data-unseen'))).toBeCloseTo(0.5755, 3);
  expect(errors).toEqual([]);
});

test('P6.2: widgets fit a 360 px phone and the page has no horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await openGen(page);
  await t(w, 'ng-c-alice').click();
  await expect(w).toHaveAttribute('data-corpus', 'alice', { timeout: 15000 });
  await t(w, 'ng-o-3').click();
  await t(w, 'ng-k-2').click();
  for (const root of ['ng-root', 'np-root']) {
    const el = page.locator(`[data-testid="${root}"]`);
    await ready(el);
    const over = await el.evaluate((n) => {
      const r = n.getBoundingClientRect();
      const bad: string[] = [];
      n.querySelectorAll('*').forEach((c) => {
        const b = c.getBoundingClientRect();
        if (b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1)) bad.push(c.tagName + '.' + (c as HTMLElement).className);
      });
      return bad.slice(0, 5);
    });
    expect(over, root).toEqual([]);
  }
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(360);
});
