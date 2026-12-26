// Explainer videos (VideoExplainer): nothing loads from YouTube until Play is pressed,
// Play swaps in the privacy-enhanced (youtube-nocookie.com) player, Lite Mode keeps only the link,
// and the transcript is in the page. Requests to YouTube are blocked so the tests stay offline.
import { test, expect, type Page } from '@playwright/test';

const LESSONS = [
  { id: 'P1.F3', url: '/math/optimization/gradient-descent/', youtubeId: 'uQAu-WO3Pok' },
  { id: 'P7.3', url: '/transformers/queries-keys-and-values-step-by-step/', youtubeId: 'X0iOAtnBBqg' },
  { id: 'P10.C2', url: '/llm/modern-architecture/the-kv-cache/', youtubeId: 'yi3x_i_cnQs' },
  { id: 'P0.1', url: '/start/what-is-ai-ml-dl/', youtubeId: 'SPZw1lUSIQg' },
  { id: 'P0.2', url: '/start/how-machines-learn/', youtubeId: 'nt4PYdxGUEI' },
  { id: 'P0.2', url: '/start/how-machines-learn/', youtubeId: 'jad3QejDH9s' },
  { id: 'P0.3', url: '/start/kinds-of-learning/', youtubeId: '6w0asTiVqkU' },
  { id: 'P0.4', url: '/start/your-toolkit/', youtubeId: 'qPi4gYbgL2Q' },
  { id: 'P0.4', url: '/start/your-toolkit/', youtubeId: 'eV8W4oKJ9Oc' },
  { id: 'P0.5', url: '/start/how-to-use-this-site/', youtubeId: 'GfoVb7HbmCE' },
  { id: 'P1.A1', url: '/math/precalculus/functions-and-graphs/', youtubeId: 'XC0RbxBP4OE' },
  { id: 'P1.A1', url: '/math/precalculus/functions-and-graphs/', youtubeId: 'fQtLg8jImTE' },
  { id: 'P1.A1', url: '/math/precalculus/functions-and-graphs/', youtubeId: 'KhUJY2RvHTQ' },
  { id: 'P1.A2', url: '/math/precalculus/exponents-and-logarithms/', youtubeId: 'pIavrXH76yQ' },
  { id: 'P1.A2', url: '/math/precalculus/exponents-and-logarithms/', youtubeId: 'eHk1ASoj7n8' },
  { id: 'P1.A2', url: '/math/precalculus/exponents-and-logarithms/', youtubeId: 'E4kpxn_JlN4' },
  { id: 'P1.A3', url: '/math/precalculus/summation-and-products/', youtubeId: 'KVTUImlG1tE' },
  { id: 'P1.A3', url: '/math/precalculus/summation-and-products/', youtubeId: 'ExVEaKn-1zQ' },
  { id: 'P1.A4', url: '/math/precalculus/sets-and-notation/', youtubeId: 'N1y3CB8XUdE' },
  { id: 'P1.A4', url: '/math/precalculus/sets-and-notation/', youtubeId: '28Jvpz-Xbi4' },
  { id: 'P1.A5', url: '/math/precalculus/sigmoid-and-tanh/', youtubeId: 'G_qXlqpAISo' },
  { id: 'P1.A5', url: '/math/precalculus/sigmoid-and-tanh/', youtubeId: 'yCdQXAu4QbM' },
  { id: 'P1.B1', url: '/math/linear-algebra/scalars-vectors-and-spaces/', youtubeId: 'TwOP_EqQ-ek' },
  { id: 'P1.B1', url: '/math/linear-algebra/scalars-vectors-and-spaces/', youtubeId: 'iQ1iDeXDyBg' },
  { id: 'P1.B2', url: '/math/linear-algebra/vector-operations/', youtubeId: 'pgkjlTYgfz0' },
  { id: 'P1.B2', url: '/math/linear-algebra/vector-operations/', youtubeId: 'Crn8DygwFSg' },
  { id: 'P1.B3', url: '/math/linear-algebra/dot-product/', youtubeId: 'SsE9qPkKveg' },
  { id: 'P1.B3', url: '/math/linear-algebra/dot-product/', youtubeId: 'EHXIQyACIUc' },
  { id: 'P1.B4', url: '/math/linear-algebra/norms-and-distances/', youtubeId: 'KSRqjhtnJJ4' },
  { id: 'P1.B4', url: '/math/linear-algebra/norms-and-distances/', youtubeId: 'gOjEoCwNaZM' },
  { id: 'P1.B5', url: '/math/linear-algebra/matrices-as-data-and-as-transformations/', youtubeId: '8olHAYyvAOM' },
  { id: 'P1.B5', url: '/math/linear-algebra/matrices-as-data-and-as-transformations/', youtubeId: 'pZi1RVQ-aKE' },
  { id: 'P1.B5', url: '/math/linear-algebra/matrices-as-data-and-as-transformations/', youtubeId: 'rLUTzoKq_W0' },
  { id: 'P1.B6', url: '/math/linear-algebra/matrix-multiplication/', youtubeId: 'ywtLwjkMe_0' },
  { id: 'P1.B6', url: '/math/linear-algebra/matrix-multiplication/', youtubeId: 'K4SYveQtRn8' },
  { id: 'P1.B6', url: '/math/linear-algebra/matrix-multiplication/', youtubeId: 'L1s8nRACKEM' },
  { id: 'P1.B8', url: '/math/linear-algebra/the-determinant/', youtubeId: 'g9XtK5igwZM' },
  { id: 'P1.B8', url: '/math/linear-algebra/the-determinant/', youtubeId: 'lzLceMe4_G4' },
  { id: 'P1.B8', url: '/math/linear-algebra/the-determinant/', youtubeId: 'GVJWNylzMQg' },
  { id: 'P1.B9', url: '/math/linear-algebra/inverse-and-linear-systems/', youtubeId: 'D9i6B0HiYvo' },
  { id: 'P1.B9', url: '/math/linear-algebra/inverse-and-linear-systems/', youtubeId: 'LSPTgGBAXDY' },
  { id: 'P1.B9', url: '/math/linear-algebra/inverse-and-linear-systems/', youtubeId: 'AYmfi40aNV4' },
  { id: 'P1.B10', url: '/math/linear-algebra/transpose-symmetric-and-orthogonal-matrices/', youtubeId: 'uLiQ2qHL4vc' },
  { id: 'P1.B10', url: '/math/linear-algebra/transpose-symmetric-and-orthogonal-matrices/', youtubeId: 'C8wSpy_aXvk' },
  { id: 'P1.B10', url: '/math/linear-algebra/transpose-symmetric-and-orthogonal-matrices/', youtubeId: 'vdSqPnN4djI' },
  { id: 'P1.B11', url: '/math/linear-algebra/projections-and-least-squares/', youtubeId: 'svYDk76zJn0' },
  { id: 'P1.B11', url: '/math/linear-algebra/projections-and-least-squares/', youtubeId: 'Ec1JeLr8V8Y' },
  { id: 'P1.B11', url: '/math/linear-algebra/projections-and-least-squares/', youtubeId: '6dQmS84av5w' },
  { id: 'P1.B12', url: '/math/linear-algebra/eigenvalues-and-eigenvectors/', youtubeId: 'hnXXWvbfvMk' },
  { id: 'P1.B12', url: '/math/linear-algebra/eigenvalues-and-eigenvectors/', youtubeId: 'tDUT7CrQ0wo' },
  { id: 'P1.B12', url: '/math/linear-algebra/eigenvalues-and-eigenvectors/', youtubeId: 'ZUscqZ__rBg' },
  { id: 'P1.B12', url: '/math/linear-algebra/eigenvalues-and-eigenvectors/', youtubeId: 'QAi0VzoA1hI' },
  { id: 'P1.B13', url: '/math/linear-algebra/singular-value-decomposition/', youtubeId: 'XP3BlWjPXcc' },
  { id: 'P1.B13', url: '/math/linear-algebra/singular-value-decomposition/', youtubeId: 'ZJEKu8R9wxs' },
  { id: 'P1.B13', url: '/math/linear-algebra/singular-value-decomposition/', youtubeId: '4jy0M2s8gFU' },
  { id: 'P1.B14', url: '/math/linear-algebra/tensors-shapes-and-broadcasting/', youtubeId: 'gH3VBtibFbg' },
  { id: 'P1.B14', url: '/math/linear-algebra/tensors-shapes-and-broadcasting/', youtubeId: 'sHK1wsCw39M' },
  { id: 'P1.B14', url: '/math/linear-algebra/tensors-shapes-and-broadcasting/', youtubeId: 'LWJEa5XPGvA' },
  { id: 'P1.B15', url: '/math/linear-algebra/linear-algebra-in-neural-nets-a-map/', youtubeId: 'P0wiunQhLJ4' },
  { id: 'P1.B15', url: '/math/linear-algebra/linear-algebra-in-neural-nets-a-map/', youtubeId: 'jrm2bFLFzNE' },
  { id: 'P1.C1', url: '/math/calculus/rates-of-change-and-the-derivative/', youtubeId: 'mApJGLPGBH4' },
  { id: 'P1.C1', url: '/math/calculus/rates-of-change-and-the-derivative/', youtubeId: 'DAhdNJB09i8' },
  { id: 'P1.C1', url: '/math/calculus/rates-of-change-and-the-derivative/', youtubeId: 'g_yOp-5DbPI' },
  { id: 'P1.B7', url: '/math/linear-algebra/span-independence-basis-and-rank/', youtubeId: 'Mnv4yWF7dMI' },
  { id: 'P1.B7', url: '/math/linear-algebra/span-independence-basis-and-rank/', youtubeId: 'L8G9o4UdMOo' },
  { id: 'P1.B7', url: '/math/linear-algebra/span-independence-basis-and-rank/', youtubeId: 'iHWwENhf0GI' },
  { id: 'P1.C2', url: '/math/calculus/derivative-rules/', youtubeId: 'tsYxRaH12TE' },
  { id: 'P1.C2', url: '/math/calculus/derivative-rules/', youtubeId: 'hCcTDJLH4Kg' },
  { id: 'P1.C2', url: '/math/calculus/derivative-rules/', youtubeId: '6VMuUPOtt6Q' },
  { id: 'P1.C3', url: '/math/calculus/the-chain-rule/', youtubeId: 'g3-TWQUccpc' },
  { id: 'P1.C3', url: '/math/calculus/the-chain-rule/', youtubeId: 'RsTZWa76vhE' },
  { id: 'P1.C3', url: '/math/calculus/the-chain-rule/', youtubeId: 'cViYfq5xKVc' },
  { id: 'P1.C4', url: '/math/calculus/partial-derivatives/', youtubeId: 'fwHdL_JxxTo' },
  { id: 'P1.C4', url: '/math/calculus/partial-derivatives/', youtubeId: 'KZkL2YEQUHQ' },
  { id: 'P1.C4', url: '/math/calculus/partial-derivatives/', youtubeId: 'S360mTJab78' },
  { id: 'P1.C5', url: '/math/calculus/the-gradient/', youtubeId: 'Ezer8gdrJ_0' },
  { id: 'P1.C5', url: '/math/calculus/the-gradient/', youtubeId: 'tr_0NnzeQq0' },
  { id: 'P1.C5', url: '/math/calculus/the-gradient/', youtubeId: 'hwQHu__tzyc' },
  { id: 'P1.C6', url: '/math/calculus/directional-derivatives/', youtubeId: '7QOzSpUjCTw' },
  { id: 'P1.C6', url: '/math/calculus/directional-derivatives/', youtubeId: 'kWkiSwq0N-M' },
  { id: 'P1.C6', url: '/math/calculus/directional-derivatives/', youtubeId: 'XCUbGgvv_pM' },
  { id: 'P1.C7', url: '/math/calculus/vector-functions-and-the-jacobian/', youtubeId: 'laO5QuwBpU0' },
  { id: 'P1.C7', url: '/math/calculus/vector-functions-and-the-jacobian/', youtubeId: 'QD4ScS9s1ek' },
  { id: 'P1.C7', url: '/math/calculus/vector-functions-and-the-jacobian/', youtubeId: 'n3s3nu9e0f8' },
  { id: 'P1.C7', url: '/math/calculus/vector-functions-and-the-jacobian/', youtubeId: 'sWRmCGion0A' },
  { id: 'P1.C8', url: '/math/calculus/the-hessian-curvature-and-taylor-approximation/', youtubeId: '2m9__7QvBkY' },
  { id: 'P1.C8', url: '/math/calculus/the-hessian-curvature-and-taylor-approximation/', youtubeId: 'mnHXy5j7_GA' },
  { id: 'P1.C8', url: '/math/calculus/the-hessian-curvature-and-taylor-approximation/', youtubeId: 'Pxq0SII5DCo' },
  { id: 'P1.C8', url: '/math/calculus/the-hessian-curvature-and-taylor-approximation/', youtubeId: 'ZV_OIkEUpLI' },
  { id: 'P1.C8', url: '/math/calculus/the-hessian-curvature-and-taylor-approximation/', youtubeId: 'tazoEuNcthM' },
  { id: 'P1.C9', url: '/math/calculus/integrals-as-accumulation/', youtubeId: 'YKAkkm53BSE' },
  { id: 'P1.C9', url: '/math/calculus/integrals-as-accumulation/', youtubeId: 'b6kIVfJmr8Y' },
  { id: 'P1.C9', url: '/math/calculus/integrals-as-accumulation/', youtubeId: 'tM3GXJt8q7k' },
  { id: 'P1.C9', url: '/math/calculus/integrals-as-accumulation/', youtubeId: 'waiIBXzwQ4g' },
  { id: 'P1.C10', url: '/math/calculus/computational-graphs-and-automatic-differentiation/', youtubeId: 'hvm3o70O32s' },
  { id: 'P1.C10', url: '/math/calculus/computational-graphs-and-automatic-differentiation/', youtubeId: 'lCtKwlG_2Go' },
  { id: 'P1.C10', url: '/math/calculus/computational-graphs-and-automatic-differentiation/', youtubeId: '9Mpr0cNfD20' },
  { id: 'P1.C11', url: '/math/calculus/matrix-calculus-for-ml/', youtubeId: 'OD8Wlyzndhk' },
  { id: 'P1.C11', url: '/math/calculus/matrix-calculus-for-ml/', youtubeId: '0cWBJBqZDf4' },
  { id: 'P1.C11', url: '/math/calculus/matrix-calculus-for-ml/', youtubeId: 'BdGeIZP6J4E' },
  { id: 'P1.C11', url: '/math/calculus/matrix-calculus-for-ml/', youtubeId: 'WvsbAClAsfI' },
];

