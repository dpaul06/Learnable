// P4.9: a tiny expression parser (no eval) and a reverse-mode autodiff graph for the
// "Graph of your expression" widget. The graph is built in the same order as the engine in the
// lesson (depth-first, parents before children), and the backward pass visits it in reverse.

export type Ast =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string }
  | { t: 'neg'; a: Ast }
  | { t: 'bin'; op: '+' | '-' | '*' | '/'; a: Ast; b: Ast }
  | { t: 'pow'; a: Ast; k: number }
  | { t: 'fn'; name: FnName; a: Ast };

export const FUNCS = ['tanh', 'relu', 'sigmoid', 'exp', 'log'] as const;
export type FnName = (typeof FUNCS)[number];

export const MAX_NODES = 18;
export const MAX_PER_ROW = 5;

export class ExprError extends Error {}

type Tok = { k: 'num' | 'id' | 'op'; s: string };

function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
    if (num) { toks.push({ k: 'num', s: num[0] }); i += num[0].length; continue; }
    const id = /^[A-Za-z_][A-Za-z_0-9]*/.exec(src.slice(i));
    if (id) { toks.push({ k: 'id', s: id[0] }); i += id[0].length; continue; }
    if (src.startsWith('**', i)) { toks.push({ k: 'op', s: '**' }); i += 2; continue; }
    if ('+-*/()'.includes(c)) { toks.push({ k: 'op', s: c }); i++; continue; }
    if (c === '^') throw new ExprError('Write powers as x**2, with two stars.');
    throw new ExprError(`The character “${c}” is not allowed. Use numbers, names, + - * / **, parentheses and ${FUNCS.join(', ')}.`);
  }
  return toks;
}

export function parse(src: string): Ast {
  const toks = tokenize(src);
  if (!toks.length) throw new ExprError('Type an expression, for example (w*x + b - y)**2.');
  let p = 0;
  const peek = () => toks[p];
  const isOp = (s: string) => peek()?.k === 'op' && peek()!.s === s;

  function expr(): Ast {
    let a = term();
    while (isOp('+') || isOp('-')) {
      const op = toks[p++].s as '+' | '-';
      a = { t: 'bin', op, a, b: term() };
    }
    return a;
  }
  function term(): Ast {
    let a = unary();
    while (isOp('*') || isOp('/')) {
      const op = toks[p++].s as '*' | '/';
      a = { t: 'bin', op, a, b: unary() };
    }
    return a;
  }
  function unary(): Ast {
    if (isOp('-')) {
      p++;
      const a = unary();
      return a.t === 'num' ? { t: 'num', v: -a.v } : { t: 'neg', a };
    }
    return power();
  }
  function power(): Ast {
    const a = atom();
    if (isOp('**')) {
      p++;
      let sign = 1;
      if (isOp('-')) { p++; sign = -1; }
      const t = peek();
      if (!t || t.k !== 'num') throw new ExprError('The exponent after ** must be a plain number, such as 2 or −1.');
      p++;
      return { t: 'pow', a, k: sign * Number(t.s) };
    }
    return a;
  }
  function atom(): Ast {
    const t = toks[p++];
    if (!t) throw new ExprError('The expression ends too early.');
    if (t.k === 'num') return { t: 'num', v: Number(t.s) };
    if (t.k === 'id') {
      if ((FUNCS as readonly string[]).includes(t.s)) {
        if (!isOp('(')) throw new ExprError(`${t.s} needs parentheses, like ${t.s}(x).`);
        p++;
        const a = expr();
        if (!isOp(')')) throw new ExprError('A closing parenthesis is missing.');
        p++;
        return { t: 'fn', name: t.s as FnName, a };
      }
      if (t.s.length > 4) throw new ExprError('Use short names (up to 4 characters), such as w, x or b1.');
      return { t: 'var', name: t.s };
    }
    if (t.s === '(') {
      const a = expr();
      if (!isOp(')')) throw new ExprError('A closing parenthesis is missing.');
      p++;
      return a;
    }
    throw new ExprError(`Unexpected “${t.s}”.`);
  }

  const ast = expr();
  if (p < toks.length) throw new ExprError(`Unexpected “${toks[p].s}”.`);
  return ast;
}

export function variables(ast: Ast, out: string[] = []): string[] {
  if (ast.t === 'var') { if (!out.includes(ast.name)) out.push(ast.name); }
  else if (ast.t === 'bin') { variables(ast.a, out); variables(ast.b, out); }
  else if (ast.t === 'neg' || ast.t === 'pow' || ast.t === 'fn') variables(ast.a, out);
  return out;
}

export const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

