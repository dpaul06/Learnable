<script lang="ts">
  // P1.B4: "who is nearest?" A draggable query point and five fixed points; the nearest under L1, L2 and L∞.
  import Plot from '../kit/Plot.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt, snap } from '../kit/math';
  import { placeLabels, tickRects } from './labels';
  import { ballPoints, pnorm, type V } from './norms';

  const LIM = 4.5;
  const POINTS: { name: string; x: number; y: number }[] = [
    { name: 'A', x: 3.5, y: 0 },
    { name: 'B', x: -2.5, y: -2.5 },
    { name: 'C', x: -3, y: -1 },
    { name: 'D', x: 3, y: -3 },
    { name: 'E', x: -3.5, y: 3.5 },
  ];
  const NORMS = [
    { key: 'l1', name: 'L1', p: 1 },
    { key: 'l2', name: 'L2', p: 2 },
    { key: 'linf', name: 'L∞', p: Infinity },
  ] as const;

  let q = $state<V>({ x: 0, y: 0 });
  let show = $state<'l1' | 'l2' | 'linf'>('l2');

  const place = (x: number, y: number): V => ({ x: clamp(snap(x, 0.5), -LIM, LIM), y: clamp(snap(y, 0.5), -LIM, LIM) });

  // For each norm: the distance to every point, and which point(s) are nearest (ties are all marked).
  const results = $derived(
    NORMS.map((n) => {
      const d = POINTS.map((pt) => pnorm({ x: pt.x - q.x, y: pt.y - q.y }, n.p));
      const m = Math.min(...d);
      const near = POINTS.filter((_, i) => Math.abs(d[i] - m) < 1e-9).map((pt) => pt.name);
      return { ...n, d, m, near };
    }),
  );
  const showN = $derived(results.find((r) => r.key === show)!);
  const agree = $derived(new Set(results.map((r) => r.near.join('+'))).size === 1);
  const status = $derived(
    agree
      ? `All three norms agree: the nearest point is ${results[0].near.join(' and ')}. Move the query point to a place where they disagree.`
      : 'The norms disagree about which point is nearest. Same points, same query: only the way of measuring distance changed.',
  );
  const pts = (list: V[], sx: (x: number) => number, sy: (y: number) => number) => list.map((r) => `${sx(r.x)},${sy(r.y)}`).join(' ');

  function keyMove(e: KeyboardEvent) {
    const step = 0.5;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    q = place(q.x + m[0], q.y + m[1]);
  }
</script>

