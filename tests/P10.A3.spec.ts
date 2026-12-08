import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

type Tok = string | { b: string };
type Tz = { t: Tok[]; i?: number[] };
const DATA = JSON.parse(readFileSync('src/widgets/llm/tokQuirkData.json', 'utf8')) as {
  tokenizers: { id: string }[];
  languages: { code: string; text: string; chars: number; bytes: number; tok: Record<string, Tz> }[];
  quirks: { id: string; items: { text: string; tok: Record<string, Tz> }[] }[];
};
const { tokenizers: TOKENIZERS, languages: LANGUAGES, quirks: QUIRKS } = DATA;
const count = (l: { tok: Record<string, Tz> }, id: string) => l.tok[id].t.length;

const URL = '/llm/building-blocks/tokenization-quirks/';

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
const lang = (code: string) => LANGUAGES.find((l) => l.code === code)!;

test('P10.A3: the shipped data holds the numbers quoted in the lesson', () => {
  const en = lang('en');
  for (const k of TOKENIZERS) expect(count(en, k.id), `English ${k.id}`).toBe(14);
  expect(lang('hi').chars).toBe(53);
  expect(lang('hi').bytes).toBe(139);
  expect(TOKENIZERS.map((k) => count(lang('hi'), k.id))).toEqual([84, 55, 14, 58, 50]);
  expect(TOKENIZERS.map((k) => count(lang('ta'), k.id))).toEqual([228, 115, 28, 95, 95]);
  expect(lang('ta').bytes).toBe(228);
  expect(count(lang('es'), 'cl100k')).toBe(14);
  expect(count(lang('de'), 'cl100k')).toBe(14);
  expect(count(lang('es'), 'o200k')).toBe(13);
  expect(count(lang('de'), 'o200k')).toBe(12);
  expect(count(lang('zh'), 'qwen')).toBe(11);
  expect(count(lang('ar'), 'cl100k')).toBe(32);
  expect(count(lang('ar'), 'gpt2')).toBe(47);
  // tokens never exceed bytes
  for (const l of LANGUAGES) for (const k of TOKENIZERS) expect(count(l, k.id)).toBeLessThanOrEqual(l.bytes);
  // GPT-2 on Tamil: almost every token is part of a character
  const partial = lang('ta').tok.gpt2.t.filter((x) => typeof x !== 'string').length;
  expect(partial).toBe(219);
  // the pieces rebuild the sentence (valid-UTF-8 pieces only; the rest are bytes)
  for (const l of LANGUAGES) for (const k of TOKENIZERS) {
    const toks = l.tok[k.id].t;
    const bytes: number[] = [];
    for (const x of toks) {
      if (typeof x === 'string') bytes.push(...new TextEncoder().encode(x));
      else for (const h of x.b.match(/../g)!) bytes.push(parseInt(h, 16));
    }
    const text = new TextDecoder().decode(new Uint8Array(bytes));
    // Mistral adds a start-of-text space
    expect(k.id === 'mistral' ? text.replace(/^ /, '') : text, `${l.code} ${k.id}`).toBe(l.text);
  }
});