/** Direct evaluation of the expression, used for the finite-difference check (separate from the graph code). */
export function evaluate(ast: Ast, vars: Record<string, number>): number {
  switch (ast.t) {
    case 'num': return ast.v;
    case 'var': return vars[ast.name];
    case 'neg': return -evaluate(ast.a, vars);
    case 'pow': return evaluate(ast.a, vars) ** ast.k;
    case 'bin': {
      const a = evaluate(ast.a, vars), b = evaluate(ast.b, vars);
      return ast.op === '+' ? a + b : ast.op === '-' ? a - b : ast.op === '*' ? a * b : a / b;
    }
    case 'fn': {
      const z = evaluate(ast.a, vars);
      return ast.name === 'tanh' ? Math.tanh(z) : ast.name === 'relu' ? Math.max(0, z)
        : ast.name === 'sigmoid' ? sigmoid(z) : ast.name === 'exp' ? Math.exp(z) : Math.log(z);
    }
  }
}

export type Node = {
  id: number;            // position in topological order, 0-based (shown as id + 1)
  op: string;            // 'var' | 'const' | '+' | '-' | '*' | '/' | 'neg' | '^k' | 'tanh' ...
  label: string;         // short text for the box
  parents: number[];     // ids, with repeats (x*x has [x, x])
  value: number;
  k?: number;            // the constant exponent of a power node
};

export type Graph = { nodes: Node[]; root: number; vars: string[] };

/** Builds the graph in depth-first order, parents before children (the engine's topological order). */
export function buildGraph(ast: Ast, vars: Record<string, number>): Graph {
  const nodes: Node[] = [];
  const varNode = new Map<string, number>();
  const push = (op: string, label: string, parents: number[], value: number, k?: number) => {
    if (!Number.isFinite(value)) throw new ExprError('This gives a value that is not a finite number (for example a log of zero or a division by zero). Change the numbers.');
    nodes.push({ id: nodes.length, op, label, parents, value, k });
    if (nodes.length > MAX_NODES) throw new ExprError(`That graph has more than ${MAX_NODES} nodes. Try a smaller expression.`);
    return nodes.length - 1;
  };
  function go(a: Ast): number {
    switch (a.t) {
      case 'num': return push('const', fmtLabel(a.v), [], a.v);
      case 'var': {
        if (varNode.has(a.name)) return varNode.get(a.name)!;
        const id = push('var', a.name, [], vars[a.name]);
        varNode.set(a.name, id);
        return id;
      }
      case 'neg': { const x = go(a.a); return push('neg', '−', [x], -nodes[x].value); }
      case 'pow': { const x = go(a.a); return push('pow', `^${fmtLabel(a.k)}`, [x], nodes[x].value ** a.k, a.k); }
      case 'fn': {
        const x = go(a.a);
        const z = nodes[x].value;
        const v = a.name === 'tanh' ? Math.tanh(z) : a.name === 'relu' ? Math.max(0, z)
          : a.name === 'sigmoid' ? sigmoid(z) : a.name === 'exp' ? Math.exp(z) : Math.log(z);
        return push(a.name, a.name === 'sigmoid' ? 'sig' : a.name, [x], v);
      }
      case 'bin': {
        const x = go(a.a), y = go(a.b);
        const u = nodes[x].value, v = nodes[y].value;
        const val = a.op === '+' ? u + v : a.op === '-' ? u - v : a.op === '*' ? u * v : u / v;
        return push(a.op, a.op === '-' ? '−' : a.op === '*' ? '×' : a.op === '/' ? '÷' : a.op, [x, y], val);
      }
    }
  }
  const root = go(ast);
  if (nodes[root].op === 'var' || nodes[root].op === 'const') throw new ExprError('Write an expression with at least one operation, such as x*x or tanh(x).');
  // The root is the last node pushed; keep only nodes reachable from it (they all are, by construction).
  return { nodes, root, vars: variables(ast) };
}

function fmtLabel(v: number) {
  return String(+v.toPrecision(3)).replace('-', '−');
}

/** Local derivatives of node v with respect to each parent (same order as v.parents). */
export function localDerivs(nodes: Node[], v: Node): number[] {
  const p = v.parents.map((i) => nodes[i].value);
  switch (v.op) {
    case '+': return [1, 1];
    case '-': return [1, -1];
    case '*': return [p[1], p[0]];
    case '/': return [1 / p[1], -p[0] / (p[1] * p[1])];
    case 'neg': return [-1];
    case 'pow': return [v.k! * p[0] ** (v.k! - 1)];
    case 'tanh': return [1 - v.value * v.value];
    case 'relu': return [p[0] > 0 ? 1 : 0];
    case 'sigmoid': return [v.value * (1 - v.value)];
    case 'exp': return [v.value];
    case 'log': return [1 / p[0]];
    default: return [];
  }
}
export type BackStep = {
  node: number | null;           // node processed in this step (null for the seed)
  contributions: { parent: number; local: number; amount: number }[];
};

