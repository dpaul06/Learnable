<script lang="ts">
  // P1.B2: two draggable arrows a and b; the tip-to-tail picture of c·a + d·b, with sliders for c and d.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp, fmt, snap } from '../kit/math';
  import { placeLabels, tickRects } from './labels';

  type V = { x: number; y: number };
  let a = $state<V>({ x: 3, y: 1 });
  let b = $state<V>({ x: 1, y: 2 });
  let c = $state(1);
  let d = $state(1);
  let snapOn = $state(true);
  let parallelogram = $state(false);
  let fromBtoA = $state(false);

  const LIM = 4;
  const place = (x: number, y: number): V => {
    const s = snapOn ? 0.5 : 0.01;
    return { x: clamp(snap(x, s), -LIM, LIM), y: clamp(snap(y, s), -LIM, LIM) };
  };

  const ca = $derived({ x: c * a.x, y: c * a.y });
  const db = $derived({ x: d * b.x, y: d * b.y });
  const r = $derived({ x: ca.x + db.x, y: ca.y + db.y });

  // The plot zooms out in steps when the result would leave it.
  const R = $derived.by(() => {
    const m = Math.max(...[a, b, ca, db, r].flatMap((v) => [Math.abs(v.x), Math.abs(v.y)]));
    return [5, 7, 10, 17].find((L) => m + 0.7 <= L) ?? 17;
  });

  const term = (n: number) => (n < 0 ? `(${fmt(n)})` : fmt(n));
  const coef = (k: number, name: string) => (k === 1 ? name : k === -1 ? `−${name}` : `${fmt(k)}${name}`);
  const rname = $derived.by(() => {
    if (c === 0 && d === 0) return '0';
    if (c === 0) return coef(d, 'b');
    if (d === 0) return coef(c, 'a');
    return `${coef(c, 'a')} ${d < 0 ? '−' : '+'} ${coef(Math.abs(d), 'b')}`;
  });

  const det = $derived(a.x * b.y - a.y * b.x);
  const aZero = $derived(Math.abs(a.x) < 1e-9 && Math.abs(a.y) < 1e-9);
  const bZero = $derived(Math.abs(b.x) < 1e-9 && Math.abs(b.y) < 1e-9);

  const status = $derived.by(() => {
    if (aZero && bZero) return 'Both a and b are the zero vector, so every combination is the zero vector.';
    if (c === 0 && d === 0) return 'c = 0 and d = 0: every entry is 0, so the result is the zero vector, whatever a and b are.';
    if (Math.abs(det) < 1e-9) return 'a and b lie on one line through the origin, so c·a + d·b can only land on that line, however you choose c and d.';
    if (c === 1 && d === 1) return 'Tip to tail: walk along a, then along b. You end at a + b. Switch on the parallelogram to see that b first, then a, ends in the same place.';
    if (c === 1 && d === -1) return 'Subtraction: a − b is a + (−b). The same arrow also runs from the tip of b to the tip of a.';
    if (c === 0.5 && d === 0.5) return 'The average of a and b: exactly halfway between their tips.';
    if (Math.abs(c + d - 1) < 1e-9) return 'Here c + d = 1, so the result stays on the straight line through the tips of a and b.';
    return 'A linear combination: stretch a by c, stretch b by d, then add the two tip to tail.';
  });

  function preset(kind: string) {
    if (kind === 'sum') { c = 1; d = 1; }
    if (kind === 'diff') { c = 1; d = -1; }
    if (kind === 'avg') { c = 0.5; d = 0.5; }
    if (kind === 'reset') { a = { x: 3, y: 1 }; b = { x: 1, y: 2 }; c = 1; d = 1; }
  }

  function keyMove(which: 'a' | 'b', e: KeyboardEvent) {
    const step = snapOn ? 0.5 : 0.1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    const v = which === 'a' ? a : b;
    // With snap on, land on the 0.5 grid even if the tip was placed off-grid earlier.
    const g = (t: number) => (snapOn ? Math.round(t / step) * step : t);
    const next = { x: clamp(+g(v.x + m[0]).toFixed(2), -LIM, LIM), y: clamp(+g(v.y + m[1]).toFixed(2), -LIM, LIM) };
    if (which === 'a') a = next; else b = next;
  }
