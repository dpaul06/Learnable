<script lang="ts">
  // P1.B1: drag the tip of a 2-D arrow; see the same vector as an arrow, a list and a point.
  import Plot from '../kit/Plot.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp, fmt, snap } from '../kit/math';

  type V = { x: number; y: number };
  let v = $state<V>({ x: 3, y: 1 });
  let snapOn = $state(true);
  let copies = $state(false);

  const LIM = 4.5;
  const place = (x: number, y: number): V => {
    const s = snapOn ? 0.5 : 0.01;
    return { x: clamp(snap(x, s), -LIM, LIM), y: clamp(snap(y, s), -LIM, LIM) };
  };

  const isZero = $derived(Math.abs(v.x) < 1e-9 && Math.abs(v.y) < 1e-9);
  const len = $derived(Math.hypot(v.x, v.y));

  const words = $derived.by(() => {
    const parts: string[] = [];
    if (Math.abs(v.x) > 1e-9) parts.push(`${fmt(Math.abs(v.x))} ${v.x > 0 ? 'right' : 'left'}`);
    if (Math.abs(v.y) > 1e-9) parts.push(`${fmt(Math.abs(v.y))} ${v.y > 0 ? 'up' : 'down'}`);
    return parts.length ? parts.join(', ') : 'no movement at all';
  });

  function preset(kind: string) {
    if (kind === 'a') v = { x: 3, y: 1 };
    if (kind === 'b') v = { x: -2, y: 3 };
    if (kind === 'zero') v = { x: 0, y: 0 };
  }
  const swap = () => { v = { x: v.y, y: v.x }; };

  function keyMove(e: KeyboardEvent) {
    const d = snapOn ? 0.5 : 0.1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    v = { x: clamp(+(v.x + m[0]).toFixed(2), -LIM, LIM), y: clamp(+(v.y + m[1]).toFixed(2), -LIM, LIM) };
  }

  // Where the extra copies of the arrow start (kept so that their tips stay inside the plot).
  const bases: V[] = [{ x: -3.5, y: -3 }, { x: 2.5, y: 3 }];
  const tail = (b: V): V => ({
    x: clamp(b.x, -5 - Math.min(0, v.x), 5 - Math.max(0, v.x)),
    y: clamp(b.y, -5 - Math.min(0, v.y), 5 - Math.max(0, v.y)),
  });
</script>