/** Steps of the backward pass: the seed, then each non-leaf node in reverse topological order. */
export function backwardPlan(g: Graph): BackStep[] {
  const steps: BackStep[] = [{ node: null, contributions: [] }];
  for (let i = g.nodes.length - 1; i >= 0; i--) {
    if (g.nodes[i].parents.length) steps.push({ node: i, contributions: [] });
  }
  return steps;
}

/** Gradients after the first `k` steps of the plan (k = 0: nothing yet). Also fills in each step's contributions. */
export function gradsAfter(g: Graph, k: number): { grad: (number | null)[]; pending: number[]; steps: BackStep[] } {
  const plan = backwardPlan(g);
  const grad: (number | null)[] = g.nodes.map(() => null);
  const pending = g.nodes.map(() => 0);
  for (const n of g.nodes) for (const p of n.parents) pending[p]++;
  for (let s = 0; s < plan.length; s++) {
    if (s >= k) break;
    const st = plan[s];
    if (st.node === null) { grad[g.root] = 1; continue; }
    const n = g.nodes[st.node];
    const loc = localDerivs(g.nodes, n);
    const up = grad[st.node] ?? 0;
    n.parents.forEach((p, j) => {
      const amount = loc[j] * up;
      st.contributions.push({ parent: p, local: loc[j], amount });
      grad[p] = (grad[p] ?? 0) + amount;
      pending[p]--;
    });
  }
  return { grad, pending, steps: plan };
}

export function allGrads(g: Graph): number[] {
  const { grad } = gradsAfter(g, backwardPlan(g).length);
  return grad.map((x) => x ?? 0);
}

/** Compare each variable's backward-pass gradient with a central difference. */
export function finiteDifferenceCheck(ast: Ast, g: Graph, vars: Record<string, number>, eps = 1e-6) {
  const grads = allGrads(g);
  const varId = (name: string) => g.nodes.findIndex((n) => n.op === 'var' && n.label === name);
  let worst = 0;
  const rows = g.vars.map((name) => {
    const hi = { ...vars, [name]: vars[name] + eps };
    const lo = { ...vars, [name]: vars[name] - eps };
    const numeric = (evaluate(ast, hi) - evaluate(ast, lo)) / (2 * eps);
    const exact = grads[varId(name)];
    const rel = Math.abs(exact - numeric) / Math.max(Math.abs(exact), Math.abs(numeric), 1e-12);
    worst = Math.max(worst, rel);
    return { name, exact, numeric, rel };
  });
  const kink = g.nodes.some((n) => n.op === 'relu' && g.nodes[n.parents[0]].value === 0);
  return { rows, worst, kink };
}

/** Levels and x order for drawing: leaves just above their first consumer, root at the bottom. */
export function layout(g: Graph) {
  const n = g.nodes.length;
  const level = g.nodes.map(() => 0);
  g.nodes.forEach((v, i) => {
    if (v.parents.length) level[i] = 1 + Math.max(...v.parents.map((p) => (g.nodes[p].parents.length ? level[p] : 0)));
  });
  // lift leaves down to just above their first consumer
  g.nodes.forEach((v, i) => {
    if (!v.parents.length) {
      const consumers = g.nodes.filter((c) => c.parents.includes(i)).map((c) => level[c.id]);
      level[i] = consumers.length ? Math.max(0, Math.min(...consumers) - 1) : 0;
    }
  });
  const rows = Math.max(...level) + 1;
  const byRow: number[][] = Array.from({ length: rows }, () => []);
  for (let i = 0; i < n; i++) byRow[level[i]].push(i);
  const xpos = new Array<number>(n).fill(0);
  byRow.forEach((ids, r) => {
    if (r > 0) {
      const key = (i: number) => {
        const ps = g.nodes[i].parents.map((p) => xpos[p]);
        return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : i;
      };
      ids.sort((a, b) => key(a) - key(b) || a - b);
    }
    ids.forEach((id, j) => { xpos[id] = j - (ids.length - 1) / 2; });
  });
  const widest = Math.max(...byRow.map((r) => r.length));
  if (widest > MAX_PER_ROW) throw new ExprError('This graph is too wide to draw on a phone. Try a smaller expression.');
  return { level, rows, byRow, widest };
}
