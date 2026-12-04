// P6.13: pure functions behind the dilated-convolution tree (and used by the tests).
// A stack of L causal convolutions with kernel size k. Node (l, s) is the output of layer l at time s (layer 0 is
// the input). With dilation d_l, node (l, s) reads the nodes (l-1, s), (l-1, s-d_l), ..., (l-1, s-(k-1) d_l):
// never a later time. Reads before time 0 hit the zero padding.

export type DilMode = 'double' | 'one' | 'two';
export const MODES: { id: DilMode; label: string }[] = [
  { id: 'double', label: 'Doubling' },
  { id: 'one', label: 'None' },
  { id: 'two', label: 'All 2' },
];

export function dilations(mode: DilMode, layers: number): number[] {
  return Array.from({ length: layers }, (_, i) => (mode === 'double' ? 2 ** i : mode === 'two' ? 2 : 1));
}

/** Receptive field of the stack: 1 + (k - 1) * (sum of the dilations). */
export function rfFormula(k: number, dil: number[]): number {
  return 1 + (k - 1) * dil.reduce((a, b) => a + b, 0);
}

/** The taps (earlier or equal times) that node (l, s) reads in the layer below; may include negative times (padding). */
export function taps(k: number, d: number, s: number): number[] {
  return Array.from({ length: k }, (_, j) => s - (k - 1 - j) * d);
}

export interface Tree {
  /** sets[l] = sorted times of layer l (0 = input) that the output at time t depends on, only times >= 0. */
  sets: number[][];
  /** edges[l] = [from time in layer l-1, to time in layer l] for l = 1..L (index 0 unused), only inside the tree. */
  edges: [number, number][][];
  /** number of taps that fell before time 0 (zero padding), summed over the tree */
  padReads: number;
}

export function tree(k: number, dil: number[], t: number): Tree {
  const L = dil.length;
  const sets: number[][] = Array.from({ length: L + 1 }, () => []);
  const edges: [number, number][][] = Array.from({ length: L + 1 }, () => []);
  sets[L] = [t];
  let padReads = 0;
  for (let l = L; l >= 1; l--) {
    const below = new Set<number>();
    for (const s of sets[l]) {
      for (const u of taps(k, dil[l - 1], s)) {
        if (u < 0) padReads += 1;
        else { below.add(u); edges[l].push([u, s]); }
      }
    }
    sets[l - 1] = [...below].sort((a, b) => a - b);
  }
  return { sets, edges, padReads };
}

/** Number of inputs read by the output at time t, how many of the span [t - r + 1, t] are not read (holes). */
export function reads(k: number, dil: number[], t: number) {
  const tr = tree(k, dil, t);
  const r = rfFormula(k, dil);
  const inside = tr.sets[0].length;
  const spanInside = Math.min(r, t + 1);
  return { inside, r, holes: spanInside - inside, padReads: tr.padReads, tree: tr };
}
