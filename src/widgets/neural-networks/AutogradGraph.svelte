<script lang="ts">
  // P4.9: type a small expression, see its computation graph in topological order, and step through
  // the backward pass node by node (values blue, gradients orange). No eval: a tiny parser (autogradFns.ts).
  import {
    parse, variables, buildGraph, gradsAfter, backwardPlan, layout, finiteDifferenceCheck,
    ExprError, FUNCS, type Ast, type Graph,
  } from './autogradFns';

  const PRESETS = [
    { id: 'p48', label: 'P4.8 example', expr: '(w*x + b - y)**2', vals: { w: 1.5, x: 2, b: -1, y: 3 } },
    { id: 'aa', label: 'a + a', expr: 'a + a', vals: { a: 3 } },
    { id: 'xx', label: 'x*x + x', expr: 'x*x + x', vals: { x: 3 } },
    { id: 'neuron', label: 'tanh(w*x + b)', expr: 'tanh(w*x + b)', vals: { w: 0.8, x: 1.5, b: -0.4 } },
  ] as const;

  let preset = $state<string>('p48');
  let text = $state<string>(PRESETS[0].expr);
  let vals = $state<Record<string, number>>({ ...PRESETS[0].vals });
  let step = $state(0);

  const fm = (n: number, d = 4) => {
    if (!Number.isFinite(n)) return '?';
    if (n === 0) return '0';
    const a = Math.abs(n);
    const r = a < 1e-3 || a >= 1e5 ? n.toExponential(d - 1).replace(/\.?0+e/, 'e').replace('e+', 'e') : String(+n.toPrecision(d));
    return r.replace('-', '−');
  };
  const fmNode = (n: number) => fm(n, 3);

  const parsed = $derived.by((): { ast: Ast; names: string[] } | { error: string } => {
    try {
      const ast = parse(text);
      return { ast, names: variables(ast) };
    } catch (e) {
      return { error: e instanceof ExprError ? e.message : 'Could not read that expression.' };
    }
  });

  // Values: use the typed number, or 1 for a name that has none yet. Invalid fields count as 1.
  const numbers = $derived.by(() => {
    const out: Record<string, number> = {};
    if ('names' in parsed) for (const n of parsed.names) out[n] = Number.isFinite(vals[n]) ? vals[n] : 1;
    return out;
  });

  const built = $derived.by((): { g: Graph; lay: ReturnType<typeof layout> } | { error: string } => {
    if ('error' in parsed) return { error: parsed.error };
    try {
      const g = buildGraph(parsed.ast, numbers);
      return { g, lay: layout(g) };
    } catch (e) {
      return { error: e instanceof ExprError ? e.message : 'Could not build the graph.' };
    }
  });

  const plan = $derived('g' in built ? backwardPlan(built.g) : []);
  const total = $derived(plan.length);
  const cur = $derived(Math.min(step, total));
  const state = $derived('g' in built ? gradsAfter(built.g, cur) : null);
  const done = $derived(cur === total && total > 0);
  const check = $derived.by(() => {
    if (!done || !('g' in built) || !('ast' in parsed)) return null;
    return finiteDifferenceCheck(parsed.ast, built.g, numbers);
  });

  const BW = 60, BH = 56, SLOT = 66, ROWGAP = 80, PAD = 8;
  const geo = $derived.by(() => {
    if (!('g' in built)) return null;
    const { g, lay } = built;
    const W = Math.max(lay.widest, 3) * SLOT + PAD * 2;
    const H = lay.rows * ROWGAP - (ROWGAP - BH) + PAD * 2;
    const pos = g.nodes.map((_, i) => {
      const row = lay.byRow[lay.level[i]];
      const j = row.indexOf(i);
      return { x: W / 2 + (j - (row.length - 1) / 2) * SLOT, y: PAD + BH / 2 + lay.level[i] * ROWGAP };
    });
    return { W, H, pos };
  });

  const name = (g: Graph, i: number) => (g.nodes[i].op === 'var' ? g.nodes[i].label : `#${i + 1}`);

  const RULE: Record<string, string> = {
    '+': 'add: the local derivative is 1 for both parents',
    '-': 'subtract: the local derivative is +1 for the first parent and −1 for the second',
    '*': 'multiply: each parent gets the other parent’s value',
    '/': 'divide: 1/b for the first parent and −a/b² for the second',
    neg: 'negate: the local derivative is −1',
    pow: 'power: the local derivative is k·x^(k−1)',
    tanh: 'tanh: the local derivative is 1 − tanh²',
    relu: 'ReLU: the local derivative is 1 if the input is above 0, else 0',
    sigmoid: 'sigmoid: the local derivative is σ(1 − σ)',
    exp: 'exp: the local derivative is the output itself',
    log: 'log: the local derivative is 1/x',
  };

  const explain = $derived.by(() => {
    if (!('g' in built) || !state) return { title: '', lines: [] as string[] };
    const g = built.g;
    if (cur === 0) {
      return {
        title: 'Forward pass done',
        lines: [`Each box shows its value (blue). The number # is its place in the topological order: every node comes after the nodes it was computed from. The output is #${g.root + 1}. Press Next to start the backward pass.`],
      };
    }
    const st = state.steps[cur - 1];
    if (st.node === null) {
      return { title: `Backward step 1 of ${total}: the seed`, lines: [`The output #${g.root + 1} gets gradient 1, because the output changes by exactly as much as itself.`] };
    }
    const n = g.nodes[st.node];
    const up = state.grad[st.node] ?? 0;
    const lines = [`Node #${st.node + 1} (${n.op === 'pow' ? '^' + fm(n.k!) : n.label}) holds gradient ${fm(up)}. ${RULE[n.op === 'pow' ? 'pow' : n.op]}.`];
    const run = gradsAfter(g, cur - 1).grad.map((x) => x ?? 0);
    for (const c of st.contributions) {
      run[c.parent] += c.amount;
      lines.push(`${name(g, c.parent)} += ${fm(c.local)} × ${fm(up)} = ${fm(c.amount)}  (now ${fm(run[c.parent])})`);
    }
    return { title: `Backward step ${cur} of ${total}`, lines };
  });

  const hotEdges = $derived.by(() => {
    const s = new Set<string>();
    if (state && cur >= 2) {
      const st = state.steps[cur - 1];
      if (st.node !== null) for (const c of st.contributions) s.add(`${c.parent}>${st.node}`);
    }
    return s;
  });
  const edges = $derived.by(() => {
    if (!('g' in built)) return [] as [number, number][];
    const out: [number, number][] = [];
    built.g.nodes.forEach((n, i) => [...new Set(n.parents)].forEach((p) => out.push([p, i])));
    return out;
  });
  function edgePath(a: number, b: number) {
    const A = geo!.pos[a], B = geo!.pos[b];
    const y1 = A.y + BH / 2, y2 = B.y - BH / 2, my = (y1 + y2) / 2;
    return `M${A.x},${y1} C${A.x},${my} ${B.x},${my} ${B.x},${y2}`;
  }

  function choose(id: string) {
    const p = PRESETS.find((q) => q.id === id)!;
    preset = id; text = p.expr; vals = { ...p.vals }; step = 0;
  }
  function edited() { preset = ''; step = 0; }
  function nextOrRestart() { if (done) step = 0; else step = cur + 1; }
  const gradOf = (i: number) => state?.grad[i] ?? null;
