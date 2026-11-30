// Keep inline math glued to the punctuation that touches it.
//
// Without this, a line can break between a formula and the "." or ")" right after it,
// so a lone "." or ")" starts the next line (e.g. "... for every number c = 0" / ".").
// For each inline KaTeX span we pull a run of closing punctuation from the text right
// after it, and an opening "(" / "“" from the text right before it, and wrap them with
// the formula in <span class="math-nowrap"> (white-space: nowrap).

const CLOSING = /^[.,;:!?)\]”’]+/;
const OPENING = /[(\[“‘]$/;

// How many characters a formula shows on screen (its rendered text). Short formulas are kept
// whole on one line with their punctuation. Longer ones (more than LONG characters, which
// could be wider than a 360 px phone line at ~17 px per character) may still break inside at = and +, as KaTeX allows.
export const LONG = 16;
const textOf = (n) => (n.type === 'text' ? n.value : (n.children ?? []).map(textOf).join(''));
const shownLength = (katex) => {
  const html = (katex.children ?? []).find((c) => c.properties?.className?.includes('katex-html'));
  return html ? textOf(html).replace(/[\s\u200b]/g, '').length : 0;
};
/** Same measure for a KaTeX HTML string (used by inlineMarkup). */
export const shownLengthOfHtml = (html) => {
  const i = html.indexOf('katex-html');
  return i < 0 ? 0 : html.slice(html.indexOf('>', i) + 1).replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/g, 'x').replace(/[\s\u200b]/g, '').length;
};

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

    const long = shownLength(node) > LONG;
    if (long && close && !open) {
      // A long formula may wrap inside, and the browser always allows a line break right after
      // it, so CSS alone cannot keep the punctuation with it. Draw the punctuation inside the
      // formula's last unbreakable piece instead, and keep the real text for screen readers.
      const html = (node.children ?? []).find((c) => c.properties?.className?.includes('katex-html'));
      const bases = (html?.children ?? []).filter((c) => c.properties?.className?.includes('katex-base'));
      const last = bases[bases.length - 1];
      if (last) {
        after.value = after.value.slice(close.length);
        last.children.push({ type: 'element', tagName: 'span', properties: { className: ['math-punct'] }, children: [{ type: 'text', value: close }] });
        kids.splice(i + 1, 0, { type: 'element', tagName: 'span', properties: { className: ['visually-hidden'] }, children: [{ type: 'text', value: close }] });
        i++;
        continue;
      }
    }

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
    const cls = long ? ['math-nowrap', 'math-long'] : ['math-nowrap'];
    kids[i] = { type: 'element', tagName: 'span', properties: { className: cls }, children: inner };
  }
}

export default function rehypeMathNoBreak() {
  return (tree) => glue(tree);
}