test('P10.A3: the quirk strings give the counts quoted in the lesson', () => {
  const get = (g: string, text: string, k: string) =>
    QUIRKS.find((x) => x.id === g)!.items.find((i) => i.text === text)!.tok[k];
  const strs = (g: string, text: string, k: string) => get(g, text, k).t.map((x) => (typeof x === 'string' ? x : '?'));
  expect(strs('numbers', '1234567', 'cl100k')).toEqual(['123', '456', '7']);
  expect(strs('numbers', '1234567', 'o200k')).toEqual(['123', '456', '7']);
  expect(strs('numbers', '1234567', 'qwen')).toHaveLength(7);
  expect(strs('numbers', '1,234,567', 'cl100k')).toEqual(['1', ',', '234', ',', '567']);
  expect(strs('numbers', '9.11 and 9.9', 'cl100k')).toEqual(['9', '.', '11', ' and', ' ', '9', '.', '9']);
  expect(get('numbers', '100 + 25 = 125', 'cl100k').t).toHaveLength(7);
  expect(get('numbers', '100 + 25 = 125', 'gpt2').t).toHaveLength(5);
  expect(strs('spaces', 'HELLO', 'cl100k')).toEqual(['HEL', 'LO']);
  expect(strs('spaces', 'HELLO', 'gpt2')).toEqual(['HE', 'LL', 'O']);
  expect(get('spaces', 'The capital of France is ', 'cl100k').i!.slice(-1)).toEqual([220]);
  expect(get('spaces', 'hello', 'cl100k').i).toEqual([15339]);
  expect(get('spaces', ' hello', 'cl100k').i).toEqual([24748]);
  expect(get('spaces', 'Hello', 'cl100k').i).toEqual([9906]);
  expect(get('spaces', ' Hello', 'cl100k').i).toEqual([22691]);
  expect(strs('spelling', 'strawberry', 'cl100k')).toEqual(['str', 'aw', 'berry']);
  expect(get('spelling', 'strawberry', 'cl100k').i).toEqual([496, 675, 15717]);
  for (const k of TOKENIZERS) expect(get('spelling', 's t r a w b e r r y', k.id).t).toHaveLength(10);
  expect(strs('spelling', 'yrrebwarts', 'cl100k')).toEqual(['yr', 'reb', 'warts']);
  expect(get('code', 'def f(x):\n    return x + 1', 'gpt2').t).toHaveLength(13);
  expect(get('code', 'def f(x):\n    return x + 1', 'cl100k').t).toHaveLength(10);
  expect(get('code', 'if x:\n        y = 1', 'gpt2').t).toHaveLength(14);
  expect(get('code', 'if x:\n        y = 1', 'cl100k').t).toHaveLength(8);
  expect(get('code', 'x=1;y=2', 'cl100k').t).toHaveLength(6);
  expect(get('rare', ' SolidGoldMagikarp', 'gpt2').i).toEqual([43453]);
  expect(get('rare', ' SolidGoldMagikarp', 'cl100k').t).toHaveLength(5);
  expect(get('unicode', 'caf\u00e9', 'cl100k').t).toHaveLength(2);
  expect(get('unicode', 'cafe\u0301', 'cl100k').t).toHaveLength(3);
  expect(TOKENIZERS.map((k) => get('unicode', '\u{1F468}\u200d\u{1F469}\u200d\u{1F467}', k.id).t.length)).toEqual([10, 13, 8, 15, 7]);
});

test('P10.A3: the worked example numbers', () => {
  expect(2 ** (120 / 84)).toBeCloseTo(2.69, 2);
  expect(2 ** (120 / 14)).toBeCloseTo(380.41, 2);
  expect(120 / 139).toBeCloseTo(0.863, 3);
  expect(2 ** (120 / 139)).toBeCloseTo(1.82, 2);
  expect(2 ** (120 / 14) / 2 ** (120 / 84)).toBeCloseTo(141, 0);
  expect(2 ** (100 / 14)).toBeCloseTo(141.3, 1);
  expect(100 / 71).toBeCloseTo(1.41, 2);
});

test('P10.A3: language widget switches language and tokenizer', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('[data-testid="tcl-root"]');
  await ready(w);
  // default: Hindi with cl100k
  await expect(t(w, 'tcl-n')).toHaveText('55');
  await expect(t(w, 'tcl-bytes')).toHaveText('139');
  await expect(t(w, 'tcl-chars')).toHaveText('53');
  await expect(t(w, 'tcl-ratio')).toHaveText('×3.9');
  await expect(t(w, 'tcl-token')).toHaveCount(55);
  await t(w, 'tcl-tok-o200k').click();
  await expect(t(w, 'tcl-n')).toHaveText('14');
  await expect(t(w, 'tcl-tok-o200k')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'tcl-tok-cl100k')).toHaveAttribute('aria-pressed', 'false');
  await expect(t(w, 'tcl-partial')).toHaveCount(0);
  await t(w, 'tcl-tok-gpt2').click();
  await t(w, 'tcl-lang-ta').click();
  await expect(t(w, 'tcl-n')).toHaveText('228');
  await expect(t(w, 'tcl-bytes')).toHaveText('228');
  await expect(t(w, 'tcl-partial')).toContainText('219 of the 228');
  await t(w, 'tcl-lang-en').click();
  await expect(t(w, 'tcl-ratio')).toHaveText('baseline');
  await expect(t(w, 'tcl-n')).toHaveText('14');
  // a bar row selects its language
  await t(w, 'tcl-row-ru').click();
  await expect(t(w, 'tcl-lang-ru')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'tcl-n')).toHaveText('62');
  expect(await t(w, 'tcl-row-ta').getAttribute('data-count')).toBe('228');
  // keyboard: a tokenizer button works with Enter
  await t(w, 'tcl-tok-qwen').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'tcl-n')).toHaveText('19');
  await expect(t(w, 'tcl-tok-qwen')).toBeFocused();
  expect(errors).toEqual([]);
});