</script>

<div class="widget ag" data-testid="ag-root" data-step={cur} data-total={total} data-done={done}
  data-ok={check ? (check.kink ? 'kink' : check.worst < 1e-6 ? 'true' : 'false') : ''}>
  <div class="presets" role="group" aria-label="Example expressions">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" aria-pressed={preset === p.id} data-testid={`ag-preset-${p.id}`} onclick={() => choose(p.id)}>{p.label}</button>
    {/each}
  </div>

  <label class="expr">
    <span>Expression</span>
    <input type="text" bind:value={text} oninput={edited} spellcheck="false" autocapitalize="off" autocomplete="off"
      inputmode="text" data-testid="ag-expr" aria-describedby="ag-help" aria-invalid={'error' in built} />
  </label>
  <p class="widget-hint" id="ag-help">Use numbers, short names, + − * / **, parentheses and {FUNCS.join(', ')}. A power needs a plain number: x**2.</p>

  {#if 'names' in parsed && parsed.names.length}
    <div class="vars" role="group" aria-label="Values of the names">
      {#each parsed.names as n (n)}
        <label>
          <span>{n} =</span>
          <input type="number" step="0.5" inputmode="decimal" value={numbers[n]}
            data-testid={`ag-var-${n}`}
            oninput={(e) => { const v = e.currentTarget.valueAsNumber; vals = { ...vals, [n]: v }; step = 0; }} />
        </label>
      {/each}
    </div>
  {/if}

  {#if 'error' in built}
    <p class="err" role="alert" data-testid="ag-error">{built.error}</p>
  {:else if geo}
    {@const g = built.g}
    <svg viewBox={`0 0 ${geo.W} ${geo.H}`} width="100%" style:max-width={`${geo.W * 1.6}px`} role="img" data-testid="ag-svg"
      aria-label={`Computation graph with ${g.nodes.length} nodes. ${explain.title}.`}>
      {#each edges as [a, b] (a + '>' + b)}
        <path d={edgePath(a, b)} class="edge" class:hot={hotEdges.has(`${a}>${b}`)} />
      {/each}
      {#each g.nodes as n, i (i)}
        {@const gr = gradOf(i)}
        {@const focus = cur >= 2 ? state?.steps[cur - 1].node === i : cur === 1 && i === g.root}
        {@const pendingMore = (state?.pending[i] ?? 0) > 0}
        <g class={`node ${n.op === 'var' ? 'var' : n.op === 'const' ? 'const' : 'op'}`} class:focus data-testid={`ag-node-${i + 1}`}
          transform={`translate(${geo.pos[i].x - BW / 2}, ${geo.pos[i].y - BH / 2})`}>
          <rect width={BW} height={BH} rx="8" />
          <text x={BW / 2} y="15" class="nlabel" text-anchor="middle">#{i + 1} {n.label}</text>
          <text x={BW / 2} y="33" class="nvalue" text-anchor="middle" data-testid={`ag-val-${i + 1}`}>{fmNode(n.value)}</text>
          {#if gr !== null}
            <text x={BW / 2} y="49" class="ngrad" class:muted={n.op === 'const'} text-anchor="middle" data-testid={`ag-grad-${i + 1}`}>∂={fmNode(gr)}{pendingMore ? '…' : ''}</text>
          {/if}
        </g>
      {/each}
    </svg>

    <div class="explain" aria-live="polite" data-testid="ag-explain">
      <p class="explain-title">{explain.title}</p>
      {#each explain.lines as l, k (k)}<p class="explain-text">{l}</p>{/each}
    </div>

    <div class="widget-row">
      <button type="button" class="btn btn-small" onclick={() => (step = Math.max(0, cur - 1))} disabled={cur === 0} data-testid="ag-back">← Back</button>
      <button type="button" class="btn btn-small btn-primary" onclick={nextOrRestart} data-testid="ag-next">{done ? 'Start over' : cur === 0 ? 'Start backward pass →' : 'Next →'}</button>
      <button type="button" class="btn btn-small" onclick={() => (step = total)} disabled={done} data-testid="ag-all">Show all</button>
    </div>

    {#if check}
      <p class="check" data-testid="ag-check" data-ok={check.kink ? 'kink' : check.worst < 1e-6 ? 'true' : 'false'}>
        {#if check.kink}
          ReLU sits exactly at its kink (input 0), so a finite difference is not reliable here.
        {:else}
          Check against central differences (step 10⁻⁶), relative difference at most {check.worst < 1e-12 ? '1e-12' : check.worst.toExponential(0)}:
          {check.worst < 1e-6 ? 'they agree.' : 'they disagree.'}
        {/if}
      </p>
      <ul class="results">
        {#each check.rows as r (r.name)}
          <li><span class="gname">∂/∂{r.name}</span> = <span class="c-grad">{fm(r.exact)}</span> <span class="muted-t">(numeric {fm(r.numeric)})</span></li>
        {/each}
      </ul>
    {/if}
  {/if}
  <p class="widget-hint"><span class="c-value">Blue</span> numbers are values. <span class="c-grad">Orange</span> numbers are gradients ∂ = d(output)/d(this value); “…” means more gradient is still to arrive. Subtract, divide and negate are single nodes here; the lesson’s engine builds them from add, multiply and power, which gives the same gradients.</p>
</div>

<style>
  .presets { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.6rem; }
  .presets .btn[aria-pressed='true'] { background: var(--accent-soft); border-color: var(--accent); font-weight: 700; }
  .expr { display: grid; gap: 0.2rem; font-size: 0.85rem; font-weight: 600; }
  .expr input, .vars input { width: 100%; min-width: 0; box-sizing: border-box; min-height: 40px; padding: 0.3rem 0.5rem; font: inherit; font-family: var(--font-mono); color: var(--text); background: var(--bg); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); }
  .vars { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(6.5rem, 100%), 1fr)); gap: 0.5rem; margin-top: 0.4rem; }
  .vars label { display: grid; gap: 0.15rem; font-size: 0.85rem; font-weight: 600; }
  .err { margin: 0.6rem 0; padding: 0.6rem 0.8rem; border-radius: var(--radius-sm); background: var(--bg-sunken); border-left: 4px solid var(--c-bad, #c0392b); }
  svg { display: block; margin: 0.5rem auto 0; font-family: var(--font-sans); }
  .edge { fill: none; stroke: var(--border-strong); stroke-width: 1.6; }
  .edge.hot { stroke: var(--c-grad); stroke-width: 3; }
  .node rect { fill: var(--bg-elev); stroke: var(--border-strong); stroke-width: 1.5; }
  .node.var rect { stroke: var(--c-value); stroke-width: 2; }
  .node.const rect { fill: var(--bg-sunken); stroke-dasharray: 4 3; }
  .node.focus rect { stroke: var(--accent); stroke-width: 3.5; fill: var(--accent-soft); }
  .nlabel { font-size: 11px; font-weight: 700; fill: var(--text); }
  .nvalue { font-size: 13px; font-weight: 700; fill: var(--c-value); font-variant-numeric: tabular-nums; }
  .ngrad { font-size: 11px; font-weight: 700; fill: var(--c-grad); font-variant-numeric: tabular-nums; }
  .ngrad.muted { opacity: 0.6; }
  .explain { margin-top: 0.6rem; padding: 0.7rem 0.85rem; border-radius: var(--radius-sm); background: var(--bg-sunken); min-height: 6rem; }
  .explain-title { margin: 0 0 0.25rem; font-weight: 700; }
  .explain-text { margin: 0 0 0.2rem; font-family: var(--font-mono); font-size: 0.82rem; line-height: 1.55; overflow-wrap: anywhere; }
  .check { margin: 0.7rem 0.25rem 0; font-size: 0.9rem; }
  .check[data-ok='true'] { color: var(--c-good, inherit); }
  .results { margin: 0.3rem 0.25rem 0; padding-left: 1.1rem; font-family: var(--font-mono); font-size: 0.85rem; }
  .muted-t { color: var(--text-muted); }
</style>
