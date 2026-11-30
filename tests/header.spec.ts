// The site header must fit on small phones: no squeezed buttons, no cut-off site name.
import { test, expect } from '@playwright/test';

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'sets its own viewport sizes; run once');
});

for (const width of [320, 360, 412, 768]) {
  test(`header fits at ${width} px: full site name, buttons at least 40 px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    for (const url of ['/', '/math/linear-algebra/dot-product/']) {
      await page.goto(url);
      const r = await page.evaluate(() => {
        const name = document.querySelector('.brand span')!;
        const buttons = [...document.querySelectorAll('header .icon-btn')].filter((b) => getComputedStyle(b).display !== 'none');
        return {
          truncated: name.scrollWidth > name.clientWidth,
          smallest: Math.min(...buttons.map((b) => b.getBoundingClientRect().width)),
          overflow: document.querySelector('.header-inner')!.scrollWidth > document.querySelector('.header-inner')!.clientWidth,
        };
      });
      expect(r.truncated, `${url}: site name cut off`).toBe(false);
      expect(r.smallest, `${url}: a header button was squeezed`).toBeGreaterThanOrEqual(40);
      expect(r.overflow, `${url}: header wider than the screen`).toBe(false);
    }
  });
}