<div class="widget vec-widget">
  <p class="widget-title">Drag the tip of the arrow <span class="c-value">v</span></p>
  <div class="square">
    <Plot x={[-5, 5]} y={[-5, 5]} aspect={1} maxHeight={500} axesAtZero pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`An arrow from the origin to the point (${fmt(v.x)}, ${fmt(v.y)}). The vector v is the list (${fmt(v.x)}, ${fmt(v.y)}).`}>
      {#snippet children(s)}
        {@const o = { x: s.sx(0), y: s.sy(0) }}
        {@const T = { x: s.sx(v.x), y: s.sy(v.y) }}
        {@const g = arrowGeometry(o.x, o.y, T.x, T.y, 14)}

        {#if copies}
          {#each bases as b, i (i)}
            {@const t = tail(b)}
            {@const c = arrowGeometry(s.sx(t.x), s.sy(t.y), s.sx(t.x + v.x), s.sy(t.y + v.y), 12)}
            {#if !isZero}
              <line {...c.shaft} class="copy" />
              <polygon points={c.head} class="copy-head" />
            {/if}
            <circle cx={s.sx(t.x)} cy={s.sy(t.y)} r="3.5" class="copy-dot" />
          {/each}
        {/if}

        <!-- the two components as a staircase: along x, then along y.
             v₁'s label goes below the row of axis numbers (or above the axis when the arrow points down). -->
        {#if !isZero}
          <polyline class="stairs" points={`${o.x},${o.y} ${T.x},${o.y} ${T.x},${T.y}`} />
          <text class="comp" x={(o.x + T.x) / 2} y={o.y + (v.y >= 0 ? 34 : -8)} text-anchor="middle">v₁ = {fmt(v.x)}</text>
          <!-- v₂'s label sits outside the vertical leg, unless it would run off the plot edge
               (needed width estimated at ~7.2 px per character of 13 px text, plus the 8 px gap). -->
          {@const need = 8 + 7.2 * `v₂ = ${fmt(v.y)}`.length}
          {@const outward = v.x >= 0 ? s.sx(5) - T.x >= need : T.x - s.sx(-5) >= need}
          {@const right = (v.x >= 0) === outward}
          <text class="comp" x={T.x + (right ? 8 : -8)} y={(o.y + T.y) / 2 + 4} text-anchor={right ? 'start' : 'end'}>v₂ = {fmt(v.y)}</text>
        {/if}

        <line {...g.shaft} class="shaft" stroke="var(--c-value)" />
        <polygon points={g.head} fill="var(--c-value)" />
        <circle cx={o.x} cy={o.y} r="4" fill="var(--text)" />
        {#if isZero}
          <text class="zero-note" x={o.x + 12} y={o.y - 12}>the zero vector: a dot, no direction</text>
        {/if}

        <g class="handle" tabindex="0" role="button" data-testid="vv-handle"
          aria-label={`Tip of vector v at (${fmt(v.x)}, ${fmt(v.y)}). Drag, or use the arrow keys to move it.`}
          onkeydown={keyMove}
          {@attach draggable(() => s, (x, y) => { v = place(x, y); })}>
          <circle cx={T.x} cy={T.y} r="22" fill="transparent" />
          <circle class="handle-ring" cx={T.x} cy={T.y} r="8" fill="var(--bg-elev)" stroke="var(--c-value)" stroke-width="2.5" />
        </g>
      {/snippet}
    </Plot>
  </div>

  <div class="views">
    <div class="view" data-testid="vv-arrow">
      <h4>As an arrow</h4>
      <p>From the origin, go {words}.</p>
      <p class="muted">Length ≈ {fmt(len)} (Pythagoras; P1.B4)</p>
    </div>
    <div class="view" data-testid="vv-list">
      <h4>As a list</h4>
      <p><span class="c-value"><b><i>v</i></b></span> = ({fmt(v.x)}, {fmt(v.y)})</p>
      <p class="muted">entries <i>v</i><sub>1</sub> = {fmt(v.x)}, <i>v</i><sub>2</sub> = {fmt(v.y)}</p>
    </div>
    <div class="view" data-testid="vv-column">
      <h4>As a column</h4>
      <p class="colwrap"><span class="col"><span>{fmt(v.x)}</span><span>{fmt(v.y)}</span></span></p>
      <p class="muted">2 entries: in ℝ²</p>
    </div>
    <div class="view" data-testid="vv-point">
      <h4>As a point</h4>
      <p>the point at <i>x</i> = {fmt(v.x)}, <i>y</i> = {fmt(v.y)}</p>
      <p class="muted">where the arrow's tip lands</p>
    </div>
  </div>

  <p class="status" data-testid="vv-status" aria-live="polite">
    {#if isZero}
      The zero vector (0, 0): its arrow has length 0, so it has no direction. It is still a perfectly good vector.
    {:else}
      One object, three pictures: the arrow, the list ({fmt(v.x)}, {fmt(v.y)}) and the point share the same two numbers.
    {/if}
  </p>

  <div class="widget-row">
    <button class="btn btn-small" type="button" onclick={() => preset('a')}>(3, 1)</button>
    <button class="btn btn-small" type="button" onclick={() => preset('b')}>(−2, 3)</button>
    <button class="btn btn-small" type="button" data-testid="vv-zero" onclick={() => preset('zero')}>Zero vector</button>
    <button class="btn btn-small" type="button" data-testid="vv-swap" onclick={swap}>Swap the two entries</button>
  </div>
  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={copies} data-testid="vv-copies" /> Show copies that start elsewhere</label>
    <label class="chk"><input type="checkbox" bind:checked={snapOn} /> Snap to grid</label>
  </div>
  {#if copies}
    <p class="widget-hint" data-testid="vv-copies-note">The dashed arrows start at other points but have the same entries, so they are the same vector: a vector says how far to move, not where to start.</p>
  {/if}
</div>

<style>
  .square { max-width: 500px; margin: 0 auto; }
  .shaft { stroke-width: 3.5; stroke-linecap: round; }
  .stairs { fill: none; stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .comp { fill: var(--text-muted); font-size: 13px; font-variant-numeric: tabular-nums; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; }
  .copy { stroke: var(--c-value); stroke-width: 2.5; stroke-dasharray: 6 4; opacity: 0.65; stroke-linecap: round; }
  .copy-head { fill: var(--c-value); opacity: 0.65; }
  .copy-dot { fill: var(--c-value); opacity: 0.65; }
  .zero-note { fill: var(--text-muted); font-size: 13px; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; }
  .views { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; margin-top: 0.7rem; }
  @media (min-width: 52rem) { .views { grid-template-columns: repeat(4, 1fr); } }
  .view { background: var(--bg-sunken); border-radius: var(--radius-sm); padding: 0.5rem 0.65rem; min-width: 0; font-size: 0.9rem; }
  .view h4 { margin: 0 0 0.25rem; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.03em; color: var(--text-muted); }
  .view p { margin: 0.1rem 0; }
  .muted { color: var(--text-muted); font-size: 0.82rem; }
  .colwrap { display: flex; }
  .col { display: inline-flex; flex-direction: column; align-items: center; padding: 0 0.6rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 4px; font-variant-numeric: tabular-nums; font-weight: 700; min-width: 2.6rem; }
  .vlabel { font-style: italic; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
