<script lang="ts">
  // P9.8 signature widget: a search tree expanding. Monte Carlo tree search (UCT) on a small tic-tac-toe position, one iteration at a time.
  // The search itself (seeded, checked against tests/data/P9.8-reference.py) is in mctsFns.ts. This file draws: the board, the tree
  // (nodes sized by visits, coloured by the score for X), the table of root moves and a sentence for the last iteration.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { Search, PRESETS, C_DEFAULT, exactMoveValues, type Mode, type Node, type IterInfo } from './mctsFns';

  const MAX_ITER = 3000;
  let presetIdx = $state(0);
  let mode = $state<Mode>('uct');
  let c = $state(C_DEFAULT);
  let seed = $state(1);
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  let showExact = $state(false);
  const calm = $derived(lite || reduced);

  let search = new Search(PRESETS[0].board, PRESETS[0].toMove, 1, 'uct', C_DEFAULT);
  let ver = $state(0);
  let timer = 0;
  const refresh = () => { ver++; };
  const preset = $derived(PRESETS[presetIdx]);
  const exactV = $derived(exactMoveValues(preset.board, preset.toMove));

  function stop() { if (timer) { clearInterval(timer); timer = 0; } playing = false; }
  function reset() { stop(); search = new Search(preset.board, preset.toMove, seed, mode, c); refresh(); }
  function setPreset(i: number) { presetIdx = i; search = new Search(PRESETS[i].board, PRESETS[i].toMove, seed, mode, c); stop(); refresh(); }
  function setMode(m: Mode) { if (m === mode) return; mode = m; reset(); }
  function newSeed() { seed++; reset(); }
  function run(n: number) {
    stop();
    for (let i = 0; i < n && search.iterations < MAX_ITER; i++) search.step();
    refresh();
  }
  function onC() { search.c = c; }
  function togglePlay() {
    if (playing) { stop(); return; }
    if (calm) return;
    playing = true;
    timer = setInterval(() => {
      if (search.iterations >= MAX_ITER) { stop(); return; }
      search.step(); refresh();
    }, 180) as unknown as number;
  }
  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; if (reduced) stop(); };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    return () => { stop(); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });

  // ---- drawing
  const W = 336, H = 150, ROW = [14, 62, 118];
  const rootMoves = $derived(preset.board.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0));
  type Dot = { id: number; x: number; y: number; px: number; py: number; r: number; fill: string; cell: number; mover: number; on: boolean; n: number; depth: number };
  const mix = (e: number) => {
    const k = Math.round(Math.abs(e - 0.5) * 2 * 100);
    return `color-mix(in srgb, var(${e >= 0.5 ? '--c-good' : '--c-bad'}) ${Math.max(12, k)}%, var(--bg-elev))`;
  };
  const scoreX = (nd: Node) => (nd.mover === 1 ? nd.q : 1 - nd.q);

  const dots = $derived.by(() => {
    void ver;
    const out: Dot[] = [];
    const info: IterInfo | null = search.last;
    const onPath = new Set(info ? info.pathIds : []);
    const k = rootMoves.length;
    const slot = W / k;
    const maxN1 = Math.max(1, ...search.root.children.map((x) => x.N));
    search.root.children.forEach((ch) => {
      const x = slot * (rootMoves.indexOf(ch.move) + 0.5);
      const r1 = 3 + 8 * Math.sqrt(ch.N / maxN1);
      out.push({ id: ch.id, x, y: ROW[1], px: W / 2, py: ROW[0], r: r1, fill: ch.N ? mix(scoreX(ch)) : 'var(--bg-sunken)', cell: ch.move, mover: ch.mover, on: onPath.has(ch.id), n: ch.N, depth: 1 });
      const gm = rootMoves.filter((m) => m !== ch.move);
      const gslot = slot / Math.max(1, gm.length);
      const maxN2 = Math.max(1, ...ch.children.map((g) => g.N));
      ch.children.forEach((g) => {
        const gx = slot * rootMoves.indexOf(ch.move) + gslot * (gm.indexOf(g.move) + 0.5);
        out.push({ id: g.id, x: gx, y: ROW[2], px: x, py: ROW[1], r: 2.5 + 4.5 * Math.sqrt(g.N / Math.max(maxN2, 1)), fill: mix(scoreX(g)), cell: g.move, mover: g.mover, on: onPath.has(g.id), n: g.N, depth: 2 });
      });
    });
    return out;
  });

  let nodeCount = $derived.by(() => { void ver; let n = 0; const walk = (x: Node) => { n++; x.children.forEach(walk); }; walk(search.root); return n; });
  const best = $derived((void ver, search.best()));
  const iters = $derived((void ver, search.iterations));
  const rows = $derived((void ver, rootMoves.map((m) => {
    const ch = search.root.children.find((x) => x.move === m);
    return { m, n: ch ? ch.N : 0, q: ch && ch.N ? ch.q : null };
  })));
  const maxRowN = $derived(Math.max(1, ...rows.map((r) => r.n)));

  const mark = (v: number) => (v === 1 ? 'X' : v === 2 ? 'O' : '');
  const winWord = (w: number) => (w === 0 ? 'a draw' : w === 1 ? 'X wins' : 'O wins');
  const cells = (xs: number[]) => xs.map((x) => x + 1).join(', ');
  const readout = $derived.by(() => {
    void ver;
    const l = search.last;
    if (!l) return null;
    const sel = l.added !== null ? l.path.slice(0, -1) : l.path;
    if (mode === 'flat') return `Iteration ${l.n}. Try move ${cells(l.path)}, then play random moves: ${l.rollout.length ? cells(l.rollout) : 'none (the game was over)'}. Result: ${winWord(l.winner)}. Only that move's average changes.`;
    return `Iteration ${l.n}. Selection: ${sel.length ? 'moves ' + cells(sel) : 'stay at the root'}. ${l.added !== null ? `Expansion: new node, move ${l.added + 1}.` : 'No expansion: this node is a finished game.'} Simulation: ${l.rollout.length ? 'random moves ' + cells(l.rollout) : 'none needed'}, result: ${winWord(l.winner)}. Backup: every node on the path gets one more visit.`;
  });
  const f2 = (v: number) => v.toFixed(2);
  const bestLabel = $derived(best === null ? 'none yet' : `cell ${best + 1}`);
  const treeLabel = $derived(`Search tree after ${iters} iterations with ${nodeCount} nodes. ${rows.map((r) => `Move ${r.m + 1}: ${r.n} visits${r.q === null ? '' : `, score ${f2(r.q)}`}`).join('. ')}.`);
