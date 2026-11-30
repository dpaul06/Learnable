<script lang="ts">
  // P1.B3: drag two vectors and watch the dot product, angle and projection update.
  import Plot from '../kit/Plot.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp, fmt, snap } from '../kit/math';

  type V = { x: number; y: number };
  let a = $state<V>({ x: 3, y: 1 });
  let b = $state<V>({ x: 1, y: 2.5 });
  let snapOn = $state(true);

  const LIM = 4.5;
  const place = (x: number, y: number): V => {
    const s = snapOn ? 0.5 : 0.01;
    return { x: clamp(snap(x, s), -LIM, LIM), y: clamp(snap(y, s), -LIM, LIM) };
  };

  const dot = $derived(a.x * b.x + a.y * b.y);
  const lenA = $derived(Math.hypot(a.x, a.y));
  const lenB = $derived(Math.hypot(b.x, b.y));
  const zero = $derived(lenA < 1e-9 || lenB < 1e-9);
  const cos = $derived(zero ? NaN : clamp(dot / (lenA * lenB), -1, 1));
  const deg = $derived((Math.acos(cos) * 180) / Math.PI);
  // Projection of b onto the line through a: (a·b / |a|²) a
  const proj = $derived(lenA < 1e-9 ? { x: 0, y: 0 } : { x: (dot / lenA ** 2) * a.x, y: (dot / lenA ** 2) * a.y });

  const verdict = $derived.by(() => {
    if (zero) return { cls: '', text: 'One vector is zero, so it has no direction: the angle and the cosine are undefined. The dot product is 0.' };
    if (Math.abs(dot) < 1e-9) return { cls: '', text: 'Perpendicular (exactly 90°): the dot product is exactly 0.' };
    if (Math.abs(cos) < 0.02) return { cls: '', text: 'Almost perpendicular (about 90°): the angle is within about 1° of 90°, but the dot product is not exactly 0.' };
    if (cos > 0.98) return { cls: 'good', text: 'Same or almost the same direction: the dot product is close to its largest possible value for these lengths.' };
    if (cos < -0.98) return { cls: 'bad', text: 'Opposite or almost opposite directions: the dot product is close to its most negative possible value for these lengths.' };
    return cos > 0
      ? { cls: 'good', text: 'Pointing roughly the same way (angle under 90°): positive.' }
      : { cls: 'bad', text: 'Pointing roughly opposite ways (angle over 90°): negative.' };
  });

  function presets(kind: string) {
    if (kind === 'same') { a = { x: 3, y: 1 }; b = { x: 1.5, y: 0.5 }; }
    if (kind === 'perp') { a = { x: 3, y: 1 }; b = { x: -1, y: 3 }; }
    if (kind === 'opposite') { a = { x: 3, y: 1 }; b = { x: -3, y: -1 }; }
    if (kind === 'random') {
      const r = () => snap(Math.random() * 8 - 4, 0.5) || 0.5;
      a = { x: r(), y: r() }; b = { x: r(), y: r() };
    }
  }

  function keyMove(which: 'a' | 'b', e: KeyboardEvent) {
    const d = snapOn ? 0.5 : 0.1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    const v = which === 'a' ? a : b;
    const next = { x: clamp(+(v.x + m[0]).toFixed(2), -LIM, LIM), y: clamp(+(v.y + m[1]).toFixed(2), -LIM, LIM) };
    if (which === 'a') a = next; else b = next;
  }

  const sign = $derived(zero || Math.abs(cos) < 0.02 ? 'var(--c-neutral)' : dot > 0 ? 'var(--c-good)' : 'var(--c-bad)');
  const term = (n: number) => (n < 0 ? `(${fmt(n)})` : fmt(n));
</script>

