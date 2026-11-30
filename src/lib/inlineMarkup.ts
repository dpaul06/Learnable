import katex from 'katex';
// @ts-expect-error plain JS module
import { LONG, shownLengthOfHtml } from './rehypeMathNoBreak.mjs';

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Renders a short string prop (quiz questions, captions) to HTML at build time.
 * Supports $inline math$, `code` and **bold**. Everything else is escaped.
 * Like src/lib/rehypeMathNoBreak.mjs, a formula and the punctuation touching it
 * (an opening "(" or "“" before, closing ".,;:!?)]”’" after) are kept on one line.
 */
export function inlineMarkup(text: string): string {
  const parts = text.split(/(\$[^$]+\$|`[^`]+`)/g);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (/^\$[^$]+\$$/.test(part)) {
      const math = katex.renderToString(part.slice(1, -1), { throwOnError: false, output: 'htmlAndMathml' });
      // Pull glued punctuation out of the neighbouring text parts.
      const prev = out.length ? out[out.length - 1] : '';
      const open = prev.match(/[(\[“‘]$/)?.[0] ?? '';
      const next = parts[i + 1] ?? '';
      const close = next.match(/^[.,;:!?)\]”’]+/)?.[0] ?? '';
      if (open) out[out.length - 1] = prev.slice(0, -open.length);
      if (close) parts[i + 1] = next.slice(close.length);
      const cls = shownLengthOfHtml(math) > LONG ? 'math-nowrap math-long' : 'math-nowrap';
      out.push(open || close ? `<span class="${cls}">${escape(open)}${math}${escape(close)}</span>` : math);
      continue;
    }
    if (/^`[^`]+`$/.test(part)) {
      out.push(`<code>${escape(part.slice(1, -1))}</code>`);
      continue;
    }
    out.push(escape(part).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'));
  }
  return out.join('');
}
