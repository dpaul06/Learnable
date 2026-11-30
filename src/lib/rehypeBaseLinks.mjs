// Prefix root-absolute links in lesson Markdown/MDX ("[P1.B3](/math/...)", <img src="/media/...">)
// with the site's base path, so they work when the site lives under a sub-path (GitHub Pages).
// Components with their own path props (e.g. AnimLoop) use withBase() from src/lib/base.ts instead.
export default function rehypeBaseLinks(options = {}) {
  const base = (options.base ?? '/').replace(/\/$/, '');
  if (!base) return () => {};
  const fix = (v) => (typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') && !v.startsWith(base + '/') ? base + v : v);
  const walk = (node) => {
    if (node.type === 'element' && node.properties) {
      for (const key of ['href', 'src', 'poster']) if (key in node.properties) node.properties[key] = fix(node.properties[key]);
    }
    for (const c of node.children ?? []) walk(c);
  };
  return (tree) => walk(tree);
}
