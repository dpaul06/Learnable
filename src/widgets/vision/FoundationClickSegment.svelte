<script lang="ts">
  // P5.14 signature widget: a click-to-segment toy that imitates the INTERFACE of SAM (prompt in, three candidate masks out).
  // It does not run a neural network: the candidate masks come from a hand-made hierarchy of a drawn scene.
  import {
    W, H, CELL, SCENE_PATHS, labelAt, displayName, candidatesAt, boxCandidates, keeps, iou, maskPath, area,
    type Candidate, type Extra,
  } from './foundationFns';

  type Mode = 'point' | 'plus' | 'minus' | 'box';
  type Pt = { c: number; r: number };

  let mode = $state<Mode>('point');
  let view = $state<'point' | 'box'>('point');
  let first = $state<Pt>({ c: 17, r: 19 });
  let extras = $state<Extra[]>([]);
  let corners = $state<Pt[]>([]);
  let meant = $state<0 | 1 | 2>(1);
  let pick = $state<number | null>(null);
  let cur = $state<Pt>({ c: 17, r: 19 });
  let focused = $state(false);
  let svgEl: SVGSVGElement | undefined = $state();

  const SW = W * CELL, SH = H * CELL;

  const pointCands = $derived(candidatesAt(first.c, first.r));
  const boxBox = $derived.by(() => {
    if (corners.length < 2) return null;
    const [a, b] = corners;
    return [Math.min(a.c, b.c), Math.min(a.r, b.r), Math.max(a.c, b.c) + 1, Math.max(a.r, b.r) + 1] as [number, number, number, number];
  });
  const rows = $derived.by(() => {
    if (view === 'box') {
      if (!boxBox) return [];
      return boxCandidates(boxBox).map((c) => ({ cand: c as Candidate, ok: true, score: c.boxIou }));
    }
    const target = pointCands[meant].mask;
    return pointCands.map((c) => ({ cand: c, ok: keeps(c, extras), score: iou(c.mask, target) }));
  });
  const bestIdx = $derived.by(() => {
    let best = -1;
    rows.forEach((r, i) => { if (r.ok && (best < 0 || r.score > rows[best].score + 1e-9)) best = i; });
    return best;
  });
  const shown = $derived(pick !== null && rows[pick] && rows[pick].ok ? pick : bestIdx);
  const shownRow = $derived(shown >= 0 ? rows[shown] : null);
  const shownPath = $derived(shownRow ? maskPath(shownRow.cand.mask) : '');
  const rowPaths = $derived(rows.map((r) => maskPath(r.cand.mask)));
  const sameAs = $derived(rows.map((r, i) => rows.findIndex((o, j) => j < i && iou(o.cand.mask, r.cand.mask) === 1)));

  const clampC = (v: number) => Math.max(0, Math.min(W - 1, v));
  const clampR = (v: number) => Math.max(0, Math.min(H - 1, v));

  function tap(p: Pt) {
    pick = null;
    if (mode === 'point' || ((mode === 'plus' || mode === 'minus') && (view === 'box' || !first))) {
      view = 'point'; first = p; extras = [];
    } else if (mode === 'plus' || mode === 'minus') {
      if (extras.length < 6) extras = [...extras, { c: p.c, r: p.r, kind: mode }];
    } else {
      view = 'box';
      corners = corners.length === 2 ? [p] : [...corners, p];
    }
  }
  function clickSvg(e: MouseEvent) {
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    const c = clampC(Math.floor(((e.clientX - rect.left) / rect.width) * W));
    const r = clampR(Math.floor(((e.clientY - rect.top) / rect.height) * H));
    cur = { c, r };
    tap(cur);
  }
  function key(e: KeyboardEvent) {
    const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (d[e.key]) { e.preventDefault(); cur = { c: clampC(cur.c + d[e.key][0]), r: clampR(cur.r + d[e.key][1]) }; }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(cur); }
  }
  function clearAll() { view = 'point'; first = { c: 17, r: 19 }; extras = []; corners = []; pick = null; mode = 'point'; cur = { c: 17, r: 19 }; meant = 1; }

  const MODES: { id: Mode; label: string }[] = [
    { id: 'point', label: 'New point' },
    { id: 'plus', label: 'Add point: include' },
    { id: 'minus', label: 'Add point: exclude' },
    { id: 'box', label: 'Draw a box' },
  ];
  const LEVEL = ['Smallest', 'Middle', 'Largest'];
  const cx = (p: Pt) => p.c * CELL + CELL / 2;
  const cy = (p: Pt) => p.r * CELL + CELL / 2;
  const status = $derived(
    view === 'box'
      ? (corners.length === 1 ? 'Box started at one corner. Tap the opposite corner.' : boxBox ? `Box from cell (${boxBox[0]}, ${boxBox[1]}) to cell (${boxBox[2] - 1}, ${boxBox[3] - 1}).` : 'Tap two opposite corners.')
      : `Point on the ${displayName(labelAt(first.c, first.r))}, cell (${first.c}, ${first.r}). Extra points: ${extras.length}.`,
  );
