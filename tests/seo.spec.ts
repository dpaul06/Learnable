// Search-engine and link-preview checks. These only need one screen size.
import { test, expect } from '@playwright/test';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'SEO checks run once, on the desktop project');
});

// Every built lesson page (dist/<path>/index.html), found from the build output.
function lessonPaths(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f === 'index.html') out.push('/' + relative('dist', dir).replace(/\\/g, '/') + '/');
    }
  };
  for (const top of ['start', 'math', 'neural-networks']) walk(join('dist', top));
  return out;
}

test('robots.txt allows crawling and points to the sitemap', async ({ request }) => {
  const res = await request.get('/robots.txt');
  expect(res.status()).toBe(200);
  const text = await res.text();
  expect(text).toContain('User-agent: *');
  expect(text).toMatch(/^Sitemap: https?:\/\/\S+\/sitemap-index\.xml$/m);
  expect(text).not.toContain('Disallow: /progress');
});

test('the sitemap lists lessons but not the personal progress or search pages', async ({ request }) => {
  const xml = await (await request.get('/sitemap-0.xml')).text();
  expect(xml).toContain('/math/linear-algebra/dot-product/');
  expect(xml).not.toContain('/progress/');
  expect(xml).not.toContain('/search/');
});

test('progress, search and 404 pages are noindex; lessons and home are indexable', async ({ page }) => {
  for (const url of ['/progress/', '/search/', '/404.html']) {
    await page.goto(url);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  }
  for (const url of ['/', '/curriculum/', '/math/linear-algebra/dot-product/']) {
    await page.goto(url);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  }
});

test('home page has share tags and WebSite + Course structured data', async ({ page, request }) => {
  await page.goto('/');
  const og = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(og).toMatch(/\/og\/default\.png$/);
  const img = await request.get(new URL(og!).pathname);
  expect(img.headers()['content-type']).toContain('image/png');
  const data = await page.locator('script[type="application/ld+json"]').allTextContents();
  const types = data.map((d) => JSON.parse(d)['@type']);
  expect(types).toEqual(expect.arrayContaining(['WebSite', 'Course']));
});

test('every lesson has full share tags, its own 1200×630 preview image and valid structured data', async ({ page, request }) => {
  const paths = lessonPaths();
  expect(paths.length).toBeGreaterThan(10);
  for (const path of paths) {
    await page.goto(path);
    const meta = async (sel: string) => page.locator(sel).first().getAttribute('content');
    expect(await meta('meta[property="og:type"]'), path).toBe('article');
    expect(await meta('meta[property="og:url"]'), path).toMatch(new RegExp(`${path.replace(/\//g, '\\/')}$`));
    expect(await meta('meta[name="twitter:card"]'), path).toBe('summary_large_image');
    const desc = (await meta('meta[name="description"]'))!;
    expect(desc, `${path}: description must be plain text`).not.toMatch(/\$|\\[a-z]+|`/);
    expect(desc.length, `${path}: description length`).toBeGreaterThan(50);
    expect(await meta('meta[property="article:modified_time"]'), path).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const og = (await meta('meta[property="og:image"]'))!;
    expect(og, path).toContain(`/og${path.slice(0, -1)}.png`);
    const img = await request.get(new URL(og).pathname);
    expect(img.status(), og).toBe(200);
    const buf = await img.body();
    // PNG header: width and height are big-endian at bytes 16..23.
    expect([buf.readUInt32BE(16), buf.readUInt32BE(20)], og).toEqual([1200, 630]);

    const blocks = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t));
    const lesson = blocks.find((b) => b['@type'] === 'LearningResource');
    const crumbs = blocks.find((b) => b['@type'] === 'BreadcrumbList');
    expect(lesson, path).toBeTruthy();
    expect(lesson.name, path).not.toMatch(/\$/);
    expect(lesson.timeRequired, path).toMatch(/^PT\d+M$/);
    expect(lesson.isAccessibleForFree, path).toBe(true);
    expect(lesson.teaches.length, path).toBeGreaterThan(0);
    expect(crumbs.itemListElement.at(-1).item, path).toMatch(new RegExp(`${path.replace(/\//g, '\\/')}$`));
  }
});
