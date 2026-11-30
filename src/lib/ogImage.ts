// Social preview images ("og:image"), drawn at build time as 1200×630 PNGs.
// Shown when a lesson link is shared on WhatsApp, LinkedIn, Discord, X, etc.
// Text is drawn with the Noto Sans files in assets/fonts (SIL Open Font License),
// so the result is the same on every machine that builds the site.
import { Resvg } from '@resvg/resvg-js';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { SITE } from '../site.config.mjs';

// Resolved from the project root: `import.meta.url` points into the build output once bundled.
// resvg silently draws no text if a font file is missing, so check first.
// DejaVu Sans is the fallback for math symbols Noto Sans lacks (e.g. the minus sign −).
const FONTS = ['NotoSans-Bold.ttf', 'NotoSans-Regular.ttf', 'DejaVuSans.ttf'].map((f) => join(process.cwd(), 'assets', 'fonts', f));
for (const f of FONTS) if (!existsSync(f)) throw new Error(`Social-image font not found: ${f}`);

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Strip inline markup ($…$, `…`, **…**) so titles and descriptions read as plain text. */
export const plain = (s: string) => s.replace(/\$([^$]+)\$/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1');

/** Greedy word wrap by an estimated character width; ends with "…" if it runs out of lines. */
function wrap(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (next.length <= maxChars) line = next;
    else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/[\s,.;:]*\S*$/, '') + '…';
    return kept;
  }
  return lines;
}

export function renderOgImage(opts: { kicker: string; title: string; description: string; badge?: string }): Buffer {
  const title = wrap(plain(opts.title), 26, 2);
  const titleSize = 72;
  const titleTop = 285;
  const titleGap = titleSize * 1.18;
  const descTop = titleTop + (title.length - 1) * titleGap + 68;
  const desc = wrap(plain(opts.description), 58, title.length > 1 ? 2 : 3);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}">
  <rect width="100%" height="100%" fill="#121317"/>
  <rect x="0" y="0" width="14" height="${OG_HEIGHT}" fill="#1f6fd1"/>
  <g transform="translate(80 70) scale(2)">
    <circle cx="7" cy="9" r="3.2" fill="#5b9cf0"/>
    <circle cx="7" cy="23" r="3.2" fill="#5b9cf0"/>
    <circle cx="25" cy="16" r="3.6" fill="#f08a2a"/>
    <path d="M10 9.8 21.6 15M10 22.2 21.6 17" stroke="#e8e9ec" stroke-width="1.8" fill="none" stroke-linecap="round"/>
  </g>
  <text x="160" y="118" font-family="Noto Sans" font-weight="700" font-size="40" fill="#e8e9ec">${esc(SITE.name)}</text>
  ${opts.badge ? `<text x="${OG_WIDTH - 80}" y="118" text-anchor="end" font-family="Noto Sans" font-weight="700" font-size="30" fill="#8aa7ff">${esc(opts.badge)}</text>` : ''}
  <text x="80" y="185" font-family="Noto Sans" font-size="30" fill="#a2a6b1">${esc(plain(opts.kicker))}</text>
  ${title.map((l, i) => `<text x="80" y="${titleTop + i * titleGap}" font-family="Noto Sans" font-weight="700" font-size="${titleSize}" fill="#ffffff">${esc(l)}</text>`).join('\n  ')}
  ${desc.map((l, i) => `<text x="80" y="${descTop + i * 44}" font-family="Noto Sans" font-size="32" fill="#c9ccd4">${esc(l)}</text>`).join('\n  ')}
  <text x="80" y="${OG_HEIGHT - 50}" font-family="Noto Sans" font-size="26" fill="#a2a6b1">Free, visual, interactive. No sign-up.</text>
</svg>`;

  const png = new Resvg(svg, {
    font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Noto Sans' },
    fitTo: { mode: 'width', value: OG_WIDTH },
  }).render();
  return png.asPng();
}