async function blockYouTube(page: Page) {
  const hits: string[] = [];
  await page.route(/youtube|ytimg|googlevideo/, (route) => { hits.push(route.request().url()); return route.abort(); });
  return hits;
}

for (const v of LESSONS) {
  test(`${v.id} video ${v.youtubeId}: no YouTube request before Play, then the privacy-enhanced player`, async ({ page }) => {
    const hits = await blockYouTube(page);
    await page.goto(v.url);
    const fig = page.locator(`[data-vx][data-yt="${v.youtubeId}"]`);
    await expect(fig).toHaveCount(1);
    await fig.scrollIntoViewIfNeeded();
    await expect(fig.locator('img')).toBeVisible();
    await expect(fig.locator('iframe')).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(hits, 'YouTube contacted before Play').toEqual([]);

    const link = fig.getByRole('link', { name: 'Watch on YouTube' });
    await expect(link).toHaveAttribute('href', `https://www.youtube.com/watch?v=${v.youtubeId}`);

    await fig.getByRole('button', { name: /Play video/ }).click();
    const iframe = fig.locator('iframe');
    await expect(iframe).toHaveCount(1);
    const src = await iframe.getAttribute('src');
    expect(src).toMatch(new RegExp(`^https://www\\.youtube-nocookie\\.com/embed/${v.youtubeId}\\?`));
    await expect(iframe).toHaveAttribute('title', /^Video: /);
  });

  test(`${v.id} video ${v.youtubeId}: Lite Mode shows only the link and the transcript`, async ({ page }) => {
    const hits = await blockYouTube(page);
    await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
    await page.goto(v.url);
    const fig = page.locator(`[data-vx][data-yt="${v.youtubeId}"]`);
    await fig.scrollIntoViewIfNeeded();
    await expect(fig.locator('.vx-frame')).toBeHidden();
    await expect(fig.locator('.vx-lite-note')).toBeVisible();
    await expect(fig.getByRole('link', { name: 'Watch on YouTube' })).toBeVisible();
    await expect(fig.locator('details summary')).toHaveText('Transcript of the video');
    expect(hits).toEqual([]);
  });

  test(`${v.id} video ${v.youtubeId}: transcript opens, has timed sections, and nothing is wider than the page`, async ({ page }) => {
    await blockYouTube(page);
    await page.goto(v.url);
    const fig = page.locator(`[data-vx][data-yt="${v.youtubeId}"]`);
    await fig.locator('details summary').click();
    const paras = fig.locator('details p');
    expect(await paras.count()).toBeGreaterThan(3);
    await expect(paras.first()).toContainText(/^0:00 /);
    const r = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth, view: document.documentElement.clientWidth,
      fig: Math.max(...[...document.querySelectorAll('[data-vx]')].map((f) => f.getBoundingClientRect().right)),
    }));
    expect(r.page).toBeLessThanOrEqual(r.view);
    expect(r.fig).toBeLessThanOrEqual(r.view);
  });
}

