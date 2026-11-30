// Keep inline math glued to the punctuation that touches it.
//
// Without this, a line can break between a formula and the "." or ")" right after it,
// so a lone "." or ")" starts the next line (e.g. "... for every number c = 0" / ".").
// For each inline KaTeX span we pull a run of closing punctuation from the text right
// after it, and an opening "(" / "“" from the text right before it, and wrap them with
// the formula in <span class="math-nowrap"> (white-space: nowrap).

const CLOSING = /^[.,;:!?)\]”’]+/;
const OPENING = /[(\[“‘]$/;

const isInlineKatex = (node) =>
  node?.type === 'element' &&
  node.tagName === 'span' &&
  Array.isArray(node.properties?.className) &&
  node.properties.className.includes('katex');

function glue(parent) {
  if (!parent || !Array.isArray(parent.children)) return;
  const kids = parent.children;
  for (let i = 0; i < kids.length; i++) {
    const node = kids[i];
    if (!isInlineKatex(node)) {
      glue(node);
      continue;
    }
    const before = kids[i - 1];
    const after = kids[i + 1];
    const open = before?.type === 'text' ? before.value.match(OPENING)?.[0] : undefined;
    const close = after?.type === 'text' ? after.value.match(CLOSING)?.[0] : undefined;
    if (!open && !close) continue;

    const inner = [];
    if (open) {
      before.value = before.value.slice(0, -open.length);
      inner.push({ type: 'text', value: open });
    }
    inner.push(node);
    if (close) {
      after.value = after.value.slice(close.length);
      inner.push({ type: 'text', value: close });
    }
    kids[i] = { type: 'element', tagName: 'span', properties: { className: ['math-nowrap'] }, children: inner };
  }
}

export default function rehypeMathNoBreak() {
  return (tree) => glue(tree);
}
