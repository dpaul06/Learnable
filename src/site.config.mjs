// Change the site name and URL here. Everything else reads from this file.
// The site is hosted on Cloudflare Pages at https://learnable.d4dummies.com: the deploy job in
// .github/workflows/ci.yml sets SITE_URL to that address and BASE_PATH=/. With your own domain,
// change SITE_URL there. (BASE_PATH lets the site live under a sub-path, e.g. /Learnable.)
export const SITE = {
  name: 'Learnable',
  tagline: 'Machine learning and deep learning, explained visually, from basic math to LLMs.',
  url: process.env.SITE_URL || 'https://example.com',
  repo: 'https://github.com/dpaul06/Learnable',
  donateUrl: '/support',
  // Where the explainer videos are also published (linked in the footer and under each video).
  youtube: 'https://www.youtube.com/channel/UCcl_JED0X5-q9kp63vgrysA',
  facebook: 'https://www.facebook.com/profile.php?id=61579310079950',
};
