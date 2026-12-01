// Change the site name and URL here. Everything else reads from this file.
// The site is hosted on Cloudflare Pages at https://learnable-3wf.pages.dev: the deploy job in
// .github/workflows/ci.yml sets SITE_URL to that address and BASE_PATH=/. With your own domain,
// change SITE_URL there. (BASE_PATH lets the site live under a sub-path, e.g. /Learnable.)
export const SITE = {
  name: 'Learnable',
  tagline: 'Machine learning and deep learning, explained visually, from basic math to LLMs.',
  url: process.env.SITE_URL || 'https://example.com',
  repo: 'https://github.com/dpaul06/Learnable',
  donateUrl: '/support',
};
