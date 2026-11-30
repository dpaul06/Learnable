// P1.C2: the derivative rules as small, checkable cards. Each rule gives an exact derivative, and a central finite
// difference of the combined function (computed directly, without the rule) checks it.
import { g, sci } from './numfmt';

export type RuleKey = 'power' | 'exp' | 'ln' | 'sum' | 'product' | 'quotient';

export type MenuFn = {
  key: string;
  name: string;             // text in the menu
  f: (x: number) => number;
  df: (x: number) => number;
  ok: (x: number) => boolean;
  need: string;             // the condition on x, in words
  dlabel: string;           // the derivative as text
  fkind: 'plain' | 'ln' | 'sqrt' | 'recip';
};

export const MENU: MenuFn[] = [
  { key: 'sq', name: 'x²', f: (x) => x * x, df: (x) => 2 * x, ok: () => true, need: '', dlabel: '2x', fkind: 'plain' },
  { key: 'cube', name: 'x³', f: (x) => x * x * x, df: (x) => 3 * x * x, ok: () => true, need: '', dlabel: '3x²', fkind: 'plain' },
  { key: 'exp', name: 'eˣ', f: Math.exp, df: Math.exp, ok: () => true, need: '', dlabel: 'eˣ', fkind: 'plain' },
  { key: 'ln', name: 'ln x', f: Math.log, df: (x) => 1 / x, ok: (x) => x > 0, need: 'x > 0', dlabel: '1/x', fkind: 'ln' },
  { key: 'sqrt', name: '√x', f: Math.sqrt, df: (x) => 1 / (2 * Math.sqrt(x)), ok: (x) => x >= 0, need: 'x ≥ 0', dlabel: '1/(2√x)', fkind: 'sqrt' },
  { key: 'recip', name: '1/x', f: (x) => 1 / x, df: (x) => -1 / (x * x), ok: (x) => x !== 0, need: 'x ≠ 0', dlabel: '−1/x²', fkind: 'recip' },
  { key: 'sin', name: 'sin x', f: Math.sin, df: Math.cos, ok: () => true, need: '', dlabel: 'cos x', fkind: 'plain' },
];

export type Base = { key: string; label: string; v: number };
export const EXP_BASES: Base[] = [
  { key: 'e', label: 'e', v: Math.E },
  { key: '2', label: '2', v: 2 },
  { key: '3', label: '3', v: 3 },
  { key: '10', label: '10', v: 10 },
  { key: '0.5', label: '0.5', v: 0.5 },
];
export const LOG_BASES: Base[] = [EXP_BASES[0], EXP_BASES[1], EXP_BASES[3]];
export const POWERS = [-2, -1, -0.5, 0, 0.5, 1, 2, 3];

export const RULE_NAMES: Record<RuleKey, string> = {
  power: 'Power', exp: 'Exponential', ln: 'Logarithm', sum: 'Sum', product: 'Product', quotient: 'Quotient',
};
export const RULE_TEXT: Record<RuleKey, string> = {
  power: '(xⁿ)′ = n · xⁿ⁻¹',
  exp: '(aˣ)′ = (ln a) · aˣ',
  ln: '(log_b x)′ = 1 / (x · ln b)',
  sum: '(f ± g)′ = f′ ± g′',
  product: '(f · g)′ = f′ · g + f · g′',
  quotient: '(f / g)′ = (f′ · g − f · g′) / g²',
};
export const MISTAKE_TEXT: Record<RuleKey, string> = {
  power: 'n · xⁿ  (the power is not lowered by 1)',
  exp: 'x · aˣ⁻¹  (the power rule applied to a variable exponent)',
  ln: '1 / x  (the factor ln b is forgotten)',
  sum: 'f′ only  (one term is differentiated and the other term is forgotten)',
  product: 'f′ · g′  (the derivatives are multiplied)',
  quotient: 'f′ / g′  (the derivatives are divided)',
};

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '−': '⁻' };
/** base^exponent as text: 2², 2⁻¹, 2^(0.5) */
export function pw(base: string, e: number): string {
  if (Number.isInteger(e) && Math.abs(e) <= 9) return base + String(e).split('').map((c) => SUP[c] ?? c).join('');
  return `${base}^(${g(e, 4)})`;
}
const par = (v: number, sig = 7) => (v < 0 ? `(${g(v, sig)})` : g(v, sig));

export type Spec = { rule: RuleKey; n: number; a: string; b: string; f: string; gg: string; sign: 1 | -1 };

export type Result = {
  state: 'ok' | 'domain' | 'nodiff' | 'zero';
  message: string;                 // why there is no number, when state is not ok
  F: (t: number) => number;        // the combined function (NaN where it is not defined)
  title: string;                   // what is being differentiated, as text
  lines: string[];                 // the rule filled in with numbers
  exact: number;
  wrong: number;
  fd: number;
  h: number;
  diff: number;                    // |exact − fd|
};