for (const v of LESSONS) {
  test(`${v.id} video ${v.youtubeId}: VideoObject structured data matches the video`, async ({ page }) => {
    await blockYouTube(page);
    await page.goto(v.url);
    const items = await page.locator('script[type="application/ld+json"]').allTextContents();
    const videos = items.map((t) => JSON.parse(t)).filter((o) => o['@type'] === 'VideoObject');
    const mine = videos.filter((o) => o.embedUrl === `https://www.youtube.com/embed/${v.youtubeId}`);
    expect(mine).toHaveLength(1);
    const o = mine[0];
    expect(o.name).toBeTruthy();
    expect(o.description).toBeTruthy();
    expect(o.uploadDate).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(o.duration).toMatch(/^PT\d+M\d+S$/);
    expect(o.thumbnailUrl).toMatch(/^https?:\/\/.+\.webp$/);
    const fig = page.locator(`[data-vx][data-yt="${v.youtubeId}"]`);
    await expect(fig.getByRole('link', { name: 'More videos' })).toHaveAttribute('href', /youtube\.com\/channel\//);
  });
}

test('the footer links the YouTube channel and the Facebook Page', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('footer.site-footer');
  await expect(footer.getByRole('link', { name: 'YouTube' })).toHaveAttribute('href', 'https://www.youtube.com/channel/UCcl_JED0X5-q9kp63vgrysA');
  await expect(footer.getByRole('link', { name: 'Facebook' })).toHaveAttribute('href', 'https://www.facebook.com/profile.php?id=61579310079950');
});
