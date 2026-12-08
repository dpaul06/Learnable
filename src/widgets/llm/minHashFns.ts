// P10.B1: shingles, Jaccard similarity, MinHash signatures and the banding (LSH) match probability.
// The hash functions are teaching versions: FNV-1a of the shingle, then a seeded 32-bit mixer (murmur3 finalizer) per hash function.

/** Small seeded generator (mulberry32), copied so this file has no imports. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function words(text: string): string[] {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
}

/** The set of word n-grams ("shingles") of a text, lowercased and without punctuation. */
export function shingles(text: string, n: number): string[] {
  const w = words(text);
  if (w.length === 0) return [];
  if (w.length < n) return [w.join(' ')];
  const out = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(' '));
  return [...out];
}

export function jaccard(a: string[], b: string[]): { inter: number; union: number; j: number } {
  const sb = new Set(b);
  const inter = a.filter((x) => sb.has(x)).length;
  const union = a.length + b.length - inter;
  return { inter, union, j: union === 0 ? 0 : inter / union };
}

export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function mix32(x: number): number {
  x ^= x >>> 16; x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}

export function seeds(k: number, seed = 1): number[] {
  const r = mulberry32(seed);
  return Array.from({ length: k }, () => Math.floor(r() * 4294967296) >>> 0);
}

/** MinHash signature: for each of k hash functions, the smallest hash value over the shingle set. */
export function signature(set: string[], sd: number[]): number[] {
  const base = set.map(fnv1a);
  return sd.map((s) => {
    let m = 4294967295;
    for (const h of base) { const v = mix32((h ^ s) >>> 0); if (v < m) m = v; }
    return set.length === 0 ? -1 : m;
  });
}

export function matches(a: number[], b: number[]): number {
  let c = 0;
  for (let i = 0; i < a.length; i++) if (a[i] === b[i] && a[i] !== -1) c++;
  return c;
}

/** Probability that two documents with similarity s share all r hashes in at least one of b bands. */
export const matchProb = (s: number, bands: number, rows: number) => 1 - Math.pow(1 - Math.pow(s, rows), bands);
