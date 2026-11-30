// robots.txt, built from the site URL in src/site.config.mjs so the sitemap link is always absolute and correct.
import type { APIRoute } from 'astro';
import { SITE } from '../site.config.mjs';

export const GET: APIRoute = () =>
  new Response(
    ['User-agent: *', 'Allow: /', '', `Sitemap: ${new URL(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/sitemap-index.xml`, SITE.url).href}`, ''].join('\n'),
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
