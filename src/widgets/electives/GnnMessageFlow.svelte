<script lang="ts">
  // P11.1: messages flowing between nodes. Ten nodes, two numbers each. Press "Next round" and every node replaces
  // its vector by a weighted sum of its own vector and its neighbours' vectors. No learned weights: this isolates the
  // aggregation step. The maths is in gnnFlow.ts (the spec compares it with a NumPy reference).
  import Slider from '../kit/Slider.svelte';
  import { MODES, N, EDGES, NEIGHBOURS, MAX_ROUNDS, run, weights, seen, spread, share, maxEntry, type Mode } from './gnnFlow';

  const POS: [number, number][] = [
    [30, 62], [30, 178], [84, 120], [140, 178], [170, 105], [224, 130], [262, 52], [240, 198], [298, 120], [298, 200],
  ];
  const BW = 40, BH = 44;
  const LABEL: Record<Mode, string> = { sum: 'Sum', mean: 'Mean', gcn: 'GCN', att: 'Attention' };
  const RULE: Record<Mode, string> = {
    sum: 'new = sum of all messages, weight 1 each (no normalising)',
    mean: 'new = average of the vectors of the node and its neighbours',
    gcn: 'new = sum of messages, weight 1 / sqrt(d·d′) (Kipf and Welling)',
    att: 'new = sum of messages, weights from attention (hand-set, GAT style)',
  };

  let mode = $state<Mode>('mean');
  let k = $state(0);
  let sel = $state(5);
  let nodeEls: (SVGGElement | null)[] = $state(Array(N).fill(null));

  const traj = $derived(run(mode, MAX_ROUNDS));
  const h = $derived(traj[k]);
  const sp = $derived(traj.map(spread));
  const reach = $derived(seen(sel, k));
  const w = $derived(k > 0 ? weights(mode, traj[k - 1]) : null);
  const scale = $derived(Math.max(1, maxEntry(h)));

  const f3 = (x: number) => (Math.round(x * 1000) / 1000).toFixed(3);
  const big = (x: number) => (x >= 1e6 ? x.toExponential(2) : x >= 100 ? String(Math.round(x)) : f3(x));
  const cn = (x: number) => (x >= 1000 ? x.toExponential(1) : f3(x));
  const vec = (v: number[]) => `(${cn(v[0])}, ${cn(v[1])})`;

  const maxW = $derived(w ? Math.max(...w[sel]) : 1);
  function edgeWidth(a: number, b: number) {
    if (!w) return 1.5;
    // an edge a-b carries a message from b into a and from a into b; show the one into the selected node
    if (a !== sel && b !== sel) return 1.5;
    const from = a === sel ? b : a;
    const t = NEIGHBOURS[sel].indexOf(from);
    return mode === 'sum' ? 3.5 : 1.5 + 7 * (w[sel][t] / maxW) * Math.min(1, maxW * 1.6);
  }
  const inField = (i: number) => k === 0 || reach.includes(i);

  function move(d: number) {
    sel = (sel + d + N) % N;
    queueMicrotask(() => nodeEls[sel]?.focus());
  }
  function onkey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
  }

  // spread chart
  const CW = 326, CH = 118, L = 40, R = 10, T = 10, B = 28;
  const ymax = 0.45;
  const cx = (r: number) => L + ((CW - L - R) * r) / MAX_ROUNDS;
  const cy = (v: number) => CH - B - ((CH - T - B) * v) / ymax;
  const line = $derived(sp.map((v, r) => `${cx(r).toFixed(1)},${cy(v).toFixed(1)}`).join(' '));
</script>

