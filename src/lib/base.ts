// The site can live at the root of a domain ("/") or under a sub-path such as "/Learnable"
// (GitHub Pages project sites). Astro's `base` (set from BASE_PATH in astro.config.mjs) holds it.
// Every internal link written as "/path" goes through withBase(); external links pass through.
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

export const withBase = (path: string): string =>
  path.startsWith('/') && !path.startsWith('//') ? `${BASE}${path}` : path;
