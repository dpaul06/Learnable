// Change the site name and URL here. Everything else reads from this file.
// For GitHub Pages the build sets SITE_URL=https://dpaul06.github.io and BASE_PATH=/Learnable
// (see .github/workflows/ci.yml). With your own domain, set url here and leave BASE_PATH unset.
export const SITE = {
  name: 'Learnable',
  tagline: 'Machine learning and deep learning, explained visually, from basic math to LLMs.',
  url: process.env.SITE_URL || 'https://example.com',
  repo: 'https://github.com/dpaul06/Learnable',
  donateUrl: '/support',
};
