<script lang="ts">
  // P1.B4: the triangle inequality. Walk along a, then along b; compare the detour with the direct path a + b.
  import Plot from '../kit/Plot.svelte';
  import { arrowGeometry, clamp, fmt, snap } from '../kit/math';
  import { draggable } from '../kit/drag';
  import { placeLabels, tickRects } from './labels';
  import { pnorm, type V } from './norms';

  const LIM = 4;
  let a = $state<V>({ x: 3, y: 0 });
  let b = $state<V>({ x: 0, y: 4 });
  let which = $state<'l1' | 'l2' | 'linf'>('l2');
  const NORMS = [
    { key: 'l1', name: 'L1', p: 1 },
    { key: 'l2', name: 'L2', p: 2 },
    { key: 'linf', name: 'L∞', p: Infinity },
  ] as const;
  const P = $derived(NORMS.find((n) => n.key === which)!.p);

  const place = (x: number, y: number): V => ({ x: clamp(snap(x, 0.5), -LIM, LIM), y: clamp(snap(y, 0.5), -LIM, LIM) });
  const sum = $derived({ x: a.x + b.x, y: a.y + b.y });
  const na = $derived(pnorm(a, P));
  const nb = $derived(pnorm(b, P));
  const ns = $derived(pnorm(sum, P));
  const gap = $derived(na + nb - ns);
  const R = 8.5; // plot half-width: a + b can reach (±8, ±8)

  const sameWay = $derived(a.x * b.y - a.y * b.x === 0 && (a.x * b.x + a.y * b.y >= 0));
  const status = $derived.by(() => {
    if (Math.abs(gap) < 1e-9) {
      return sameWay
        ? 'Equal: a and b point the same way (or one is zero), so the detour is no longer than the direct path.'
        : 'Equal here, though the vectors do not point exactly the same way. This can happen for L1 and L∞, but never for L2 unless the vectors point the same way.';
    }
    return `The direct path is shorter by ${fmt(gap, 3)}. It can never be longer: ‖a + b‖ ≤ ‖a‖ + ‖b‖ always holds.`;
  });

  function keyMove(which: 'a' | 'b', e: KeyboardEvent) {
    const step = 0.5;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    const v = which === 'a' ? a : b;
    const next = place(v.x + m[0], v.y + m[1]);
    if (which === 'a') a = next; else b = next;
  }
  const preset = (k: string) => {
    if (k === 'perp') { a = { x: 3, y: 0 }; b = { x: 0, y: 4 }; }
    if (k === 'same') { a = { x: 3, y: 1 }; b = { x: 1.5, y: 0.5 }; }
    if (k === 'opp') { a = { x: 3, y: 1 }; b = { x: -1.5, y: -0.5 }; }
  };
</script>

