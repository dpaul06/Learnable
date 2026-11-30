// P1.C3: functions and chain helpers for the two chain-rule widgets (RatesMultiply, ChainRates).

export type Fn = {
  key: string;
  name: string;                  // button label
  label: string;                 // shown as "u = ..." or "y = ..."
  f: (v: number) => number;
  df: (v: number) => number;     // exact derivative (defined everywhere for these functions)
};

export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const dsig = (z: number) => { const s = sigmoid(z); return s * (1 - s); };

/** The inside function g: x -> u. */
export const INNER: Fn[] = [
  { key: 'lin', name: '3x + 1', label: 'u = g(x) = 3x + 1', f: (x) => 3 * x + 1, df: () => 3 },
  { key: 'neg', name: '−0.5x', label: 'u = g(x) = −0.5x', f: (x) => -0.5 * x, df: () => -0.5 },
  { key: 'sq', name: 'x²', label: 'u = g(x) = x²', f: (x) => x * x, df: (x) => 2 * x },
  { key: 'exp', name: 'eˣ', label: 'u = g(x) = eˣ', f: Math.exp, df: Math.exp },
  { key: 'sig', name: 'σ(x)', label: 'u = g(x) = σ(x)', f: sigmoid, df: dsig },
];

/** The outside function f: u -> y. */
export const OUTER: Fn[] = [
  { key: 'tri', name: '3u', label: 'y = f(u) = 3u', f: (u) => 3 * u, df: () => 3 },
  { key: 'sq', name: 'u²', label: 'y = f(u) = u²', f: (u) => u * u, df: (u) => 2 * u },
  { key: 'exp', name: 'eᵘ', label: 'y = f(u) = eᵘ', f: Math.exp, df: Math.exp },
  { key: 'sig', name: 'σ(u)', label: 'y = f(u) = σ(u)', f: sigmoid, df: dsig },
  { key: 'tanh', name: 'tanh u', label: 'y = f(u) = tanh u', f: Math.tanh, df: (u) => 1 - Math.tanh(u) ** 2 },
];

/** Central difference with step h (a plain number, no rule used). */
export const central = (f: (v: number) => number, x: number, h = 1e-5) => (f(x + h) - f(x - h)) / (2 * h);

// ---------- the chain explorer ----------
export type ChainNode = {
  name: string;                  // "multiply by x = 2"
  f: (v: number) => number;
  d: (v: number) => number;      // local rate: derivative of this node's output with respect to its input, at input v
};

export type ChainRun = {
  vals: number[];                // forward values, vals[0] is the start
  rates: number[];               // rates[i] = local rate of node i, at its input vals[i]
  ends: number[];                // ends[i] = slope of the final value with respect to vals[i]; ends[n] = 1
  total: number;                 // ends[0]
};

export function runChain(start: number, nodes: ChainNode[]): ChainRun {
  const vals = [start];
  for (const n of nodes) vals.push(n.f(vals[vals.length - 1]));
  const rates = nodes.map((n, i) => n.d(vals[i]));
  const ends = new Array<number>(vals.length);
  ends[nodes.length] = 1;
  for (let i = nodes.length - 1; i >= 0; i--) ends[i] = ends[i + 1] * rates[i];
  return { vals, rates, ends, total: ends[0] };
}

/** Central difference of the whole chain with respect to its starting value. */
export function chainFd(start: number, nodes: ChainNode[], h = 1e-5): number {
  const end = (s: number) => runChain(s, nodes).vals[nodes.length];
  return (end(start + h) - end(start - h)) / (2 * h);
}

export type ChainKind = 'sq' | 'logi' | 'stack';
export type Nudge = 'w' | 'b';

const SUB = '₀₁₂₃₄₅₆₇₈₉';
export const sub = (n: number) => String(n).split('').map((c) => SUB[+c]).join('');

export type ChainSetup = { labels: string[]; start: number; nodes: ChainNode[]; startName: string };

/** The data are fixed (x = 2; y = 3 for the squared error, the right answer "yes" for the logistic loss). */
export const X_IN = 2;
export const Y_TARGET = 3;

export function setupSq(w: number, b: number, nudge: Nudge): ChainSetup {
  const x = X_IN, y = Y_TARGET;
  const tail: ChainNode[] = [
    { name: `subtract y = ${y}`, f: (v) => v - y, d: () => 1 },
    { name: 'square', f: (v) => v * v, d: (v) => 2 * v },
  ];
  if (nudge === 'w') {
    return {
      startName: 'w', start: w,
      labels: ['w', 'u = w·x', 'ŷ = u + b', 'e = ŷ − y', 'L = e²'],
      nodes: [
        { name: `multiply by x = ${x}`, f: (v) => v * x, d: () => x },
        { name: `add b = ${fix(b)}`, f: (v) => v + b, d: () => 1 },
        ...tail,
      ],
    };
  }
  return {
    startName: 'b', start: b,
    labels: ['b', 'ŷ = w·x + b', 'e = ŷ − y', 'L = e²'],
    nodes: [{ name: `add w·x = ${fix(w * x)}`, f: (v) => v + w * x, d: () => 1 }, ...tail],
  };
}

export function setupLogi(w: number, b: number, nudge: Nudge): ChainSetup {
  const x = X_IN;
  const tail: ChainNode[] = [
    { name: 'sigmoid', f: sigmoid, d: dsig },
    { name: 'minus the log', f: (v) => -Math.log(v), d: (v) => -1 / v },
  ];
  if (nudge === 'w') {
    return {
      startName: 'w', start: w,
      labels: ['w', 'u = w·x', 'z = u + b', 'p = σ(z)', 'L = −ln p'],
      nodes: [
        { name: `multiply by x = ${x}`, f: (v) => v * x, d: () => x },
        { name: `add b = ${fix(b)}`, f: (v) => v + b, d: () => 1 },
        ...tail,
      ],
    };
  }
  return {
    startName: 'b', start: b,
    labels: ['b', 'z = w·x + b', 'p = σ(z)', 'L = −ln p'],
    nodes: [{ name: `add w·x = ${fix(w * x)}`, f: (v) => v + w * x, d: () => 1 }, ...tail],
  };
}

/** n sigmoid layers in a row, one number per layer: h_k = σ(w·h_(k−1) + b). Local rate of a layer: w·σ′(z). */
export function setupStack(x0: number, w: number, b: number, n: number): ChainSetup {
  const nodes: ChainNode[] = [];
  const labels = ['h₀ = input'];
  for (let k = 1; k <= n; k++) {
    nodes.push({ name: `layer ${k}: σ(w·h + b)`, f: (h) => sigmoid(w * h + b), d: (h) => w * dsig(w * h + b) });
    labels.push(`h${sub(k)}`);
  }
  return { startName: 'h₀', start: x0, labels, nodes };
}

/** A number with at most 2 decimals and a real minus sign (for node names). */
function fix(v: number): string {
  return String(+v.toFixed(2)).replace('-', '−');
}
