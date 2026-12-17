<script lang="ts">
  // P11.6 signature visual: one N-way K-shot episode in a 2-D embedding. Support points (filled) give each class a
  // prototype (their mean, the large outlined mark); every query (hollow) goes to the nearest prototype by squared
  // Euclidean distance. The shaded regions show where each class wins. Drag a support point, or focus it and use the arrow keys.
  import Plot from '../kit/Plot.svelte';
  import { draggable } from '../kit/drag';
  import { fmt, clamp } from '../kit/math';
  import {
    EPISODES, WAY, SHOTS, NQ, BOX, CLASS_NAMES, prototypes, distances, classify, classProbs, regions, deepCopy, type Pt,
  } from './protoEpisode';

  const COLORS = ['var(--c-value)', 'var(--c-second)', 'var(--pe-c3)']; // class C: a gold category hue (green and red are kept for right and wrong)
  const SHAPES = ['circle', 'square', 'triangle'];
  const PAD = { top: 8, right: 8, bottom: 24, left: 28 };

  let e = $state(0);
  let K = $state<1 | 5>(1);
  let pts = $state(deepCopy(EPISODES[0].support));
  let selQ = $state(0);
  let moved = $state(false);
  let selS = $state<string>('');

  const query = $derived(EPISODES[e].query);
  const protos = $derived(prototypes(pts, K));
  const regs = $derived(regions(protos));
  const preds = $derived(query.map((cls) => cls.map((q) => classify(q, protos))));
  const perClass = $derived(preds.map((row, c) => row.filter((p) => p === c).length));
  const correct = $derived(perClass.reduce((a, b) => a + b, 0));
  const total = WAY * NQ;
  const qc = $derived(Math.floor(selQ / NQ));
  const qi = $derived(selQ % NQ);
  const qPoint = $derived(query[qc][qi]);
  const qd = $derived(distances(qPoint, protos));
  const qp = $derived(classProbs(qPoint, protos));
  const qPred = $derived(preds[qc][qi]);

  function pickEpisode(n: number) {
    e = n;
    pts = deepCopy(EPISODES[n].support);
    moved = false;
    selQ = 0;
  }
  function reset() { pts = deepCopy(EPISODES[e].support); moved = false; }
  function setK(k: 1 | 5) { K = k; }
  function move(c: number, s: number, x: number, y: number) {
    pts[c][s] = [clamp(x, -BOX + 0.15, BOX - 0.15), clamp(y, -BOX + 0.15, BOX - 0.15)];
    selS = `${c}-${s}`;
    moved = true;
  }
  function key(ev: KeyboardEvent, c: number, s: number) {
    const step = ev.shiftKey ? 0.5 : 0.1;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const v = d[ev.key];
    if (!v) return;
    ev.preventDefault();
    move(c, s, pts[c][s][0] + v[0], pts[c][s][1] + v[1]);
  }
  function stepQ(d: number) { selQ = (selQ + d + total) % total; }

  const poly = (sc: { sx: (v: number) => number; sy: (v: number) => number }, p: Pt[]) => p.map((v) => `${sc.sx(v[0]).toFixed(1)},${sc.sy(v[1]).toFixed(1)}`).join(' ');
  const tri = (x: number, y: number, r: number) => `${x},${y - r * 1.15} ${x - r * 1.05},${y + r * 0.8} ${x + r * 1.05},${y + r * 0.8}`;
  const pct = (a: number, b: number) => Math.round((100 * a) / b);
  const p3 = (v: number) => (Math.round(v * 1000) / 1000).toFixed(3);
</script>

