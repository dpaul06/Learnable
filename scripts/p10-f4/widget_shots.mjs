// Screenshots of the sizing widget in several states (writer's check). Usage: node widget_shots.mjs <outdir> <port>
import { chromium } from 'playwright';

const [out, port] = [process.argv[2], process.argv[3] ?? '4854'];
const url = `http://localhost:${port}/llm/efficiency-and-deployment/running-llms-locally/`;
const browser = await chromium.launch({ channel: 'chrome' });
const states = [
  ['default', async () => {}],
  ['offload72', async (p) => { await p.selectOption('[data-testid="lf-model"]', 'qwen2.5-72b'); }],
  ['nofit', async (p) => { await p.selectOption('[data-testid="lf-model"]', 'qwen2.5-72b'); await p.selectOption('[data-testid="lf-quant"]', 'f16'); }],
  ['cpu14', async (p) => { await p.selectOption('[data-testid="lf-model"]', 'qwen2.5-14b'); await p.selectOption('[data-testid="lf-machine"]', 'cpu'); await p.evaluate(() => { const el = document.querySelector('[data-testid="lf-ctx-slider"]'); el.value = '4'; el.dispatchEvent(new Event('input', { bubbles: true })); }); }],
  ['gpu-assump', async (p) => { await p.selectOption('[data-testid="lf-machine"]', 'mygpu'); await p.selectOption('[data-testid="lf-quant"]', 'q8_0'); await p.getByText('Assumptions you can change').click(); }],
];
for (const [scheme, vw, name] of [['dark', 360, 'phone-dark'], ['light', 360, 'phone-light'], ['light', 1280, 'desk-light']]) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: 900 }, colorScheme: scheme, deviceScaleFactor: 2 });
  for (const [sn, fn] of states) {
    const page = await ctx.newPage();
    await page.goto(url);
    const w = page.locator('[data-testid="lf-root"]');
    await w.scrollIntoViewIfNeeded();
    await page.locator('astro-island:not([ssr]):has([data-testid="lf-root"])').waitFor();
    await fn(page);
    await page.waitForTimeout(150);
    await w.screenshot({ path: `${out}/w-${name}-${sn}.png` });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