test('P10.A3: language widget fits a phone and shows every row', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('[data-testid="tcl-root"]');
  await ready(w);
  for (const code of ['en', 'ta', 'hi']) {
    for (const k of TOKENIZERS) {
      await t(w, `tcl-lang-${code}`).click();
      await t(w, `tcl-tok-${k.id}`).click();
      const over = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(over, `${code} ${k.id}`).toBeLessThanOrEqual(0);
    }
  }
  await expect(w.locator('.row')).toHaveCount(16);
});

test('P10.A3: quirk widget cuts strings and shows IDs', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('[data-testid="tqe-root"]');
  await ready(w);
  await t(w, 'tqe-group-numbers').click();
  const counts = async () => (await t(w, 'tqe-count').allTextContents()).map((s) => s.split(' ')[0]);
  const first = await counts();
  expect(first).toHaveLength(8);
  // 1234567 is the fourth item: 3 tokens in cl100k, 7 in Qwen2.5
  expect(first[3]).toBe('3');
  await t(w, 'tqe-tok-qwen').click();
  expect((await counts())[3]).toBe('7');
  await t(w, 'tqe-tok-cl100k').click();
  await expect(t(w, 'tqe-id')).toHaveCount(0);
  await t(w, 'tqe-ids').click();
  await expect(t(w, 'tqe-ids')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'tqe-id').first()).toBeVisible();
  // spaces and capitals: the first four items are four different single tokens in cl100k
  await t(w, 'tqe-group-spaces').click();
  const ids = await w.locator('[data-testid="tqe-item"]').evaluateAll((els) =>
    els.slice(0, 4).map((e) => (e.querySelector('[data-testid="tqe-id"]') as HTMLElement).textContent));
  expect(ids).toEqual(['15339', '24748', '9906', '22691']);
  // rare tokens group
  await t(w, 'tqe-group-rare').click();
  await t(w, 'tqe-tok-gpt2').click();
  await expect(w.locator('[data-testid="tqe-count"]').first()).toHaveText('1 token');
  const over = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('P10.A3: every quirk group fits a phone with every tokenizer', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('[data-testid="tqe-root"]');
  await ready(w);
  await t(w, 'tqe-ids').click();
  for (const g of QUIRKS) {
    await t(w, `tqe-group-${g.id}`).click();
    for (const k of TOKENIZERS) {
      await t(w, `tqe-tok-${k.id}`).click();
      const over = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(over, `${g.id} ${k.id}`).toBeLessThanOrEqual(0);
    }
  }
});

test('P10.A3: the in-browser code cells run', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  test.setTimeout(300_000);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const runners = page.locator('.runner');
  const n = await runners.count();
  expect(n).toBeGreaterThanOrEqual(2);
  const r = runners.first();
  await ready(r);
  await r.getByRole('button', { name: /Run/ }).click();
  await expect(r.locator('.runner-out')).toContainText("1,234,567", { timeout: 60000 });
  await expect(r.locator('.runner-out')).toContainText(" left  ['123', '456', '7']");
  await expect(r.locator('.runner-out')).toContainText(" right ['1', '234', '567']");
  await expect(r.locator('.runner-out')).toContainText(" right ['8', '302', '080']");
  const r2 = runners.nth(1);
  await ready(r2);
  await r2.getByRole('button', { name: /Run/ }).click();
  await expect(r2).toContainText('380.41', { timeout: 60000 });
  await expect(r2).toContainText('0.863');
  await expect(r2).toContainText('53 chars, 139 bytes');
});