</script>

<div class="widget vs-widget">
  <p class="widget-title">Drag the tips of <span class="c-value">a</span> and <span class="c-second">b</span>, then change <i>c</i> and <i>d</i></p>
  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={520} axesAtZero pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`Vector a is (${fmt(a.x)}, ${fmt(a.y)}) and vector b is (${fmt(b.x)}, ${fmt(b.y)}). With c = ${fmt(c)} and d = ${fmt(d)}, the combination c times a plus d times b is (${fmt(r.x)}, ${fmt(r.y)}).`}>
      {#snippet children(s)}
        {@const P = (v: V) => ({ x: s.sx(v.x), y: s.sy(v.y) })}
        {@const o = P({ x: 0, y: 0 })}
        {@const A = P(a)}
        {@const B = P(b)}
        {@const CA = P(ca)}
        {@const R2 = P(r)}
        {@const DB = P(db)}
        {@const arrow = (p: V, q: V, head = 12) => arrowGeometry(p.x, p.y, q.x, q.y, head)}
        {@const dir = (p: V, q: V) => (Math.hypot(q.x - p.x, q.y - p.y) < 1 ? -Math.PI / 4 : Math.atan2(q.y - p.y, q.x - p.x))}

        {#if parallelogram}
          {@const g1 = arrow(o, DB)}
          {@const g2 = arrow(DB, R2)}
          <line {...g1.shaft} class="par" stroke="var(--c-second)" />
          <polygon points={g1.head} class="par-head" fill="var(--c-second)" />
          <line {...g2.shaft} class="par" stroke="var(--c-value)" />
          <polygon points={g2.head} class="par-head" fill="var(--c-value)" />
        {/if}

        {#if fromBtoA}
          {@const gd = arrow(B, A, 12)}
          <line {...gd.shaft} class="diff" />
          <polygon points={gd.head} class="diff-head" />
        {/if}

        <!-- the originals, thin -->
        {@const ga = arrow(o, A, 12)}
        {@const gb = arrow(o, B, 12)}
        <line {...ga.shaft} class="thin" stroke="var(--c-value)" />
        <polygon points={ga.head} fill="var(--c-value)" />
        <line {...gb.shaft} class="thin" stroke="var(--c-second)" />
        <polygon points={gb.head} fill="var(--c-second)" />

        <!-- the path: c·a from the origin, then d·b from its tip -->
        {@const p1 = arrow(o, CA)}
        {@const p2 = arrow(CA, R2)}
        <line {...p1.shaft} class="path" stroke="var(--c-value)" />
        <polygon points={p1.head} class="path-head" fill="var(--c-value)" />
        <line {...p2.shaft} class="path" stroke="var(--c-second)" />
        <polygon points={p2.head} class="path-head" fill="var(--c-second)" />

        <!-- the result -->
        {@const gr = arrow(o, R2, 14)}
        <line {...gr.shaft} class="res" />
        <polygon points={gr.head} fill="var(--text)" />
        <circle cx={o.x} cy={o.y} r="4" fill="var(--text)" />

        {#each placeLabels([
          { text: 'a', x: A.x, y: A.y, ang: dir(o, A), size: 18 },
          { text: 'b', x: B.x, y: B.y, ang: dir(o, B), size: 18 },
          { text: rname, x: R2.x, y: R2.y, ang: dir(o, R2), size: 15 },
          ...(fromBtoA ? [{ text: 'a − b', x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, ang: dir(B, A) + Math.PI / 2, size: 14 }] : []),
        ], s, tickRects(s, [-R, R], [-R, R])) as l, i (i)}
          <text class={`lbl l${i}`} x={l.x} y={l.y} text-anchor="middle"
            fill={i === 0 ? 'var(--c-value)' : i === 1 ? 'var(--c-second)' : i === 2 ? 'var(--text)' : 'var(--text-muted)'}
            data-testid={`vs-label-${i}`}>{l.text}</text>
        {/each}

        {#each [['a', A], ['b', B]] as [name, pt] (name)}
          {@const n = name as 'a' | 'b'}
          {@const p = pt as V}
          <g class="handle" tabindex="0" role="button" data-testid={`vs-handle-${n}`}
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

  <div class="sliders">
    <Slider label="c (scales a)" bind:value={c} min={-2} max={2} step={0.25} />
    <Slider label="d (scales b)" bind:value={d} min={-2} max={2} step={0.25} />
  </div>

  <div class="readouts two">
    <div class="full"><span class="c-value"><b>a</b></span> = ({fmt(a.x)}, {fmt(a.y)}), <span class="c-second"><b>b</b></span> = ({fmt(b.x)}, {fmt(b.y)})</div>
    <div data-testid="vs-entry1">entry 1: {term(c)}×{term(a.x)} + {term(d)}×{term(b.x)} = {fmt(r.x)}</div>
    <div data-testid="vs-entry2">entry 2: {term(c)}×{term(a.y)} + {term(d)}×{term(b.y)} = {fmt(r.y)}</div>
    <div class="full" data-testid="vs-result"><strong>{rname} = ({fmt(r.x)}, {fmt(r.y)})</strong></div>
  </div>
  <p class="status" data-testid="vs-status" aria-live="polite">{status}</p>

  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="vs-sum" onclick={() => preset('sum')}>a + b</button>
    <button class="btn btn-small" type="button" data-testid="vs-diff" onclick={() => preset('diff')}>a − b</button>
    <button class="btn btn-small" type="button" data-testid="vs-avg" onclick={() => preset('avg')}>Average</button>
    <button class="btn btn-small" type="button" onclick={() => preset('reset')}>Reset</button>
  </div>
  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={parallelogram} data-testid="vs-par" /> Show the other order (parallelogram)</label>
    <label class="chk"><input type="checkbox" bind:checked={fromBtoA} data-testid="vs-btoa" /> Show the arrow from b to a</label>
    <label class="chk"><input type="checkbox" bind:checked={snapOn} /> Snap to grid</label>
  </div>
  <p class="widget-hint">Thin arrows are <span class="c-value">a</span> and <span class="c-second">b</span>. The thick arrows are <i>c</i>·<span class="c-value">a</span> followed by <i>d</i>·<span class="c-second">b</span>, tip to tail. The black arrow is the result, from the origin to where you end up.</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .thin { stroke-width: 2.25; stroke-linecap: round; }
  .path { stroke-width: 5; stroke-linecap: round; opacity: 0.45; }
  .path-head { opacity: 0.45; }
  .res { stroke: var(--text); stroke-width: 3.5; stroke-linecap: round; }
  .par { stroke-width: 2.5; stroke-dasharray: 6 4; opacity: 0.7; stroke-linecap: round; }
  .par-head { opacity: 0.7; }
  .diff { stroke: var(--text-muted); stroke-width: 2.5; stroke-dasharray: 6 4; stroke-linecap: round; }
  .diff-head { fill: var(--text-muted); }
  .lbl { font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; font-size: 16px; }
  .l0, .l1 { font-size: 18px; }
  .l2 { font-size: 15px; }
  .l3 { font-size: 14px; }
  .sliders { display: grid; grid-template-columns: 1fr; gap: 0.2rem 1.25rem; margin-top: 0.6rem; }
  @media (min-width: 40rem) { .sliders { grid-template-columns: 1fr 1fr; } }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