<div class="widget pe" data-testid="pe-root" data-episode={e} data-k={K} data-correct={correct} data-total={total} data-moved={moved}
  data-protos={JSON.stringify(protos.map((p) => [+p[0].toFixed(4), +p[1].toFixed(4)]))} data-percls={perClass.join(',')} data-selq={selQ}>
  <div class="widget-row nomt" role="group" aria-label="Shots per class">
    <button type="button" class="btn btn-small" class:active={K === 1} aria-pressed={K === 1} data-testid="pe-k1" onclick={() => setK(1)}>1 shot</button>
    <button type="button" class="btn btn-small" class:active={K === 5} aria-pressed={K === 5} data-testid="pe-k5" onclick={() => setK(5)}>5 shots</button>
    <button type="button" class="btn btn-small" data-testid="pe-next" onclick={() => pickEpisode((e + 1) % EPISODES.length)}>New episode</button>
    <button type="button" class="btn btn-small" data-testid="pe-reset" disabled={!moved} onclick={reset}>Reset points</button>
  </div>
  <p class="status" data-testid="pe-status" aria-live="polite"><strong>Episode {e + 1} of {EPISODES.length}.</strong>
    {correct} of {total} queries correct ({pct(correct, total)}%).</p>

  <Plot x={[-BOX, BOX]} y={[-BOX, BOX]} aspect={1} minHeight={260} maxHeight={520} pad={PAD} axesAtZero={false}
    label={`A 2-D embedding of a 3-way ${K}-shot episode. Filled marks are support points, hollow marks are queries, large outlined marks are prototypes. ${correct} of ${total} queries are classified correctly.`}>
    {#snippet children(s)}
      {#each regs as r, c (c)}
        {#if r.length > 2}<polygon points={poly(s, r)} fill={COLORS[c]} fill-opacity="0.13" stroke="var(--border-strong)" stroke-width="1" data-testid={`pe-region-${c}`} />{/if}
      {/each}
      {#each query as cls, c (c)}
        {#each cls as q, i (i)}
          {@const x = s.sx(q[0])}
          {@const y = s.sy(q[1])}
          {@const wrong = preds[c][i] !== c}
          {@const sel = selQ === c * NQ + i}
          <g class="q" class:sel data-testid={`pe-query-${c * NQ + i}`} data-wrong={wrong} onclick={() => (selQ = c * NQ + i)} role="presentation">
            <circle cx={x} cy={y} r="22" fill="transparent" />
            {#if sel}<circle cx={x} cy={y} r="12" fill="none" stroke="var(--text)" stroke-width="1.5" />{/if}
            {#if wrong}<circle cx={x} cy={y} r="9.5" fill="none" stroke="var(--text)" stroke-width="1.5" stroke-dasharray="3 2" />{/if}
            {#if SHAPES[c] === 'circle'}<circle cx={x} cy={y} r="5" fill="var(--bg-elev)" stroke={COLORS[c]} stroke-width="2.2" />
            {:else if SHAPES[c] === 'square'}<rect x={x - 4.6} y={y - 4.6} width="9.2" height="9.2" fill="var(--bg-elev)" stroke={COLORS[c]} stroke-width="2.2" />
            {:else}<polygon points={tri(x, y, 5.6)} fill="var(--bg-elev)" stroke={COLORS[c]} stroke-width="2.2" />{/if}
          </g>
        {/each}
      {/each}
      {#each protos as p, c (c)}
        {@const x = s.sx(p[0])}
        {@const y = s.sy(p[1])}
        <g class="proto" data-testid={`pe-proto-${c}`} role="presentation">
          {#if SHAPES[c] === 'circle'}<circle cx={x} cy={y} r="11" fill={COLORS[c]} stroke="var(--text)" stroke-width="2.4" />
          {:else if SHAPES[c] === 'square'}<rect x={x - 10} y={y - 10} width="20" height="20" fill={COLORS[c]} stroke="var(--text)" stroke-width="2.4" />
          {:else}<polygon points={tri(x, y, 12)} fill={COLORS[c]} stroke="var(--text)" stroke-width="2.4" />{/if}
        </g>
      {/each}
      {#each pts as cls, c (c)}
        {#each cls as p, i (i)}
          {#if i < K}
            {@const x = s.sx(p[0])}
            {@const y = s.sy(p[1])}
            <g class="sup" class:sel={selS === `${c}-${i}`} tabindex="0" role="button" data-testid={`pe-support-${c}-${i}`}
              aria-label={`Class ${CLASS_NAMES[c]} support point ${i + 1} at (${fmt(p[0], 2)}, ${fmt(p[1], 2)}). Drag it, or use the arrow keys (Shift for bigger steps).`}
              onkeydown={(ev) => key(ev, c, i)} onfocus={() => (selS = `${c}-${i}`)}
              {@attach draggable(() => s, (px, py) => move(c, i, px, py))}>
              <circle cx={x} cy={y} r="22" fill="transparent" />
              {#if SHAPES[c] === 'circle'}<circle class="mk" cx={x} cy={y} r="6.5" fill={COLORS[c]} />
              {:else if SHAPES[c] === 'square'}<rect class="mk" x={x - 6} y={y - 6} width="12" height="12" fill={COLORS[c]} />
              {:else}<polygon class="mk" points={tri(x, y, 7.2)} fill={COLORS[c]} />{/if}
            </g>
          {/if}
        {/each}
      {/each}
    {/snippet}
  </Plot>

  <ul class="legend" aria-label="Legend">
    {#each CLASS_NAMES as n, c}
      <li><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        {#if c === 0}<circle cx="8" cy="8" r="5.5" fill={COLORS[c]} />{:else if c === 1}<rect x="2.5" y="2.5" width="11" height="11" fill={COLORS[c]} />{:else}<polygon points="8,1.5 14.5,13.5 1.5,13.5" fill={COLORS[c]} />{/if}
      </svg> class {n}</li>
    {/each}
  </ul>

  <table class="tbl" aria-label="Prototypes and results per class">
    <thead><tr><th>Class</th><th>Prototype</th><th>Queries correct</th></tr></thead>
    <tbody>
      {#each protos as p, c (c)}
        <tr><th scope="row">{CLASS_NAMES[c]}</th><td data-testid={`pe-protocell-${c}`}>({fmt(p[0], 2)}, {fmt(p[1], 2)})</td><td data-testid={`pe-percls-${c}`}>{perClass[c]} of {NQ}</td></tr>
      {/each}
    </tbody>
  </table>

  <div class="qpanel" data-testid="pe-qpanel">
    <div class="widget-row nomt" role="group" aria-label="Choose a query">
      <button type="button" class="btn btn-small" aria-label="Previous query" data-testid="pe-q-prev" onclick={() => stepQ(-1)}>◀</button>
      <span class="qname" data-testid="pe-q-name">Query {selQ + 1} of {total} (true class {CLASS_NAMES[qc]}) at ({fmt(qPoint[0], 2)}, {fmt(qPoint[1], 2)})</span>
      <button type="button" class="btn btn-small" aria-label="Next query" data-testid="pe-q-next" onclick={() => stepQ(1)}>▶</button>
    </div>
    <table class="tbl small" aria-label="Distances and probabilities for the chosen query">
      <thead><tr><th>Class</th><th>Squared distance</th><th>Probability</th></tr></thead>
      <tbody>
        {#each qd as d, c (c)}
          <tr class:best={c === qPred}><th scope="row">{CLASS_NAMES[c]}</th><td data-testid={`pe-d2-${c}`}>{fmt(d, 3)}</td><td data-testid={`pe-prob-${c}`}>{p3(qp[c])}</td></tr>
        {/each}
      </tbody>
    </table>
    <p class="verdict" data-testid="pe-verdict">Nearest prototype: class {CLASS_NAMES[qPred]}, so this query is
      <strong>{qPred === qc ? 'correct' : 'wrong'}</strong>. Loss for this query: {fmt(-Math.log(qp[qc]), 3)}.</p>
  </div>
</div>

<style>
  .pe { --pe-c3: #8a6d00; }
  :global([data-theme='dark']) .pe { --pe-c3: #e0c15a; }
  .pe .btn-small { min-height: 44px; min-width: 44px; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .status { margin: 0.5rem 0.1rem 0.3rem; font-size: 0.92rem; }
  .sup { cursor: grab; outline: none; }
  .sup .mk { stroke: var(--bg-elev); stroke-width: 1.5; }
  .sup:focus-visible .mk, .sup.sel .mk { stroke: var(--text); stroke-width: 2.5; }
  .q { cursor: pointer; }
  .legend { list-style: none; margin: 0.3rem 0.1rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.2rem 0.9rem; font-size: 0.85rem; }
  .legend li { display: inline-flex; align-items: center; gap: 0.3rem; }
  .legend .note { flex-basis: 100%; color: var(--text-muted); }
  .tbl { border-collapse: collapse; font-size: 0.85rem; width: 100%; margin: 0.4rem 0; font-variant-numeric: tabular-nums; }
  .tbl th, .tbl td { border: 1px solid var(--border); padding: 0.25rem 0.4rem; text-align: left; }
  .tbl thead th { background: var(--bg-elev); font-size: 0.8rem; }
  .tbl tr.best td, .tbl tr.best th { background: var(--accent-soft); font-weight: 700; }
  .qpanel { margin-top: 0.4rem; }
  .qname { flex: 1; min-width: 0; font-size: 0.85rem; }
  .verdict { margin: 0.2rem 0.1rem; font-size: 0.88rem; }
  :global(html[data-lite='true']) .pe * { transition: none; animation: none; }
</style>