<div class="widget dot-widget">
  <p class="widget-title">Drag the tips of <span class="c-value">a</span> and <span class="c-second">b</span></p>
  <div class="square">
    <Plot x={[-5, 5]} y={[-5, 5]} aspect={1} maxHeight={520} axesAtZero pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`Two vectors from the origin. a is (${fmt(a.x)}, ${fmt(a.y)}), b is (${fmt(b.x)}, ${fmt(b.y)}). Their dot product is ${fmt(dot)} and the angle between them is ${zero ? 'undefined' : fmt(deg, 0) + ' degrees'}.`}>
      {#snippet children(s)}
        {@const o = { x: s.sx(0), y: s.sy(0) }}
        {@const A = { x: s.sx(a.x), y: s.sy(a.y) }}
        {@const B = { x: s.sx(b.x), y: s.sy(b.y) }}
        {@const P = { x: s.sx(proj.x), y: s.sy(proj.y) }}
        {@const ga = arrowGeometry(o.x, o.y, A.x, A.y, 14)}
        {@const gb = arrowGeometry(o.x, o.y, B.x, B.y, 14)}

        <!-- line through a, so the projection is visible even when it falls "behind" a -->
        {#if lenA > 1e-9}
          <line x1={s.sx(-a.x * 10)} y1={s.sy(-a.y * 10)} x2={s.sx(a.x * 10)} y2={s.sy(a.y * 10)} class="a-line" />
        {/if}
        <!-- projection ("shadow") of b onto a -->
        {#if !zero}
          <line x1={o.x} y1={o.y} x2={P.x} y2={P.y} stroke={sign} stroke-width="9" stroke-linecap="round" opacity="0.35" />
          <line x1={B.x} y1={B.y} x2={P.x} y2={P.y} class="drop" />
          <!-- angle arc -->
          {@const r = 34}
          {@const t0 = Math.atan2(a.y, a.x)}
          {@const t1 = Math.atan2(b.y, b.x)}
          {@const diff = Math.atan2(Math.sin(t1 - t0), Math.cos(t1 - t0))}
          {@const steps = 24}
          <polyline class="arc"
            points={Array.from({ length: steps + 1 }, (_, i) => {
              const t = t0 + (diff * i) / steps;
              return `${o.x + r * Math.cos(t)},${o.y - r * Math.sin(t)}`;
            }).join(' ')} />
          <text class="arc-label" x={o.x + (r + 16) * Math.cos(t0 + diff / 2)} y={o.y - (r + 16) * Math.sin(t0 + diff / 2) + 4} text-anchor="middle">θ</text>
        {/if}

        <line {...ga.shaft} class="shaft" stroke="var(--c-value)" />
        <polygon points={ga.head} fill="var(--c-value)" />
        <line {...gb.shaft} class="shaft" stroke="var(--c-second)" />
        <polygon points={gb.head} fill="var(--c-second)" />

        <text class="vlabel" x={A.x + 10} y={A.y - 10} fill="var(--c-value)">a</text>
        <text class="vlabel" x={B.x + 10} y={B.y - 10} fill="var(--c-second)">b</text>

        <!-- Drag handles: large invisible hit area, keyboard-movable -->
        {#each [['a', A], ['b', B]] as [name, pt] (name)}
          {@const n = name as 'a' | 'b'}
          {@const p = pt as { x: number; y: number }}
          <g class="handle" tabindex="0" role="button"
            aria-label={`Tip of vector ${n} at (${fmt(n === 'a' ? a.x : b.x)}, ${fmt(n === 'a' ? a.y : b.y)}). Drag, or use the arrow keys to move it.`}
            onkeydown={(e) => keyMove(n, e)}
            {@attach draggable(() => s, (x, y) => { if (n === 'a') a = place(x, y); else b = place(x, y); })}>
            <circle cx={p.x} cy={p.y} r="22" fill="transparent" />
            <circle class="handle-ring" cx={p.x} cy={p.y} r="8" fill="var(--bg-elev)" stroke={n === 'a' ? 'var(--c-value)' : 'var(--c-second)'} stroke-width="2.5" />
          </g>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="readouts two">
    <div><span class="c-value">a</span> = ({fmt(a.x)}, {fmt(a.y)})</div>
    <div><span class="c-second">b</span> = ({fmt(b.x)}, {fmt(b.y)})</div>
    <div class="full">
      <span class="c-value">a</span>·<span class="c-second">b</span> = {term(a.x)}×{term(b.x)} + {term(a.y)}×{term(b.y)} = <strong style:color={sign}>{fmt(dot)}</strong>
    </div>
    <div>‖<span class="c-value">a</span>‖ = {fmt(lenA)}</div>
    <div>‖<span class="c-second">b</span>‖ = {fmt(lenB)}</div>
    <div>cos θ = {zero ? '—' : fmt(cos)}</div>
    <div>θ = {zero ? '—' : `${fmt(deg, 1)}°`}</div>
  </div>
  <p class={`status ${verdict.cls}`} aria-live="polite">{verdict.text}</p>

  <div class="widget-row">
    <button class="btn btn-small" type="button" onclick={() => presets('same')}>Same direction</button>
    <button class="btn btn-small" type="button" onclick={() => presets('perp')}>Perpendicular</button>
    <button class="btn btn-small" type="button" onclick={() => presets('opposite')}>Opposite</button>
    <button class="btn btn-small" type="button" onclick={() => presets('random')}>Random</button>
    <label class="snap"><input type="checkbox" bind:checked={snapOn} /> Snap to grid</label>
  </div>
  <p class="widget-hint">The thick shaded segment is the "shadow" of <span class="c-second">b</span> on the line through <span class="c-value">a</span>: green when it points along <span class="c-value">a</span>, red when it points backwards.</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .shaft { stroke-width: 3.5; stroke-linecap: round; }
  .a-line { stroke: var(--c-value); stroke-width: 1; stroke-dasharray: 2 5; opacity: 0.6; }
  .drop { stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .arc { fill: none; stroke: var(--text-muted); stroke-width: 1.5; }
  .arc-label { fill: var(--text-muted); font-size: 14px; font-style: italic; }
  .vlabel { font-size: 18px; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; }
  .snap { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; margin-left: auto; cursor: pointer; }
  .snap input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