<div class="widget np-widget">
  <p class="widget-title">Which point is nearest to <span class="c-value">q</span>? Drag <span class="c-value">q</span> and see.</p>
  <div class="square">
    <Plot x={[-5, 5]} y={[-5, 5]} aspect={1} maxHeight={520} axesAtZero pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`Query point q at (${fmt(q.x)}, ${fmt(q.y)}) and five fixed points A to E. Nearest by L1: ${results[0].near.join(' and ')}. Nearest by L2: ${results[1].near.join(' and ')}. Nearest by L-infinity: ${results[2].near.join(' and ')}.`}>
      {#snippet children(sc)}
        {@const Q = { x: sc.sx(q.x), y: sc.sy(q.y) }}
        {#if showN.m > 0}
          <polygon class="ring" data-testid="np-ball" points={pts(ballPoints(showN.p, showN.m).map((r) => ({ x: r.x + q.x, y: r.y + q.y })), sc.sx, sc.sy)} />
        {/if}
        {#each POINTS as pt, i (pt.name)}
          {@const X = { x: sc.sx(pt.x), y: sc.sy(pt.y) }}
          {#each results as r (r.key)}
            {#if r.near.includes(pt.name)}
              {#if r.key === 'l1'}
                <polygon class="mark m1" points={`${X.x},${X.y - 15} ${X.x + 15},${X.y} ${X.x},${X.y + 15} ${X.x - 15},${X.y}`} />
              {:else if r.key === 'l2'}
                <circle class="mark m2" cx={X.x} cy={X.y} r="11" />
              {:else}
                <rect class="mark mi" x={X.x - 18} y={X.y - 18} width="36" height="36" />
              {/if}
            {/if}
          {/each}
          <circle cx={X.x} cy={X.y} r="6" fill="var(--c-second)" />
        {/each}
        {#each placeLabels(
          [
            ...POINTS.map((pt) => ({ text: pt.name, x: sc.sx(pt.x), y: sc.sy(pt.y), ang: Math.atan2(sc.sy(pt.y) - sc.sy(q.y), sc.sx(pt.x) - sc.sx(q.x)) || 0, size: 16 })),
            { text: 'q', x: Q.x, y: Q.y, ang: -Math.PI / 4, size: 18 },
          ],
          sc,
          tickRects(sc, [-5, 5], [-5, 5]),
        ) as l, i (i)}
          <text class="lbl" x={l.x} y={l.y} text-anchor="middle" fill={i === POINTS.length ? 'var(--c-value)' : 'var(--c-second)'} data-testid="np-label">{l.text}</text>
        {/each}
        <g class="handle" tabindex="0" role="button" data-testid="np-handle"
          aria-label={`Query point q at (${fmt(q.x)}, ${fmt(q.y)}). Drag, or use the arrow keys to move it.`}
          onkeydown={keyMove}
          {@attach draggable(() => sc, (x, y) => { q = place(x, y); })}>
          <circle cx={Q.x} cy={Q.y} r="22" fill="transparent" />
          <circle class="handle-ring" cx={Q.x} cy={Q.y} r="8" fill="var(--bg-elev)" stroke="var(--c-value)" stroke-width="2.5" />
        </g>
      {/snippet}
    </Plot>
  </div>

  <div class="widget-row" role="radiogroup" aria-label="Which ball to draw around q">
    <span class="rlabel">Draw the ball around <span class="c-value">q</span> for:</span>
    {#each NORMS as n (n.key)}
      <button type="button" role="radio" aria-checked={show === n.key} class="btn btn-small" class:active={show === n.key} data-testid={`np-show-${n.key}`} onclick={() => (show = n.key)}>{n.name}</button>
    {/each}
  </div>

  <table class="dist" data-testid="np-table">
    <thead>
      <tr><th scope="col">Distance from <i>q</i> to…</th>{#each POINTS as pt (pt.name)}<th scope="col">{pt.name}</th>{/each}<th scope="col">Nearest</th></tr>
    </thead>
    <tbody>
      {#each results as r (r.key)}
        <tr data-testid={`np-row-${r.key}`}>
          <th scope="row">{r.name} <span class="shape" aria-hidden="true">{r.key === 'l1' ? '◇' : r.key === 'l2' ? '○' : '□'}</span></th>
          {#each POINTS as pt, i (pt.name)}<td class:best={r.near.includes(pt.name)}>{fmt(r.d[i], 2)}</td>{/each}
          <td class="nearest" data-testid={`np-near-${r.key}`}>{r.near.join(' & ')}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="status" data-testid="np-status" aria-live="polite">{status}</p>
  <p class="widget-hint">The nearest point is marked with a diamond (L1), a circle (L2) or a square (L∞). The grey outline is the ball around <span class="c-value">q</span> that just touches the nearest point under the chosen norm: nothing is inside it. <b>q</b> is at ({fmt(q.x)}, {fmt(q.y)}).</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .ring { fill: color-mix(in srgb, var(--c-neutral) 14%, transparent); stroke: var(--text-muted); stroke-width: 2; stroke-dasharray: 7 5; stroke-linejoin: round; }
  .mark { fill: none; stroke: var(--text); stroke-width: 2.5; }
  .m1 { stroke-linejoin: round; }
  .lbl { font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; font-size: 16px; }
  .rlabel { font-size: 0.9rem; }
  .btn.active { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .dist { width: 100%; border-collapse: collapse; margin-top: 0.7rem; font-size: 0.85rem; font-variant-numeric: tabular-nums; }
  .dist th, .dist td { padding: 0.3rem 0.35rem; text-align: center; border-bottom: 1px solid var(--border); }
  .dist thead th:first-child, .dist tbody th { text-align: left; white-space: nowrap; }
  .dist td.best { font-weight: 800; background: color-mix(in srgb, var(--c-good) 14%, transparent); }
  .dist td.nearest { font-weight: 800; white-space: nowrap; }
  .dist thead th:first-child { white-space: normal; }
  @media (max-width: 30rem) { .dist { font-size: 0.78rem; } .dist th, .dist td { padding: 0.25rem 0.2rem; } }
</style>