</script>

<div class="widget fc" data-testid="fc-root" data-view={view} data-mode={mode} data-first={`${first.c},${first.r}`} data-extras={extras.length}
  data-shown={shownRow ? shownRow.cand.name : 'none'} data-shown-area={shownRow ? shownRow.cand.area : 0} data-meant={meant}>
  <div class="modes" role="group" aria-label="What a tap does">
    {#each MODES as m (m.id)}
      <button type="button" class="btn btn-small mb" class:active={mode === m.id} aria-pressed={mode === m.id} data-testid={`fc-mode-${m.id}`} onclick={() => (mode = m.id)}>{m.label}</button>
    {/each}
  </div>

  <svg bind:this={svgEl} class="scene" viewBox={`0 0 ${SW} ${SH}`} width="100%" tabindex="0" role="group" data-testid="fc-scene"
    aria-label={`Drawn scene of a house, a tree and a sun, ${W} by ${H} cells. Arrow keys move the cursor, Enter or Space taps. Cursor at cell ${cur.c}, ${cur.r}, the ${displayName(labelAt(cur.c, cur.r))}.`}
    onclick={clickSvg} onkeydown={key} onfocus={() => (focused = true)} onblur={() => (focused = false)}>
    {#each SCENE_PATHS as p (p.id)}<path d={p.d} fill={p.color} />{/each}
    {#if shownPath}<path d={shownPath} class="mask" data-testid="fc-mask" />{/if}
    {#if view === 'point'}
      <g class="mk first"><circle cx={cx(first)} cy={cy(first)} r="7" /><circle cx={cx(first)} cy={cy(first)} r="2.5" class="in" /></g>
      {#each extras as e, i (i)}
        <g class={`mk ${e.kind}`}>
          <circle cx={cx(e)} cy={cy(e)} r="7" />
          <path d={`M${cx(e) - 4} ${cy(e)}h8${e.kind === 'plus' ? `M${cx(e)} ${cy(e) - 4}v8` : ''}`} class="sym" />
        </g>
      {/each}
    {:else}
      {#each corners as p, i (i)}<circle cx={cx(p)} cy={cy(p)} r="5" class="corner" />{/each}
      {#if boxBox}<rect x={boxBox[0] * CELL} y={boxBox[1] * CELL} width={(boxBox[2] - boxBox[0]) * CELL} height={(boxBox[3] - boxBox[1]) * CELL} class="bx" />{/if}
    {/if}
    {#if focused}
      <rect x={cur.c * CELL} y={cur.r * CELL} width={CELL} height={CELL} class="cur-o" /><rect x={cur.c * CELL + 1.5} y={cur.r * CELL + 1.5} width={CELL - 3} height={CELL - 3} class="cur-i" />
    {/if}
  </svg>
  <p class="hint">Tap the scene, or focus it and use the arrow keys and Enter. Blue shows the mask on display.</p>
  <p class="stat" aria-live="polite" data-testid="fc-status">{status}</p>

  {#if view === 'point'}
    <div class="meant" role="group" aria-label="Which of the three masks you meant">
      <span class="ml">You meant the</span>
      {#each [0, 1, 2] as k (k)}
        <button type="button" class="btn btn-small" class:active={meant === k} aria-pressed={meant === k} data-testid={`fc-meant-${k}`} onclick={() => { meant = k as 0 | 1 | 2; pick = null; }}>{LEVEL[k]}</button>
      {/each}
    </div>
  {/if}

  {#if rows.length}
    <div class="cards" role="group" aria-label="The three candidate masks">
      {#each rows as r, i (i)}
        <button type="button" class="card" class:sel={shown === i} class:out={!r.ok} aria-pressed={shown === i} aria-disabled={!r.ok}
          data-testid={`fc-card-${i}`} data-ok={r.ok} data-area={r.cand.area} data-score={r.score.toFixed(2)}
          onclick={() => { if (r.ok) pick = i; }}>
          <svg viewBox={`0 0 ${SW} ${SH}`} class="thumb" aria-hidden="true">
            {#each SCENE_PATHS as p (p.id)}<path d={p.d} fill={p.color} fill-opacity="0.55" />{/each}
            <path d={rowPaths[i]} class="mask" />
          </svg>
          <span class="cn">{view === 'point' ? LEVEL[i] : `Match ${i + 1}`}: {r.cand.name}</span>
          <span class="cm">{r.cand.area} cells</span>
          <span class="cm">
            {#if !r.ok}ruled out by an extra point
            {:else if view === 'box'}box IoU {r.score.toFixed(2)}
            {:else}IoU with your target {r.score.toFixed(2)}{/if}
          </span>
          {#if sameAs[i] >= 0}<span class="cm same">same cells as card {sameAs[i] + 1}</span>{/if}
        </button>
      {/each}
    </div>
    <p class="note" aria-live="polite" data-testid="fc-note">
      {#if shownRow}
        Showing <b>{shownRow.cand.name}</b>: {shownRow.cand.area} of {W * H} cells ({((100 * shownRow.cand.area) / (W * H)).toFixed(1)}%).
      {:else}
        No candidate fits all your points. This toy only chooses among the three masks of the first point, and cannot build a new one.
      {/if}
    </p>
  {:else}
    <p class="note" data-testid="fc-note">Tap a second corner to see the masks that fit the box.</p>
  {/if}
  <div class="widget-row"><button type="button" class="btn btn-small clr" data-testid="fc-clear" onclick={clearAll}>Reset</button></div>
</div>

<style>
  .modes { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 0.5rem; }
  .mb { min-height: 44px; }
  .fc .active { border-color: var(--accent); background: var(--accent-soft); }
  .scene { display: block; width: 100%; max-width: 560px; margin: 0 auto; border-radius: 8px; border: 1px solid var(--c-axis); cursor: crosshair; touch-action: manipulation; }
  .scene:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .mask { fill: #1f6fd1; fill-opacity: 0.6; }
  .mk circle { stroke-width: 2; }
  .mk.first circle { fill: #ffffff; stroke: #1c1d21; }
  .mk.first .in { fill: #1f6fd1; stroke: none; }
  .mk.plus circle { fill: #ffffff; stroke: #18864b; stroke-width: 3; }
  .mk.minus circle { fill: #ffffff; stroke: #c62f2f; stroke-width: 3; }
  .mk.plus .sym { stroke: #18864b; } .mk.minus .sym { stroke: #c62f2f; }
  .sym { fill: none; stroke-width: 2.5; stroke-linecap: round; }
  .corner { fill: #ffffff; stroke: #1c1d21; stroke-width: 2; }
  .bx { fill: none; stroke: #ffffff; stroke-width: 3; stroke-dasharray: 8 5; }
  .cur-o { fill: none; stroke: #1c1d21; stroke-width: 2.5; }
  .cur-i { fill: none; stroke: #ffffff; stroke-width: 1.5; }
  .hint, .stat, .note { font-size: 0.85rem; margin: 0.4rem 0; overflow-wrap: anywhere; }
  .hint { color: var(--text-muted); }
  .meant { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; align-items: center; margin: 0.4rem 0; }
  .ml { grid-column: 1 / -1; }
  .meant .btn, .clr { min-height: 44px; }
  .ml { font-size: 0.85rem; font-weight: 600; }
  .cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin: 0.4rem 0; }
  .card { display: flex; flex-direction: column; gap: 2px; text-align: left; padding: 4px; border: 1.5px solid var(--c-axis); border-radius: 8px; background: var(--bg-elev); color: inherit; font: inherit; cursor: pointer; min-height: 44px; min-width: 0; }
  .card.sel { border-color: var(--accent); background: var(--accent-soft); }
  .card.out { opacity: 0.85; border-style: dashed; cursor: default; }
  .card.out .thumb { opacity: 0.5; }
  .thumb { width: 100%; height: auto; border-radius: 4px; }
  .cn { font-size: 0.74rem; font-weight: 700; overflow-wrap: anywhere; line-height: 1.2; }
  .cm { font-size: 0.7rem; color: var(--text-muted); overflow-wrap: anywhere; line-height: 1.2; }
  .cm.same { color: var(--c-second); }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  button[aria-disabled='true'] { cursor: default; }
  :global(html[data-lite='true']) .fc * { transition: none; animation: none; }
  @media (min-width: 640px) { .modes { grid-template-columns: repeat(4, 1fr); } .cn { font-size: 0.82rem; } .cm { font-size: 0.78rem; } }
</style>