</script>

<div class="widget mt" data-testid="mt-root" data-iter={iters} data-best={best ?? ''} data-seed={seed} data-nodes={nodeCount} data-mode={mode} data-preset={preset.id} data-c={c} data-playing={playing} data-lite={calm}>
  <div class="widget-row" role="group" aria-label="Position">
    {#each PRESETS as p, i (p.id)}
      <button type="button" class="btn btn-small" class:active={presetIdx === i} aria-pressed={presetIdx === i} data-testid={`mt-preset-${p.id}`} onclick={() => setPreset(i)}>{p.name}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Search method">
    <button type="button" class="btn btn-small" class:active={mode === 'uct'} aria-pressed={mode === 'uct'} data-testid="mt-mode-uct" onclick={() => setMode('uct')}>Tree search (UCT)</button>
    <button type="button" class="btn btn-small" class:active={mode === 'flat'} aria-pressed={mode === 'flat'} data-testid="mt-mode-flat" onclick={() => setMode('flat')}>Random rollouts only</button>
  </div>

  <div class="top">
    <div class="board" role="img" aria-label={`Board, X to move. ${preset.board.map((v, i) => `cell ${i + 1} ${v ? mark(v) : 'empty'}`).join(', ')}.`}>
      {#each preset.board as v, i (i)}
        <div class="sq" class:pick={best === i} class:empty={v === 0}>
          {#if v}<b class={v === 1 ? 'x' : 'o'}>{mark(v)}</b>{:else}<span class="num">{i + 1}</span>{/if}
        </div>
      {/each}
    </div>
    <div class="side">
      <p class="who"><b class="x">X</b> to move.</p>
      <p class="pickline">The search would play: <b data-testid="mt-best">{bestLabel}</b> {mode === 'uct' ? '(most visits)' : '(best average)'}</p>
    </div>
  </div>

  <div class="tree" data-testid="mt-tree">
    <svg viewBox={`0 0 ${W} ${dots.length ? H : 34}`} role="img" aria-label={treeLabel}>
      <g class="edges">
        {#each dots as d (d.id)}
          <line x1={d.px} y1={d.py} x2={d.x} y2={d.y} class="edge" class:on={d.on} />
        {/each}
      </g>
      <circle cx={W / 2} cy={ROW[0]} r="10" class="root" class:on={search.last !== null} />
      <text x={W / 2} y={ROW[0] + 3.5} text-anchor="middle" class="nt">{iters}</text>
      {#each dots as d (d.id)}
        {#if d.mover === 1}
          <circle cx={d.x} cy={d.y} r={d.r} style={`fill:${d.fill}`} class="node" class:on={d.on} data-testid={`mt-node-${d.depth}`} />
        {:else}
          <rect x={d.x - d.r} y={d.y - d.r} width={2 * d.r} height={2 * d.r} rx="1.5" style={`fill:${d.fill}`} class="node" class:on={d.on} data-testid={`mt-node-${d.depth}`} />
        {/if}
        {#if d.depth === 1}<text x={d.x} y={d.y + 22} text-anchor="middle" class="nt">{d.cell + 1}</text>{/if}
      {/each}
      <text x={W / 2 + 15} y={ROW[0] + 3.5} class="tag">root (iterations so far)</text>
    </svg>
    <ul class="legend" aria-label="Legend">
      <li><svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="5" class="lg" /></svg> X’s move <svg width="12" height="12" aria-hidden="true"><rect x="1" y="1" width="10" height="10" rx="1.5" class="lg" /></svg> O’s move</li>
      <li>size = visits</li>
            <li><span class="sw g"></span> good for X <span class="sw b"></span> good for O</li>
      <li><span class="sw on"></span> last iteration</li>
    </ul>
    <p class="widget-hint">{mode === 'flat' ? 'Without a tree, only the root’s moves (cell numbers) keep statistics.' : `Row 1: the root’s moves (cell numbers). Row 2: the replies. Deeper nodes are counted, not drawn (${nodeCount} ${nodeCount === 1 ? 'node' : 'nodes'} in all).`}</p>
  </div>

  <div class="widget-row" role="group" aria-label="Run the search">
    <button type="button" class="btn btn-small btn-primary" data-testid="mt-play" disabled={calm} onclick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="mt-step" onclick={() => run(1)}>Step</button>
    <button type="button" class="btn btn-small" data-testid="mt-run10" onclick={() => run(10)}>+10</button>
    <button type="button" class="btn btn-small" data-testid="mt-run100" onclick={() => run(100)}>+100</button>
    <button type="button" class="btn btn-small" data-testid="mt-reset" onclick={reset}>Reset</button>
    <button type="button" class="btn btn-small" data-testid="mt-newseed" onclick={newSeed}>New seed ({seed})</button>
  </div>
  {#if calm}<p class="widget-hint">Lite Mode or reduced motion is on, so there is no autoplay: use Step, +10 and +100.</p>{/if}

  <div class="eq" data-testid="mt-eq" aria-live={playing ? 'off' : 'polite'}>
    {#if readout}<p data-testid="mt-readout">{readout}</p>
    {:else}<p data-testid="mt-readout">No iteration yet. Press <b>Step</b>: each iteration walks down the tree, adds one node, plays the game out at random and updates the counts.</p>{/if}
  </div>

  <div class="tbl-wrap">
    <table class="moves" data-testid="mt-table">
      <thead><tr><th>Move</th><th>Visits</th><th title="wins plus half the draws, for X">Score for X</th><th class="barcol"><span class="sr">Share of visits</span></th>{#if showExact}<th>Perfect play</th>{/if}</tr></thead>
      <tbody>
        {#each rows as r (r.m)}
          <tr data-testid={`mt-row-${r.m + 1}`} data-n={r.n} data-q={r.q === null ? '' : r.q.toFixed(6)} class:chosen={best === r.m}>
            <td><b>{r.m + 1}</b>{best === r.m ? ' ★' : ''}</td>
            <td>{r.n}</td>
            <td>{r.q === null ? '–' : f2(r.q)}</td>
            <td class="barcol"><i style={`width:${(100 * r.n) / maxRowN}%`}></i></td>
            {#if showExact}<td data-testid={`mt-exact-${r.m + 1}`}>{exactV[r.m] === 1 ? 'win' : exactV[r.m] === 0 ? 'draw' : 'loss'}</td>{/if}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" class:active={showExact} aria-pressed={showExact} data-testid="mt-exact" onclick={() => (showExact = !showExact)}>Show exact result of each move</button>
  </div>

  <div class="sliders">
    <Slider label="Exploration c" bind:value={c} min={0} max={3} step={0.01} digits={2} oninput={onC} />
  </div>
  <p class="widget-hint">{mode === 'uct' ? 'The slider acts on the next iteration. c = 0 never explores on purpose.' : 'The slider has no effect without a tree.'} ★ marks the move chosen. Same seed, same search.</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .top { display: flex; gap: 0.9rem; align-items: center; margin: 0.4rem 0; flex-wrap: wrap; }
  .board { display: grid; grid-template-columns: repeat(3, 2.6rem); gap: 3px; flex: none; }
  .sq { width: 2.6rem; height: 2.6rem; display: flex; align-items: center; justify-content: center; border: 2px solid var(--border); border-radius: 6px; background: var(--bg-elev); }
  .sq.pick { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
  .sq b { font-size: 1.5rem; line-height: 1; }
  .x { color: var(--c-value); }
  .o { color: var(--c-second); }
  .num { color: var(--text-muted); font-size: 0.85rem; }
  .side { flex: 1; min-width: 8rem; font-size: 0.88rem; }
  .side p { margin: 0.2rem 0; }
  .tree { margin: 0.3rem 0; }
  svg { width: 100%; max-width: 30rem; height: auto; display: block; }
  .edge { stroke: var(--c-axis); stroke-width: 1; }
  .edge.on { stroke: var(--accent); stroke-width: 2.5; }
  .node { stroke: var(--text-muted); stroke-width: 1; }
  .node.on { stroke: var(--accent); stroke-width: 2.5; }
  .root { fill: var(--bg-elev); stroke: var(--text-muted); stroke-width: 1.5; }
  .root.on { stroke: var(--accent); stroke-width: 2.5; }
  .nt { fill: var(--text); font-size: 10px; font-variant-numeric: tabular-nums; }
  .tag { fill: var(--text-muted); font-size: 9px; }
  .lg { fill: var(--bg-sunken); stroke: var(--text-muted); stroke-width: 1; }
  .legend svg { display: inline-block; width: 12px; max-width: 12px; vertical-align: middle; }
  .legend { list-style: none; margin: 0.2rem 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.1rem 0.9rem; font-size: 0.8rem; }
  .sw { display: inline-block; width: 0.9rem; height: 0.9rem; border-radius: 3px; border: 1px solid var(--border); vertical-align: middle; }
  .sw.g { background: color-mix(in srgb, var(--c-good) 70%, var(--bg-elev)); }
  .sw.b { background: color-mix(in srgb, var(--c-bad) 70%, var(--bg-elev)); }
  .sw.on { border: 2px solid var(--accent); }
  .eq { border: 2px solid var(--accent); border-radius: 8px; padding: 0.2rem 0.7rem 0.3rem; margin: 0.5rem 0; background: var(--accent-soft); font-size: 0.9rem; }
  .eq p { margin: 0.35rem 0; overflow-wrap: anywhere; }
  .tbl-wrap { overflow-x: auto; }
  .moves { width: 100%; border-collapse: collapse; font-size: 0.85rem; font-variant-numeric: tabular-nums; }
  .moves caption { text-align: left; font-weight: 700; padding: 0.2rem 0; font-size: 0.82rem; }
  .moves th, .moves td { padding: 0.15rem 0.35rem; border-bottom: 1px solid var(--c-grid); text-align: left; }
  .moves tr.chosen td { background: var(--accent-soft); }
  .barcol { width: 40%; }
  .barcol i { display: block; height: 0.7rem; background: var(--c-value); border-radius: 2px; min-width: 1px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .sliders { display: grid; gap: 0.3rem; margin: 0.4rem 0 0.2rem; }
</style>