const NONE = (state: Result['state'], message: string, F: Result['F'] = () => NaN, title = ''): Result => ({
  state, message, F, title, lines: [], exact: NaN, wrong: NaN, fd: NaN, h: NaN, diff: NaN,
});

const find = (k: string) => MENU.find((m) => m.key === k)!;
const base = (list: Base[], k: string) => list.find((b) => b.key === k) ?? list[0];

/** Build the combined function and the rule-based derivative for the given spec at x. */
export function evaluate(s: Spec, x: number): Result {
  let F: (t: number) => number;
  let title = '';
  let ok: (t: number) => boolean = () => true;
  let needText = '';
  let needMsg: (t: number) => string = () => needText;
  let exactF: (t: number) => number;
  let wrongF: (t: number) => number;
  let lines: (t: number) => string[];

  if (s.rule === 'power') {
    const n = s.n;
    const integer = Number.isInteger(n);
    title = `x^${g(n, 4)}`;
    F = (t) => (n === 0 ? 1 : Math.pow(t, n));
    ok = (t) => (n === 0 ? true : integer ? (n > 0 || t !== 0) : n > 0 ? t >= 0 : t > 0);
    needText = n === 0 ? '' : integer ? (n > 0 ? '' : `${title} is defined only for x ≠ 0`) : n > 0 ? 'x ≥ 0' : 'x > 0';
    exactF = (t) => (n === 0 ? 0 : n * Math.pow(t, n - 1));
    wrongF = (t) => (n === 0 ? 0 : n * Math.pow(t, n));
    lines = (t) => [
      `n = ${g(n, 4)}, x = ${g(t)}`,
      n === 0 ? `x⁰ is the constant 1, so its derivative is 0` : n === 1 ? `x¹ is just x, so its derivative is 1 (the rule gives 1 · x⁰ = 1 · 1, with x⁰ taken as 1)` : `n · x^(n−1) = ${g(n, 4)} · ${pw(par(t), n - 1)} = ${g(n, 4)} · ${par(Math.pow(t, n - 1))} = ${g(exactF(t), 7)}`,
    ];
  } else if (s.rule === 'exp') {
    const a = base(EXP_BASES, s.a);
    title = `${a.label}^x`;
    F = (t) => Math.pow(a.v, t);
    exactF = (t) => Math.log(a.v) * Math.pow(a.v, t);
    wrongF = (t) => t * Math.pow(a.v, t - 1);
    lines = (t) => [
      `a = ${a.label}, x = ${g(t)}`,
      `(ln a) · aˣ = ${g(Math.log(a.v), 7)} · ${g(Math.pow(a.v, t), 7)} = ${g(exactF(t), 7)}`,
    ];
  } else if (s.rule === 'ln') {
    const b = base(LOG_BASES, s.b);
    title = b.label === 'e' ? 'ln x' : `log_${b.label} x`;
    F = (t) => Math.log(t) / Math.log(b.v);
    ok = (t) => t > 0;
    needText = `${title} is defined only for x > 0`;
    exactF = (t) => 1 / (t * Math.log(b.v));
    wrongF = (t) => 1 / t;
    lines = (t) => [
      `b = ${b.label}, x = ${g(t)}`,
      `1 / (x · ln b) = 1 / (${g(t)} · ${g(Math.log(b.v), 7)}) = ${g(exactF(t), 7)}`,
    ];
  } else {
    const f = find(s.f);
    const gg = find(s.gg);
    const sg = s.sign;
    ok = (t) => f.ok(t) && gg.ok(t);
    needText = [f, gg].some((m) => m.need) ? 'combo' : '';
    needMsg = (t) => [f, gg].filter((m, i, arr) => arr.indexOf(m) === i && !m.ok(t)).map((m) => `${m.name} is defined only for ${m.need}`).join(', and ');
    if (s.rule === 'sum') {
      title = `${f.name} ${sg === 1 ? '+' : '−'} ${gg.name}`;
      F = (t) => (ok(t) ? f.f(t) + sg * gg.f(t) : NaN);
      exactF = (t) => f.df(t) + sg * gg.df(t);
      wrongF = (t) => f.df(t);
      lines = (t) => [
        `f = ${f.name}, g = ${gg.name}`,
        `f′(x) = ${f.dlabel} = ${par(f.df(t))},  g′(x) = ${gg.dlabel} = ${par(gg.df(t))}`,
        `f′ ${sg === 1 ? '+' : '−'} g′ = ${par(f.df(t))} ${sg === 1 ? '+' : '−'} ${par(gg.df(t))} = ${g(exactF(t), 7)}`,
      ];
    } else if (s.rule === 'product') {
      title = `${f.name} · ${gg.name}`;
      F = (t) => (ok(t) ? f.f(t) * gg.f(t) : NaN);
      exactF = (t) => f.df(t) * gg.f(t) + f.f(t) * gg.df(t);
      wrongF = (t) => f.df(t) * gg.df(t);
      lines = (t) => [
        `f = ${f.name}: f(x) = ${par(f.f(t))}, f′(x) = ${f.dlabel} = ${par(f.df(t))}`,
        `g = ${gg.name}: g(x) = ${par(gg.f(t))}, g′(x) = ${gg.dlabel} = ${par(gg.df(t))}`,
        `f′·g + f·g′ = ${par(f.df(t))} · ${par(gg.f(t))} + ${par(f.f(t))} · ${par(gg.df(t))} = ${g(exactF(t), 7)}`,
      ];
    } else {
      title = `${f.name} / ${gg.name}`;
      F = (t) => (ok(t) && gg.f(t) !== 0 ? f.f(t) / gg.f(t) : NaN);
      exactF = (t) => (f.df(t) * gg.f(t) - f.f(t) * gg.df(t)) / (gg.f(t) * gg.f(t));
      wrongF = (t) => f.df(t) / gg.df(t);
      lines = (t) => [
        `f = ${f.name}: f(x) = ${par(f.f(t))}, f′(x) = ${f.dlabel} = ${par(f.df(t))}`,
        `g = ${gg.name}: g(x) = ${par(gg.f(t))}, g′(x) = ${gg.dlabel} = ${par(gg.df(t))}`,
        `(f′·g − f·g′) / g² = (${par(f.df(t))} · ${par(gg.f(t))} − ${par(f.f(t))} · ${par(gg.df(t))}) / ${par(gg.f(t))}² = ${g(exactF(t), 7)}`,
      ];
    }
  }

  if (!ok(x)) {
    return NONE('domain', s.rule === 'power' && !Number.isInteger(s.n)
      ? `x^${g(s.n, 4)} is a real number only for x ${s.n < 0 ? '>' : '≥'} 0, so there is nothing to differentiate at x = ${g(x)}. Move x to the right.`
      : `This function is not defined at x = ${g(x)}: ${needMsg(x)}. Move x until the condition holds.`, F, title);
  }
  if (s.rule === 'power' && s.n > 0 && s.n < 1 && x === 0) {
    return NONE('nodiff', `At x = 0 the graph of x^${g(s.n, 4)} has a vertical tangent: the slope grows without limit as you approach 0. There is no derivative here, and the rule n · x^(n−1) would need x to the power ${g(s.n - 1, 4)}, which is not defined at 0. Move x away from 0.`, F, title);
  }
  if (s.rule === 'quotient') {
    const gx = find(s.gg).f(x);
    if (gx === 0) return NONE('zero', `g(x) = ${find(s.gg).name} is 0 at x = ${g(x)}, so f / g divides by zero there. The quotient rule has g² in the denominator and does not apply at this x. Move x.`, F, title);
  }

  // √x is defined at 0 (√0 = 0) but its graph has a vertical tangent there, so a combination containing it has no derivative at 0
  if (s.rule !== 'power' && s.rule !== 'exp' && s.rule !== 'ln' && x === 0) {
    const sq = [s.f, s.gg].includes('sqrt');
    if (sq) return NONE('nodiff', `At x = 0 the graph of √x has a vertical tangent: the slope grows without limit as you approach 0. There is no derivative of ${title} here, and the derivative of √x, 1/(2√x), would need a division by 0. Move x away from 0.`, F, title);
  }
  const exact = exactF(x);
  const wrong = wrongF(x);
  // central difference; h is small, but not so small that round-off dominates, and it never leaves the domain
  let h = 1e-5 * Math.max(1, Math.abs(x));
  if (needText && x > 0) h = Math.min(h, x / 10);
  const fd = (F(x + h) - F(x - h)) / (2 * h);
  return { state: 'ok', message: '', F, title, lines: lines(x), exact, wrong, fd, h, diff: Math.abs(exact - fd) };
}

/** How many leading digits of the two numbers agree (roughly), as text. */
export function agreement(exact: number, fd: number): string {
  const d = Math.abs(exact - fd);
  const scale = Math.max(Math.abs(exact), 1e-300);
  if (d === 0) return 'all the digits shown';
  const rel = d / scale;
  if (Math.abs(exact) < 1e-6) return `an absolute difference of ${sci(d, 2)}`;
  return `about ${Math.max(0, Math.floor(-Math.log10(rel)))} significant digits`;
}
