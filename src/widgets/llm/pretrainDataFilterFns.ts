// P10.B1: simplified re-implementations of published heuristic text filters, used by PretrainDataFilters.svelte.
//  - C4 rules: Raffel et al. 2020 (arXiv 1910.10683) section 2.2 (line-level and page-level rules; the bad-words list is not included).
//  - Gopher rules: Rae et al. 2021 (arXiv 2112.11446) appendix A.1 (quality and repetition filters; thresholds as published).
// They are teaching versions: the papers do not give every implementation detail (for example how words are split).

export const STOP_WORDS = ['the', 'be', 'to', 'of', 'and', 'that', 'have', 'with'];
const POLICY = ['terms of use', 'privacy policy', 'cookie policy', 'uses cookies', 'use of cookies', 'use cookies'];

export type LineVerdict = { text: string; keep: boolean; reason: string };
export type C4Result = { lines: LineVerdict[]; pageReasons: string[]; keptText: string; sentences: number; pageKept: boolean };

const words = (s: string) => s.split(/\s+/).filter(Boolean);
export const countSentences = (s: string) => (s.match(/[^.!?]+[.!?]+/g) ?? []).length;

/** C4 rules. Line rules first (terminal punctuation, at least 5 words, "javascript", policy strings), then page rules. */
export function c4Filter(text: string): C4Result {
  const lines: LineVerdict[] = text.split('\n').filter((l) => l.trim() !== '').map((raw) => {
    const t = raw.trim();
    const low = t.toLowerCase();
    if (!/[.!?"”]$/.test(t)) return { text: t, keep: false, reason: 'does not end with . ! ? or a closing quote' };
    if (words(t).length < 5) return { text: t, keep: false, reason: 'fewer than 5 words' };
    if (low.includes('javascript')) return { text: t, keep: false, reason: 'contains “javascript”' };
    const p = POLICY.find((x) => low.includes(x));
    if (p) return { text: t, keep: false, reason: `contains “${p}”` };
    return { text: t, keep: true, reason: '' };
  });
  const keptText = lines.filter((l) => l.keep).map((l) => l.text).join('\n');
  const sentences = countSentences(keptText);
  const pageReasons: string[] = [];
  const low = text.toLowerCase();
  if (low.includes('lorem ipsum')) pageReasons.push('contains “lorem ipsum”');
  if (text.includes('{')) pageReasons.push('contains a curly bracket');
  if (sentences < 3) pageReasons.push(`only ${sentences} sentence${sentences === 1 ? '' : 's'} left (needs 3)`);
  return { lines, pageReasons, keptText, sentences, pageKept: pageReasons.length === 0 };
}

export type Check = { name: string; value: string; limit: string; pass: boolean };

/** The Gopher quality and repetition rules (simplified). Returns one row per rule. */
export function gopherChecks(text: string): Check[] {
  const ws = words(text);
  const n = ws.length;
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
  const r2 = (x: number) => x.toFixed(2);
  const out: Check[] = [];
  out.push({ name: 'Number of words', value: String(n), limit: '50 to 100,000', pass: n >= 50 && n <= 100000 });
  const mean = n ? ws.reduce((a, w) => a + w.length, 0) / n : 0;
  out.push({ name: 'Mean word length', value: r2(mean), limit: '3 to 10 characters', pass: mean >= 3 && mean <= 10 });
  const hash = n ? ws.filter((w) => w.includes('#')).length / n : 0;
  const ell = n ? ws.filter((w) => w.includes('...') || w.includes('…')).length / n : 0;
  out.push({ name: 'Words with # (symbol-to-word ratio)', value: r2(hash), limit: 'at most 0.1', pass: hash <= 0.1 });
  out.push({ name: 'Words with an ellipsis (symbol-to-word ratio)', value: r2(ell), limit: 'at most 0.1', pass: ell <= 0.1 });
  const bullets = lines.length ? lines.filter((l) => /^[•\-*]/.test(l)).length / lines.length : 0;
  out.push({ name: 'Lines starting with a bullet', value: pct(bullets), limit: 'at most 90%', pass: bullets <= 0.9 });
  const ellLines = lines.length ? lines.filter((l) => /(\.\.\.|…)$/.test(l)).length / lines.length : 0;
  out.push({ name: 'Lines ending with an ellipsis', value: pct(ellLines), limit: 'at most 30%', pass: ellLines <= 0.3 });
  const alpha = n ? ws.filter((w) => /[A-Za-zÀ-ɏ]/.test(w)).length / n : 0;
  out.push({ name: 'Words with a letter in them', value: pct(alpha), limit: 'at least 80%', pass: alpha >= 0.8 });
  const lw = ws.map((w) => w.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, ''));
  const stop = STOP_WORDS.filter((s) => lw.includes(s)).length;
  out.push({ name: 'Different stop words present', value: String(stop), limit: 'at least 2 of 8', pass: stop >= 2 });
  // repetition
  const nonEmpty = lines.length;
  const seen = new Set<string>();
  let dupLines = 0, dupChars = 0;
  for (const l of lines) { if (seen.has(l)) { dupLines++; dupChars += l.length; } else seen.add(l); }
  const totChars = lines.reduce((a, l) => a + l.length, 0);
  const dlf = nonEmpty ? dupLines / nonEmpty : 0;
  const dlc = totChars ? dupChars / totChars : 0;
  out.push({ name: 'Duplicate line fraction', value: r2(dlf), limit: 'at most 0.30', pass: dlf <= 0.3 });
  out.push({ name: 'Duplicate line character fraction', value: r2(dlc), limit: 'at most 0.20', pass: dlc <= 0.2 });
  const lim: Record<number, number> = { 2: 0.2, 3: 0.18, 4: 0.16 };
  const clean = lw.filter(Boolean);
  const totalWordChars = clean.reduce((a, w) => a + w.length, 0);
  for (const g of [2, 3, 4]) {
    const counts = new Map<string, number>();
    for (let i = 0; i + g <= clean.length; i++) {
      const k = clean.slice(i, i + g).join(' ');
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    let best = 0;
    for (const [k, c] of counts) { const chars = c * k.replace(/ /g, '').length; if (chars > best) best = chars; }
    const frac = totalWordChars ? best / totalWordChars : 0;
    out.push({ name: `Top ${g}-gram character fraction`, value: r2(frac), limit: `at most ${lim[g].toFixed(2)}`, pass: frac <= lim[g] });
  }
  return out;
}
