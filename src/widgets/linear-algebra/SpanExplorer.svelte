<script lang="ts">
  // P1.B7: two vectors a and b in the plane. The widget shows everything they can make with
  // c1*a + c2*b (their span), says whether they are independent, and answers "how do I reach the point t?".
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp, fmt, snap } from '../kit/math';
  import { placeLabels, tickRects } from './labels';

  type V = { x: number; y: number };
  let a = $state<V>({ x: 2, y: 1 });
  let b = $state<V>({ x: -1, y: 2 });
  let t = $state<V>({ x: 3, y: 4 });
  let snapOn = $state(true);
  const LIM = 4;

  const ZERO = 1e-9; // a vector shorter than this is the zero vector
  const PARALLEL = 1e-6; // sin of the angle below this: on one line (only float noise is left)
  const NEAR = 0.1; // sin of the angle below this (about 5.7 degrees): nearly parallel

  const na = $derived(Math.hypot(a.x, a.y));
  const nb = $derived(Math.hypot(b.x, b.y));
  const cross = $derived(a.x * b.y - a.y * b.x);
  const dot = $derived(a.x * b.x + a.y * b.y);

  type Kind = 'both-zero' | 'a-zero' | 'b-zero' | 'parallel' | 'independent';
  const kind = $derived.by((): Kind => {
    const zA = na < ZERO;
    const zB = nb < ZERO;
    if (zA && zB) return 'both-zero';
    if (zA) return 'a-zero';
    if (zB) return 'b-zero';
    return Math.abs(cross) / (na * nb) < PARALLEL ? 'parallel' : 'independent';
  });
  const sin = $derived(na < ZERO || nb < ZERO ? 0 : Math.abs(cross) / (na * nb));
  // angle between the two lines, 0 to 90 degrees
  const gap = $derived(
    na < ZERO || nb < ZERO ? 0 : (Math.asin(clamp(sin, 0, 1)) * 180) / Math.PI,
  );
  const nearly = $derived(kind === 'independent' && sin < NEAR);

  // the direction of the span line when the pair is dependent (and not both zero)
  const dir = $derived<V | null>(kind === 'a-zero' ? b : kind === 'both-zero' ? null : a);

  // weights c1, c2 with c1*a + c2*b = t (only when a and b are independent)
  const w = $derived(
    kind === 'independent'
      ? { c1: (t.x * b.y - t.y * b.x) / cross, c2: (a.x * t.y - a.y * t.x) / cross }
      : null,
  );
  const huge = $derived(w !== null && Math.max(Math.abs(w.c1), Math.abs(w.c2)) >= 20);

  // dependent case: is t on the span line?
  const line = $derived.by(() => {
    if (kind === 'independent') return null;
    if (dir === null) {
      const d = Math.hypot(t.x, t.y);
      return { on: d < ZERO, dist: d, k: 0 };
    }
    const len = Math.hypot(dir.x, dir.y);
    const dist = Math.abs(dir.x * t.y - dir.y * t.x) / len;
    return { on: dist < 1e-6, dist, k: (t.x * dir.x + t.y * dir.y) / (len * len) };
  });

  const n = (v: number) => (v < 0 ? `(${fmt(v, 3)})` : fmt(v, 3));
  const pair = (p: V) => `(${fmt(p.x, 3)}, ${fmt(p.y, 3)})`;

  const status = $derived.by(() => {
    switch (kind) {
      case 'both-zero':
        return 'Both vectors are the zero vector. Every combination c₁a + c₂b is the zero vector, so the span is just the origin: one point, dimension 0. The pair is dependent, because any weights give 0.';
      case 'a-zero':
        return 'a is the zero vector. The pair is dependent: 1×a + 0×b = 0 is a combination that is not all zeros and still gives 0. The span is only the line through b (dimension 1).';
      case 'b-zero':
        return 'b is the zero vector. The pair is dependent: 0×a + 1×b = 0 is a combination that is not all zeros and still gives 0. The span is only the line through a (dimension 1).';
      case 'parallel': {
        const k = dot / (na * na);
        const how = k > 0 ? 'in the same direction' : 'in opposite directions, but still along one line';
        return `Dependent: b = ${fmt(k, 3)} × a (they point ${how}), so ${fmt(k, 3)}×a − 1×b = 0. b adds nothing that a cannot make. The span is only the line through a (dimension 1).`;
      }
      default: {
        if (nearly)
          return `Independent, but only just: the lines of a and b differ by only ${fmt(gap, 1)}°. They still span the whole plane and form a basis, but the weights needed to reach most points are huge, and a tiny nudge changes them a lot.`;
        const shortV = Math.min(na, nb) < 0.3 ? ' One of them is very short, so reaching far-away points needs large weights.' : '';
        return `Independent: neither vector is a multiple of the other, so a and b span the whole plane (dimension 2). They form a basis: every point has exactly one pair of weights (c₁, c₂).${shortV}`;
      }
    }
  });

  const reach = $derived.by(() => {
    if (w) {
      const note = huge ? ' These weights are huge: when a and b are almost parallel, a tiny move of t changes them a lot.' : '';
      return {
        text: `t = ${pair(t)} is reached with c₁ = ${fmt(w.c1, 3)} and c₂ = ${fmt(w.c2, 3)}: ${n(w.c1)}×${pair(a)} + ${n(w.c2)}×${pair(b)} = ${pair(t)}.${note}`,
        cls: huge ? 'warn' : '',
      };
    }
    const L = line!;
    if (kind === 'both-zero')
      return L.on
        ? { text: 't is the origin, so it is reached (with any weights).', cls: '' }
        : { text: `t = ${pair(t)} cannot be reached: the span is only the origin.`, cls: 'bad' };
    if (L.on) {
      const base = kind === 'a-zero' ? 'b' : 'a';
      return {
        text: `t = ${pair(t)} is on the line, so it can be reached, in infinitely many ways (the weights are not unique). One way: ${fmt(L.k, 3)}×${base} and 0 for the other vector.`,
        cls: '',
      };
    }
    return {
      text: `t = ${pair(t)} is off the line (distance ${fmt(L.dist, 3)}), so no weights reach it. It is outside the span.`,
      cls: 'bad',
    };
  });

  // Zoom out in steps, only as far as needed to keep a, b and t inside, with room for the labels.
  const STEPS = [2.5, 3.5, 5];
  const R = $derived.by(() => {
    const m = Math.max(...[a, b, t].flatMap((v) => [Math.abs(v.x), Math.abs(v.y)]), 1);
    return STEPS.find((L) => m + 0.5 <= L) ?? STEPS[STEPS.length - 1];
  });

  const place = (which: 'a' | 'b' | 't', px: number, py: number) => {
    const s = snapOn ? 0.25 : 0.01;
    const p = { x: clamp(snap(px, s), -LIM, LIM), y: clamp(snap(py, s), -LIM, LIM) };
    if (which === 'a') a = p;
    else if (which === 'b') b = p;
    else t = p;
  };
  function keyMove(who: 'a' | 'b' | 't', e: KeyboardEvent) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    const step = snapOn ? 0.25 : 0.05;
    const cur = who === 'a' ? a : who === 'b' ? b : t;
    const g = (v: number) => (snapOn ? Math.round(v / step) * step : v);
    place(who, +g(cur.x + m[0] * step).toFixed(3), +g(cur.y + m[1] * step).toFixed(3));
  }

  const presets: Record<string, [V, V]> = {
    independent: [{ x: 2, y: 1 }, { x: -1, y: 2 }],
    parallel: [{ x: 2, y: 1 }, { x: 4, y: 2 }],
    opposite: [{ x: 2, y: 1 }, { x: -2, y: -1 }],
    nearly: [{ x: 2, y: 1 }, { x: 2, y: 1.1 }],
    onezero: [{ x: 2, y: 1 }, { x: 0, y: 0 }],
    bothzero: [{ x: 0, y: 0 }, { x: 0, y: 0 }],
  };
  function preset(k: string) {
    a = { ...presets[k][0] };
    b = { ...presets[k][1] };
  }

  type Box = { left: number; right: number; top: number; bottom: number };
  /** Cut a segment to the plot box (Liang-Barsky), so long lines never stick out of the plot. */
  function clipSeg(x1: number, y1: number, x2: number, y2: number, bx: Box): { x1: number; y1: number; x2: number; y2: number } | null {
    let t0 = 0, t1 = 1;
    const dx = x2 - x1, dy = y2 - y1;
    for (const [p, q] of [[-dx, x1 - bx.left], [dx, bx.right - x1], [-dy, y1 - bx.top], [dy, bx.bottom - y1]]) {
      if (p === 0) { if (q < 0) return null; continue; }
      const r = q / p;
      if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return { x1: x1 + t0 * dx, y1: y1 + t0 * dy, x2: x1 + t1 * dx, y2: y1 + t1 * dy };
  }
  const inBox = (p: V, bx: Box) => p.x >= bx.left && p.x <= bx.right && p.y >= bx.top && p.y <= bx.bottom;

  const KL = 12; // lattice lines c1 = k and c2 = k for k from -KL to KL
  const ks = Array.from({ length: 2 * KL + 1 }, (_, i) => i - KL);
  const FAR = 80; // how far (in weights) the lattice lines are drawn: far outside the plot
</script>

<div class="widget sp-widget">
  <p class="widget-title">Everything a and b can make</p>
  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={520} axesAtZero grid={false} pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`The vector a = ${pair(a)} and the vector b = ${pair(b)}. ${
        kind === 'independent' ? 'They are independent, so their span is the whole plane.' : kind === 'both-zero' ? 'Both are zero, so their span is only the origin.' : 'They are dependent, so their span is only a line through the origin.'
      } The target point t is at ${pair(t)}.`}>
      {#snippet children(s)}
        {@const P = (v: V) => ({ x: s.sx(v.x), y: s.sy(v.y) })}
        {@const o = P({ x: 0, y: 0 })}
        {@const A = P(a)}
        {@const B = P(b)}
        {@const T = P(t)}
        {@const arrow = (p: V, q: V, head = 12) => arrowGeometry(p.x, p.y, q.x, q.y, head)}
        {@const dirOf = (p: V, q: V) => (Math.hypot(q.x - p.x, q.y - p.y) < 1 ? -Math.PI / 4 : Math.atan2(q.y - p.y, q.x - p.x))}

        {#if kind === 'independent'}
          <!-- the whole plane is reachable: tint it and draw the grid of whole-number weights -->
          <rect x={s.box.left} y={s.box.top} width={Math.max(0, s.box.right - s.box.left)} height={Math.max(0, s.box.bottom - s.box.top)} class="plane" data-testid="sp-plane" />
          <g class="lattice" data-testid="sp-lattice">
            {#each ks as k (k)}
              {@const p1 = P({ x: k * a.x - FAR * b.x, y: k * a.y - FAR * b.y })}
              {@const p2 = P({ x: k * a.x + FAR * b.x, y: k * a.y + FAR * b.y })}
              {@const q1 = P({ x: k * b.x - FAR * a.x, y: k * b.y - FAR * a.y })}
              {@const q2 = P({ x: k * b.x + FAR * a.x, y: k * b.y + FAR * a.y })}
              {@const la = clipSeg(p1.x, p1.y, p2.x, p2.y, s.box)}
              {@const lb = clipSeg(q1.x, q1.y, q2.x, q2.y, s.box)}
              {#if la}<line {...la} class="la" class:zero={k === 0} />{/if}
              {#if lb}<line {...lb} class="lb" class:zero={k === 0} />{/if}
            {/each}
          </g>
          {#if w}
            {@const mid = P({ x: w.c1 * a.x, y: w.c1 * a.y })}
            {@const g1 = arrow(o, mid, 10)}
            {@const g2 = arrow(mid, T, 10)}
            {@const c1s = clipSeg(g1.shaft.x1, g1.shaft.y1, g1.shaft.x2, g1.shaft.y2, s.box)}
            {@const c2s = clipSeg(g2.shaft.x1, g2.shaft.y1, g2.shaft.x2, g2.shaft.y2, s.box)}
            {#if c1s}<line {...c1s} class="path" stroke="var(--c-value)" />{/if}
            {#if inBox(mid, s.box)}<polygon points={g1.head} class="path-head" fill="var(--c-value)" />{/if}
            {#if c2s}<line {...c2s} class="path" stroke="var(--c-second)" />{/if}
            <polygon points={g2.head} class="path-head" fill="var(--c-second)" />
          {/if}
        {:else if dir}
          <!-- only a line is reachable -->
          {@const d1 = P({ x: -FAR * dir.x, y: -FAR * dir.y })}
          {@const d2 = P({ x: FAR * dir.x, y: FAR * dir.y })}
          {@const sl = clipSeg(d1.x, d1.y, d2.x, d2.y, s.box)}
          {#if sl}<line {...sl} class="spanline" data-testid="sp-line" />{/if}
        {/if}

        <!-- a and b -->
        {@const ga = arrow(o, A, 13)}
        {@const gb = arrow(o, B, 13)}
        <line {...ga.shaft} class="vec" stroke="var(--c-value)" />
        <polygon points={ga.head} fill="var(--c-value)" />
        <line {...gb.shaft} class="vec" stroke="var(--c-second)" />
        <polygon points={gb.head} fill="var(--c-second)" />
        <circle cx={o.x} cy={o.y} r="3.5" fill="var(--text)" />

        {#each [['a', A, a], ['b', B, b], ['t', T, t]] as [name, pt, val] (name)}
          {@const who = name as 'a' | 'b' | 't'}
          {@const p = pt as V}
          {@const v = val as V}
          <g class="handle" tabindex="0" role="button" data-testid={`sp-handle-${who}`}
            aria-label={who === 't'
              ? `The target point t at (${fmt(v.x)}, ${fmt(v.y)}). Drag, or use the arrow keys.`
              : `The vector ${who} at (${fmt(v.x)}, ${fmt(v.y)}). Drag its tip, or use the arrow keys.`}
            onkeydown={(e) => keyMove(who, e)}
            {@attach draggable(() => s, (px, py) => place(who, px, py))}>
            <circle cx={p.x} cy={p.y} r="22" fill="transparent" />
            <circle class="handle-ring" cx={p.x} cy={p.y} r="8" fill="var(--bg-elev)"
              stroke={who === 'a' ? 'var(--c-value)' : who === 'b' ? 'var(--c-second)' : 'var(--text)'}
              stroke-width="2.5" stroke-dasharray={who === 't' ? '3 2.5' : undefined} />
          </g>
        {/each}

        {@const marks = [o, A, B, T].map((p) => ({ l: p.x - 11, r: p.x + 11, t: p.y - 11, b: p.y + 11 }))}
        <!-- every text label is drawn last, on top of all shapes -->
        {#each placeLabels([
          { text: 'a', x: A.x, y: A.y, ang: dirOf(o, A), size: 21 },
          { text: 'b', x: B.x, y: B.y, ang: dirOf(o, B), size: 21 },
          { text: 't', x: T.x, y: T.y, ang: dirOf(o, T), size: 21 },
        ], s, [...tickRects(s, [-R, R], [-R, R]), ...marks]) as l, i (i)}
          <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
          <text class="lbl" x={l.x} y={l.y} text-anchor="middle"
            fill={i === 0 ? 'var(--c-value)' : i === 1 ? 'var(--c-second)' : 'var(--text)'}
            data-testid={`sp-label-${l.text}`}>{l.text}</text>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="sliders">
    <Slider label="a, first entry" bind:value={a.x} min={-LIM} max={LIM} step={0.05} digits={2} />
    <Slider label="a, second entry" bind:value={a.y} min={-LIM} max={LIM} step={0.05} digits={2} />
    <Slider label="b, first entry" bind:value={b.x} min={-LIM} max={LIM} step={0.05} digits={2} />
    <Slider label="b, second entry" bind:value={b.y} min={-LIM} max={LIM} step={0.05} digits={2} />
    <Slider label="t, first entry" bind:value={t.x} min={-LIM} max={LIM} step={0.05} digits={2} />
    <Slider label="t, second entry" bind:value={t.y} min={-LIM} max={LIM} step={0.05} digits={2} />
  </div>

  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="sp-independent" onclick={() => preset('independent')}>Independent</button>
    <button class="btn btn-small" type="button" data-testid="sp-parallel" onclick={() => preset('parallel')}>Parallel</button>
    <button class="btn btn-small" type="button" data-testid="sp-opposite" onclick={() => preset('opposite')}>Opposite</button>
    <button class="btn btn-small" type="button" data-testid="sp-nearly" onclick={() => preset('nearly')}>Nearly parallel</button>
    <button class="btn btn-small" type="button" data-testid="sp-onezero" onclick={() => preset('onezero')}>One zero</button>
    <button class="btn btn-small" type="button" data-testid="sp-bothzero" onclick={() => preset('bothzero')}>Both zero</button>
  </div>

  <div class="readouts two">
    <div class="full"><span class="c-value"><b><i>a</i></b></span> = {pair(a)}, <span class="c-second"><b><i>b</i></b></span> = {pair(b)}</div>
    <div class="full" data-testid="sp-test">test: a₁×b₂ − a₂×b₁ = {n(a.x)}×{n(b.y)} − {n(a.y)}×{n(b.x)} = {fmt(cross, 4)} (zero exactly when the pair is dependent)</div>
  </div>
  <p class="status" data-testid="sp-status" class:warn={nearly} aria-live="polite">{status}</p>
  <p class="status reach {reach.cls}" data-testid="sp-reach" aria-live="polite">{reach.text}</p>

  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={snapOn} /> Snap to grid</label>
  </div>
  <p class="widget-hint">The <span class="c-value">blue</span> and <span class="c-second">pink</span> arrows are <b>a</b> and <b>b</b>; the dashed circle is the target <b>t</b>. Tinted plane with a slanted grid: every point is reachable, and the grid shows whole-number weights (c₁ along <b>a</b>, c₂ along <b>b</b>). Thick grey line: the span has collapsed to a line. Drag the tips, use the arrow keys, or use the sliders.</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .plane { fill: var(--c-value); fill-opacity: 0.07; }
  .lattice line { stroke-width: 1; opacity: 0.4; }
  .lattice .la { stroke: var(--c-value); }
  .lattice .lb { stroke: var(--c-second); }
  .lattice line.zero { stroke-width: 2; opacity: 0.75; }
  .spanline { stroke: var(--text); stroke-width: 9; stroke-linecap: round; opacity: 0.2; }
  .vec { stroke-width: 3.5; stroke-linecap: round; }
  .path { stroke-width: 4; stroke-linecap: round; opacity: 0.5; }
  .path-head { opacity: 0.5; }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.8; pointer-events: none; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; font-size: 16px; }
  .sliders { display: grid; grid-template-columns: 1fr 1fr; gap: 0.2rem 1rem; margin-top: 0.6rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  .reach { font-weight: 500; }
</style>
