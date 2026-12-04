// P6.9: dependency sets and parameter counts of stacked and bidirectional recurrent layers.
export type Dir = 'F' | 'B';
export type Cell = 'RNN' | 'GRU' | 'LSTM';

export const SENTENCE = ['The', 'bank', 'approved', 'the', 'loan'];
export const T = SENTENCE.length;
export const D_IN = 100;
export const D_H = 128;
export const BLOCKS: Record<Cell, number> = { RNN: 1, GRU: 3, LSTM: 4 };

/** Parameters of one layer of nn.RNN/GRU/LSTM (PyTorch, two bias vectors), input size dIn, dH units per direction. */
export function layerParams(cell: Cell, dIn: number, dH: number, bi: boolean): number {
  const D = bi ? 2 : 1;
  return D * BLOCKS[cell] * dH * (dIn + dH + 2);
}
/** Parameters of each layer of a stack: layer 1 reads dIn inputs, every later layer reads D*dH. */
export function stackParams(cell: Cell, layers: number, bi: boolean, dIn = D_IN, dH = D_H): number[] {
  const D = bi ? 2 : 1;
  return Array.from({ length: layers }, (_, i) => layerParams(cell, i === 0 ? dIn : D * dH, dH, bi));
}

/** Words (0-based positions) that node (layer, dir, t) depends on. Layer 1 reads the words; layer l reads layer l-1. */
export function nodeWords(layer: number, dir: Dir, t: number, bi: boolean, n = T): number[] {
  const seen = new Set<number>();
  const visited = new Set<string>();
  const visit = (l: number, d: Dir, s: number) => {
    if (s < 0 || s >= n) return;
    const key = `${l}${d}${s}`;
    if (visited.has(key)) return;
    visited.add(key);
    // the state at s depends on the state before it (s-1 going forward, s+1 going backward) and on the layer input at s
    visit(l, d, d === 'F' ? s - 1 : s + 1);
    if (l === 1) seen.add(s);
    else {
      visit(l - 1, 'F', s);
      if (bi) visit(l - 1, 'B', s);
    }
  };
  visit(layer, dir, t);
  return [...seen].sort((a, b) => a - b);
}

/** All nodes ("layer dir position") that the top-layer output at t depends on, including the output nodes themselves. */
export function cone(layers: number, bi: boolean, t: number, n = T): string[] {
  const out = new Set<string>();
  const visit = (l: number, d: Dir, s: number) => {
    if (s < 0 || s >= n) return;
    const key = `${l}${d}${s}`;
    if (out.has(key)) return;
    out.add(key);
    visit(l, d, d === 'F' ? s - 1 : s + 1);
    if (l > 1) {
      visit(l - 1, 'F', s);
      if (bi) visit(l - 1, 'B', s);
    }
  };
  visit(layers, 'F', t);
  if (bi) visit(layers, 'B', t);
  return [...out].sort();
}
export const fmtInt = (n: number) => n.toLocaleString('en-US');