<div class="widget gf" data-testid="gf-root" data-mode={mode} data-k={k} data-sel={sel} data-spread={sp[k]} data-seen={reach.length}
  data-max={maxEntry(h)}>
  <div class="widget-row" role="group" aria-label="Aggregation rule">
    {#each MODES as m (m)}
      <button type="button" class="btn btn-small" class:active={mode === m} aria-pressed={mode === m} data-testid={`gf-mode-${m}`} onclick={() => (mode = m)}>{LABEL[m]}</button>
    {/each}
  </div>
  <p class="rule" data-testid="gf-rule">{RULE[mode]}</p>

  <svg class="graph" viewBox="0 0 326 236" role="group" aria-label="The graph: ten nodes. Arrow keys move the selected node.">
    {#each EDGES as [a, b]}
      <line class="edge" class:hot={a === sel || b === sel} x1={POS[a][0]} y1={POS[a][1]} x2={POS[b][0]} y2={POS[b][1]} stroke-width={edgeWidth(a, b)} />
    {/each}
    {#each Array(N) as _, i}
      {@const x = POS[i][0] - BW / 2}
      {@const y = POS[i][1] - BH / 2}
      {@const bh = (v: number) => Math.max(1, (26 * Math.min(v, scale)) / scale)}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <g bind:this={nodeEls[i]} class="node" class:sel={i === sel} class:out={!inField(i)} role="button" tabindex={i === sel ? 0 : -1} aria-pressed={i === sel}
        aria-label={`Node ${i}, round ${k}: feature 1 ${f3(h[i][0])}, feature 2 ${f3(h[i][1])}${inField(i) ? '' : ', not yet seen by the selected node'}`}
        data-testid={`gf-node-${i}`} onclick={() => (sel = i)} onkeydown={onkey} onfocus={() => (sel = i)}>
        <rect class="box" {x} {y} width={BW} height={BH} rx="6" />
        <text class="idx" x={POS[i][0]} y={y + 11} text-anchor="middle">{i}</text>
        <rect class="b1" x={x + 7} y={y + BH - 4 - bh(h[i][0])} width="11" height={bh(h[i][0])} />
        <rect class="b2" x={x + BW - 18} y={y + BH - 4 - bh(h[i][1])} width="11" height={bh(h[i][1])} />
      </g>
    {/each}
  </svg>
  <ul class="legend" aria-label="Legend">
    <li><span class="sw b1"></span>feature 1</li>
    <li><span class="sw b2"></span>feature 2</li>
    {#if k > 0 && reach.length < N}<li><span class="ring"></span>outside the {k}-hop field of node {sel}</li>{/if}
  </ul>
  <p class="scale" data-testid="gf-scale">Full bar height = {mode === 'sum' ? big(scale) : '1'}{mode === 'sum' && k > 0 ? ' (the largest entry; sums grow every round)' : ''}.</p>

  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="gf-back" disabled={k === 0} onclick={() => (k = Math.max(0, k - 1))}>◀ Back</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="gf-next" disabled={k === MAX_ROUNDS} onclick={() => (k = Math.min(MAX_ROUNDS, k + 1))}>Next round ▶</button>
    <button type="button" class="btn btn-small" data-testid="gf-reset" onclick={() => (k = 0)}>Reset</button>
  </div>
  <div class="sl"><Slider label="Rounds k" bind:value={k} min={0} max={MAX_ROUNDS} step={1} digits={0} /></div>

  <p class="status" data-testid="gf-status" aria-live="polite">
    After {k} round{k === 1 ? '' : 's'}, node {sel} has seen the starting features of {reach.length} of {N} nodes (all nodes within {k} hop{k === 1 ? '' : 's'}).
  </p>

  <div class="panel" data-testid="gf-panel">
    {#if w}
      <p class="ph">Node {sel}, round {k}: new vector from the round-{k - 1} vectors</p>
      <table class="tb">
        <thead><tr><th>from</th><th>weight</th><th>vector</th></tr></thead>
        <tbody>
          {#each NEIGHBOURS[sel] as j, t (j)}
            <tr data-testid={`gf-row-${j}`}><td>{j === sel ? `${j} (itself)` : j}</td><td>{cn(w[sel][t])}</td><td>{vec(traj[k - 1][j])}</td></tr>
          {/each}
          <tr class="tot" data-testid="gf-new"><td colspan="2">new vector of node {sel}</td><td>{vec(h[sel])}</td></tr>
        </tbody>
      </table>
    {:else}
      <p class="ph">Round 0: node {sel} holds its input features {vec(h[sel])}. Press Next round.</p>
    {/if}
  </div>

  <svg class="chart" viewBox={`0 0 ${CW} ${CH}`} role="img"
    aria-label={`Spread of the left share across nodes for the ${LABEL[mode]} rule: ${f3(sp[0])} at round 0, ${f3(sp[k])} at round ${k}, ${f3(sp[MAX_ROUNDS])} at round ${MAX_ROUNDS}.`}>
    <line class="ax" x1={L} y1={CH - B} x2={CW - R} y2={CH - B} />
    <line class="ax" x1={L} y1={T} x2={L} y2={CH - B} />
    <text class="tk" x={L - 5} y={CH - B + 4} text-anchor="end">0</text>
    <text class="tk" x={L - 5} y={cy(0.4) + 4} text-anchor="end">0.4</text>
    <text class="tk" x={L} y={CH - 14} text-anchor="middle">0</text>
    <text class="tk" x={cx(MAX_ROUNDS)} y={CH - 14} text-anchor="middle">{MAX_ROUNDS}</text>
    <text class="tk" x={(L + CW - R) / 2} y={CH - 2} text-anchor="middle">round k</text>
    <polyline class="curve" points={line} />
    <line class="now" x1={cx(k)} y1={T} x2={cx(k)} y2={CH - B} />
    <circle class="pt" cx={cx(k)} cy={cy(sp[k])} r="4.5" />
  </svg>
  <p class="status" data-testid="gf-spread">Spread of the left share (feature 1 over the sum of both) over the ten nodes: {f3(sp[k])} now, {f3(sp[0])} at round 0.</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .rule { margin: 0.5rem 0 0.2rem; font-size: 0.88rem; }
  .graph { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.2rem auto 0; touch-action: manipulation; }
  .edge { stroke: var(--border); stroke-linecap: round; }
  .edge.hot { stroke: var(--c-value); }
  .node { cursor: pointer; outline: none; }
  .box { fill: var(--bg-elev); stroke: var(--text-muted); stroke-width: 1.5; }
  .node.out .box { stroke-dasharray: 4 3; }
  .node.out { opacity: 0.4; }
  .node.sel .box { stroke: var(--accent); stroke-width: 3.5; }
  .node:focus-visible .box { stroke: var(--accent); stroke-width: 3.5; stroke-dasharray: none; }
  .idx { font-size: 10.5px; font-weight: 700; fill: var(--text); }
  .b1 { fill: var(--c-value); }
  .b2 { fill: var(--c-second); }
  .legend { list-style: none; margin: 0.2rem 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.1rem 0.8rem; font-size: 0.78rem; }
  .sw.b1 { background: var(--c-value); }
  .sw.b2 { background: var(--c-second); }
  .sw { display: inline-block; width: 0.7rem; height: 0.9rem; margin-right: 0.3rem; vertical-align: middle; }
  .ring { display: inline-block; width: 1rem; height: 0.8rem; border: 2px dashed var(--text-muted); border-radius: 3px; opacity: 0.6; margin-right: 0.3rem; vertical-align: middle; }
  .scale { margin: 0.1rem 0.1rem 0.2rem; font-size: 0.8rem; color: var(--text-muted); }
  .sl { margin-top: 0.4rem; max-width: 30rem; }
  .status { margin: 0.4rem 0.1rem 0.2rem; font-size: 0.9rem; font-weight: 600; }
  .panel { margin-top: 0.4rem; padding: 0.4rem 0.5rem; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 8px; }
  .ph { margin: 0 0 0.3rem; font-size: 0.85rem; font-weight: 600; }
  .tb { width: 100%; border-collapse: collapse; font-size: 0.8rem; font-variant-numeric: tabular-nums; }
  .tb th, .tb td { text-align: left; padding: 0.15rem 0.3rem; border-bottom: 1px solid var(--border); }
  .tb .tot td { font-weight: 700; color: var(--c-value); border-bottom: none; }
  .chart { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.4rem auto 0; }
  .ax { stroke: var(--border); stroke-width: 1.5; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 2.5; stroke-linejoin: round; }
  .now { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 3 3; }
  .pt { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2; }
</style>
