import katex from 'katex';

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Renders a short string prop (quiz questions, captions) to HTML at build time.
 * Supports $inline math$, `code` and **bold**. Everything else is escaped.
 */
export function inlineMarkup(text: string): string {
  return text
    .split(/(\$[^$]+\$|`[^`]+`)/g)
    .map((part) => {
      if (/^\$[^$]+\$$/.test(part))
        return katex.renderToString(part.slice(1, -1), { throwOnError: false, output: 'htmlAndMathml' });
      if (/^`[^`]+`$/.test(part)) return `<code>${escape(part.slice(1, -1))}</code>`;
      return escape(part).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    })
    .join('');
}
