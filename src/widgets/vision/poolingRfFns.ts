// P5.6: receptive-field arithmetic for a stack of windowed layers (convolutions and pooling), one axis, no padding.
// Layer l has window size k, stride s and dilation d (pooling layers always use d = 1).
//   effective window  k_eff = d(k - 1) + 1
//   size              n_l = floor((n_{l-1} - k_eff) / s) + 1             (the formula of P5.4 with p = 0)
//   jump              j_l = j_{l-1} * s,  j_0 = 1                        (input pixels between two neighbours of layer l)
//   receptive field   r_l = r_{l-1} + (k_eff - 1) * j_{l-1},  r_0 = 1

export type Kind = 'conv' | 'max' | 'avg';
export type Layer = { kind: Kind; k: number; s: number; d: number };

export const INPUT = 15;

export const dOf = (L: Layer): number => (L.kind === 'conv' ? L.d : 1);
export const keff = (L: Layer): number => dOf(L) * (L.k - 1) + 1;

/** Sizes n_0..n_m of the input and of every layer; the list stops before the first layer that does not fit. */
export function sizes(layers: Layer[], input = INPUT): number[] {
  const out = [input];
  for (const L of layers) {
    const h = out[out.length - 1];
    const n = Math.floor((h - keff(L)) / L.s) + 1;
    if (n < 1) break;
    out.push(n);
  }
  return out;
}

/** r_l and j_l for l = 0..layers.length. */
export function chain(layers: Layer[]): { r: number[]; j: number[] } {
  const r = [1], j = [1];
  for (const L of layers) {
    r.push(r[r.length - 1] + (keff(L) - 1) * j[j.length - 1]);
    j.push(j[j.length - 1] * L.s);
  }
  return { r, j };
}

/** The positions (one axis) of every earlier level that can influence neuron `pos` of level `l` (levels 0..l). */
export function axisSets(layers: Layer[], l: number, pos: number): Set<number>[] {
  const sets: Set<number>[] = new Array(l + 1);
  sets[l] = new Set([pos]);
  for (let i = l; i >= 1; i--) {
    const L = layers[i - 1];
    const d = dOf(L);
    const prev = new Set<number>();
    for (const t of sets[i]) for (let q = 0; q < L.k; q++) prev.add(t * L.s + q * d);
    sets[i - 1] = prev;
  }
  return sets;
}

export const span = (s: Set<number>): number => (s.size ? Math.max(...s) - Math.min(...s) + 1 : 0);

export const kindName = (k: Kind): string => (k === 'conv' ? 'conv' : k === 'max' ? 'max pool' : 'avg pool');