<div class="widget ti-widget">
  <p class="widget-title">Detour or direct? Drag the tips of <span class="c-value">a</span> and <span class="c-second">b</span></p>
  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={520} axesAtZero pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`Vector a is (${fmt(a.x)}, ${fmt(a.y)}) and vector b is (${fmt(b.x)}, ${fmt(b.y)}). Walking along a then b has total length ${fmt(na + nb, 3)}; the direct path a plus b has length ${fmt(ns, 3)}.`}>
      {#snippet children(sc)}
        {@const pt = (v: V) => ({ x: sc.sx(v.x), y: sc.sy(v.y) })}
        {@const o = pt({ x: 0, y: 0 })}
        {@const A = pt(a)}
        {@const S = pt(sum)}
        {@const g1 = arrowGeometry(o.x, o.y, A.x, A.y, 12)}
        {@const g2 = arrowGeometry(A.x, A.y, S.x, S.y, 12)}
        {@const g3 = arrowGeometry(o.x, o.y, S.x, S.y, 14)}
        <line {...g3.shaft} class="direct" />
        <polygon points={g3.head} fill="var(--text)" />
        <line {...g1.shaft} class="leg" stroke="var(--c-value)" />
        <polygon points={g1.head} fill="var(--c-value)" />
        <line {...g2.shaft} class="leg" stroke="var(--c-second)" />
        <polygon points={g2.head} fill="var(--c-second)" />
        <circle cx={o.x} cy={o.y} r="4" fill="var(--text)" />
        {#each placeLabels(
          [
            { text: 'a', x: A.x, y: A.y, ang: Math.atan2(A.y - o.y, A.x - o.x) || 0, size: 18 },
            { text: 'b', x: S.x, y: S.y, ang: Math.atan2(S.y - A.y, S.x - A.x) || 0, size: 18 },
            { text: 'a + b', x: (o.x + S.x) / 2, y: (o.y + S.y) / 2, ang: Math.atan2(S.y - o.y, S.x - o.x) - Math.PI / 2, size: 15 },
          ],
          sc,
          tickRects(sc, [-R, R], [-R, R]),
        ) as l, i (i)}
          <text class="lbl" x={l.x} y={l.y} text-anchor="middle" fill={i === 0 ? 'var(--c-value)' : i === 1 ? 'var(--c-second)' : 'var(--text)'} data-testid={`ti-label-${i}`}>{l.text}</text>
        {/each}
        <!-- Handles: the tip of a, and the tip of b measured from the origin (drawn at the end of the walk) -->
        <g class="handle" tabindex="0" role="button" data-testid="ti-handle-a"
          aria-label={`Tip of vector a at (${fmt(a.x)}, ${fmt(a.y)}). Drag, or use the arrow keys to move it.`}
          onkeydown={(e) => keyMove('a', e)}
          {@attach draggable(() => sc, (x, y) => { a = place(x, y); })}>
          <circle cx={A.x} cy={A.y} r="22" fill="transparent" />
          <circle class="handle-ring" cx={A.x} cy={A.y} r="8" fill="var(--bg-elev)" stroke="var(--c-value)" stroke-width="2.5" />
        </g>
        <g class="handle" tabindex="0" role="button" data-testid="ti-handle-b"
          aria-label={`Tip of vector b, drawn from the tip of a, at the point a plus b, which is (${fmt(sum.x)}, ${fmt(sum.y)}). Drag, or use the arrow keys to change b, now (${fmt(b.x)}, ${fmt(b.y)}).`}
          onkeydown={(e) => keyMove('b', e)}
          {@attach draggable(() => sc, (x, y) => { b = place(x - a.x, y - a.y); })}>
          <circle cx={S.x} cy={S.y} r="22" fill="transparent" />
          <circle class="handle-ring" cx={S.x} cy={S.y} r="8" fill="var(--bg-elev)" stroke="var(--c-second)" stroke-width="2.5" />
        </g>
      {/snippet}
    </Plot>
  </div>

  <div class="widget-row" role="radiogroup" aria-label="Which norm to measure with">
    <span class="rlabel">Measure with:</span>
    {#each NORMS as n (n.key)}
      <button type="button" role="radio" aria-checked={which === n.key} class="btn btn-small" class:active={which === n.key} data-testid={`ti-${n.key}`} onclick={() => (which = n.key)}>{n.name}</button>
    {/each}
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="ti-perp" onclick={() => preset('perp')}>Perpendicular</button>
    <button type="button" class="btn btn-small" data-testid="ti-same" onclick={() => preset('same')}>Same direction</button>
    <button type="button" class="btn btn-small" data-testid="ti-opp" onclick={() => preset('opp')}>Opposite directions</button>
  </div>
  <div class="readouts two">
    <div class="full"><span class="c-value"><b>a</b></span> = ({fmt(a.x)}, {fmt(a.y)}), <span class="c-second"><b>b</b></span> = ({fmt(b.x)}, {fmt(b.y)}), a + b = ({fmt(sum.x)}, {fmt(sum.y)})</div>
    <div data-testid="ti-na">‖a‖ = {fmt(na, 3)}</div>
    <div data-testid="ti-nb">‖b‖ = {fmt(nb, 3)}</div>
    <div data-testid="ti-detour">Detour ‖a‖ + ‖b‖ = {fmt(na + nb, 3)}</div>
    <div data-testid="ti-direct">Direct ‖a + b‖ = {fmt(ns, 3)}</div>
  </div>
  <p class="status" data-testid="ti-status" aria-live="polite">{status}</p>
  <p class="widget-hint">Walk along <span class="c-value">a</span>, then along <span class="c-second">b</span> (the pink arrow starts at the tip of <span class="c-value">a</span>; its tip is the second handle). The black arrow is the direct path, a + b. The triangle inequality says the direct path is never longer than the detour.</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .leg { stroke-width: 3; stroke-linecap: round; }
  .direct { stroke: var(--text); stroke-width: 3.5; stroke-linecap: round; }
  .lbl { font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; font-size: 16px; }
  .rlabel { font-size: 0.9rem; }
  .btn.active { background: var(--accent); border-color: var(--accent); color: var(--bg); }
</style>
