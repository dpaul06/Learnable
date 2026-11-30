<script lang="ts">
  // P1.C4: a surface z = f(x, y) cut by a vertical plane. Holding one input fixed leaves an ordinary curve of one
  // variable, and the partial derivative is the slope of that curve. A plain SVG projection (no 3-D library).
  import Slider from '../kit/Slider.svelte';
  import { fmt, niceTicks, clamp } from '../kit/math';
  import { SURFACES } from './surfaces';

  let { initial = 'bowl' }: { initial?: string } = $props();

  const first = SURFACES.find((s) => s.key === initial) ?? SURFACES[0];
  let key = $state(first.key);
  let x0 = $state(first.x0);
  let y0 = $state(first.y0);
  let along = $state<'x' | 'y'>('x');
  let yaw = $state(35);

  const S = $derived(SURFACES.find((s) => s.key === key)!);
  const fx0 = $derived(S.f(x0, y0));
  const px = $derived(S.fx(x0, y0)); // partial derivative with respect to the first input
  const py = $derived(S.fy(x0, y0));
  const slope = $derived(along === 'x' ? px : py);
  const vary = $derived(along === 'x' ? S.vx : S.vy);   // the input that moves along the slice
  const held = $derived(along === 'x' ? S.vy : S.vx);   // the input held fixed
  const heldVal = $derived(along === 'x' ? y0 : x0);
  const t0 = $derived(along === 'x' ? x0 : y0);
  const tr = $derived(along === 'x' ? S.xr : S.yr);
  const zr = $derived(S.zr);

  // the slice: g(t) = f(t, y0) along x, or f(x0, t) along y
  const g = (t: number) => (along === 'x' ? S.f(t, y0) : S.f(x0, t));

  // ---- the tangent segment of the slice (a short stretch each side of the point, kept inside the picture) ----
  const tangent = $derived.by(() => {
    const half = 0.45 * (tr[1] - tr[0]);
    let lo = Math.max(tr[0], t0 - half);
    let hi = Math.min(tr[1], t0 + half);
    const z = (t: number) => fx0 + slope * (t - t0);
    if (Math.abs(slope) > 1e-12) {
      const a = t0 + (zr[0] - fx0) / slope;
      const b = t0 + (zr[1] - fx0) / slope;
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
    }
    return { t1: lo, t2: hi, z1: z(lo), z2: z(hi) };
  });

  // ---- 3-D projection ----
  const TILT = (28 * Math.PI) / 180;
  const W = 360, H = 330, CX = 180, CY = 178, SC = 104;
  const ZH = 0.8; // half height of the box, in units where the half width is 1
  const nx = (x: number) => (2 * (x - S.xr[0])) / (S.xr[1] - S.xr[0]) - 1;
  const ny = (y: number) => (2 * (y - S.yr[0])) / (S.yr[1] - S.yr[0]) - 1;
  const nz = (z: number) => ((2 * (z - zr[0])) / (zr[1] - zr[0]) - 1) * ZH;
  // a normalised point (u, v, w) to the screen; `d` is how close it is to the viewer (bigger = nearer)
  function proj(u: number, v: number, w: number) {
    const th = (yaw * Math.PI) / 180;
    const X = u * Math.cos(th) - v * Math.sin(th);
    const Y = u * Math.sin(th) + v * Math.cos(th);
    return { sx: CX + SC * X, sy: CY - SC * (w * Math.cos(TILT) + Y * Math.sin(TILT)), d: -Y * Math.cos(TILT) + w * Math.sin(TILT) };
  }
  const P3 = (x: number, y: number, z: number) => proj(nx(x), ny(y), nz(z));
  const pts = (arr: { sx: number; sy: number }[]) => arr.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ');

  const N = 16;
  const quads = $derived.by(() => {
    const out: { points: string; d: number; shade: number }[] = [];
    const xs = (i: number) => S.xr[0] + ((S.xr[1] - S.xr[0]) * i) / N;
    const ys = (j: number) => S.yr[0] + ((S.yr[1] - S.yr[0]) * j) / N;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => P3(xs(a), ys(b), S.f(xs(a), ys(b))));
        const zc = S.f((xs(i) + xs(i + 1)) / 2, (ys(j) + ys(j + 1)) / 2);
        out.push({ points: pts(c), d: (c[0].d + c[1].d + c[2].d + c[3].d) / 4, shade: clamp((zc - zr[0]) / (zr[1] - zr[0]), 0, 1) });
      }
    }
    return out.sort((a, b) => a.d - b.d); // far to near
  });

  const sliceCurve = $derived.by(() => {
    const n = 64;
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = tr[0] + ((tr[1] - tr[0]) * i) / n;
      out.push(along === 'x' ? P3(t, y0, S.f(t, y0)) : P3(x0, t, S.f(x0, t)));
    }
    return pts(out);
  });
  const slicePlane = $derived.by(() => {
    const a = along === 'x'
      ? [P3(S.xr[0], y0, zr[0]), P3(S.xr[1], y0, zr[0]), P3(S.xr[1], y0, zr[1]), P3(S.xr[0], y0, zr[1])]
      : [P3(x0, S.yr[0], zr[0]), P3(x0, S.yr[1], zr[0]), P3(x0, S.yr[1], zr[1]), P3(x0, S.yr[0], zr[1])];
    return pts(a);
  });
  const tangent3 = $derived.by(() => {
    const a = along === 'x' ? P3(tangent.t1, y0, tangent.z1) : P3(x0, tangent.t1, tangent.z1);
    const b = along === 'x' ? P3(tangent.t2, y0, tangent.z2) : P3(x0, tangent.t2, tangent.z2);
    return { a, b };
  });
  const dot3 = $derived(P3(x0, y0, fx0));
  // the floor of the box, with the two input axes along its edges
  const floor = $derived(pts([P3(S.xr[0], S.yr[0], zr[0]), P3(S.xr[1], S.yr[0], zr[0]), P3(S.xr[1], S.yr[1], zr[0]), P3(S.xr[0], S.yr[1], zr[0])]));
  const axX = $derived({ a: P3(S.xr[0], S.yr[0], zr[0]), b: P3(S.xr[1], S.yr[0], zr[0]) });
  const axY = $derived({ a: P3(S.xr[0], S.yr[0], zr[0]), b: P3(S.xr[0], S.yr[1], zr[0]) });
  const axZ = $derived({ a: P3(S.xr[0], S.yr[0], zr[0]), b: P3(S.xr[0], S.yr[0], zr[1]) });
  const away = (p: { sx: number; sy: number }, q: { sx: number; sy: number }, k: number) => {
    const dx = q.sx - p.sx, dy = q.sy - p.sy, len = Math.hypot(dx, dy) || 1;
    return { x: clamp(q.sx + (dx / len) * k, 10, W - 10), y: clamp(q.sy + (dy / len) * k + 4, 14, H - 6) };
  };
  const lx = $derived(away(axX.a, axX.b, 12));
  const ly = $derived(away(axY.a, axY.b, 12));
  const lz = $derived(away(axZ.a, axZ.b, 11));

  // ---- the 2-D graph of the slice ----
  const GW = 330, GH = 250, M = { l: 40, r: 12, t: 12, b: 30 };
  const gx = (t: number) => M.l + ((t - tr[0]) / (tr[1] - tr[0])) * (GW - M.l - M.r);
  const gy = (z: number) => GH - M.b - ((z - zr[0]) / (zr[1] - zr[0])) * (GH - M.t - M.b);
  const graphCurve = $derived.by(() => {
    const n = 100;
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = tr[0] + ((tr[1] - tr[0]) * i) / n;
      out.push({ sx: gx(t), sy: gy(g(t)) });
    }
    return pts(out);
  });
  const xTicks = $derived(niceTicks(tr[0], tr[1], 4));
  const yTicks = $derived(niceTicks(zr[0], zr[1], 4));

  // ---- numbers ----
  const h = 0.0001;
  const fUp = $derived(along === 'x' ? S.f(x0 + h, y0) : S.f(x0, y0 + h));
  const fDown = $derived(along === 'x' ? S.f(x0 - h, y0) : S.f(x0, y0 - h));
  const nudged = $derived((fUp - fDown) / (2 * h)); // central difference
  const num = (v: number) => fmt(Math.abs(v) < 1e-9 ? 0 : v, 4);
  const status = $derived.by(() => {
    const where = `${S.vx} = ${fmt(x0)}, ${S.vy} = ${fmt(y0)}`;
    if (Math.abs(slope) < 1e-9)
      return `Slice along ${vary} (${held} held at ${fmt(heldVal)}): the slope at ${where} is 0, so the slice is flat here. A flat spot can be a bottom, a top or neither, and one slice cannot tell which.`;
    if (slope > 0)
      return `Slice along ${vary} (${held} held at ${fmt(heldVal)}): the slope at ${where} is ${num(slope)}, above 0, so ${S.vz} rises as ${vary} increases (${held} fixed).`;
    return `Slice along ${vary} (${held} held at ${fmt(heldVal)}): the slope at ${where} is ${num(slope)}, below 0, so ${S.vz} falls as ${vary} increases (${held} fixed).`;
  });

  function choose(k: string) {
    const s = SURFACES.find((q) => q.key === k)!;
    key = k;
    x0 = s.x0;
    y0 = s.y0;
  }
  const slider = (set: (v: number) => void) => (v: number) => set(+v.toFixed(2));
</script>

<div class="widget ss-widget" data-preset={key} data-along={along}>
  <p class="widget-title">Slice a surface: the partial derivative is the slope of the slice</p>

  <div class="widget-row" role="group" aria-label="Surface">
    {#each SURFACES as s (s.key)}
      <button type="button" class="btn btn-small" aria-pressed={key === s.key} data-testid={`ss-p-${s.key}`} onclick={() => choose(s.key)}>{s.name}</button>
    {/each}
  </div>
  <p class="fn" data-testid="ss-fn">{S.label}</p>

  <div class="widget-row" role="group" aria-label="Which input moves">
    <button type="button" class="btn btn-small" aria-pressed={along === 'x'} data-testid="ss-along-x" onclick={() => (along = 'x')}>Slice along {S.vx} ({S.vy} held fixed)</button>
    <button type="button" class="btn btn-small" aria-pressed={along === 'y'} data-testid="ss-along-y" onclick={() => (along = 'y')}>Slice along {S.vy} ({S.vx} held fixed)</button>
  </div>

  <div class="panels">
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" data-testid="ss-3d"
      aria-label={`The surface ${S.label} seen from above at an angle, cut by a vertical plane that holds ${held} at ${fmt(heldVal)}. The point is at ${S.vx} = ${fmt(x0)}, ${S.vy} = ${fmt(y0)}, height ${num(fx0)}.`}>
      <polygon class="floor" points={floor} />
      <g class="mesh">
        {#each quads as q, i (i)}
          <polygon points={q.points} style={`fill: color-mix(in srgb, var(--c-value) ${Math.round(8 + 40 * q.shade)}%, var(--bg-elev))`} />
        {/each}
      </g>
      <polygon class="plane" points={slicePlane} data-testid="ss-plane" />
      <polyline class="halo" points={sliceCurve} />
      <polyline class="slice" points={sliceCurve} data-testid="ss-slice-curve" />
      <line class="halo" x1={tangent3.a.sx} y1={tangent3.a.sy} x2={tangent3.b.sx} y2={tangent3.b.sy} />
      <line class="tan" x1={tangent3.a.sx} y1={tangent3.a.sy} x2={tangent3.b.sx} y2={tangent3.b.sy} data-testid="ss-tangent3d" />
      <circle class="dot" cx={dot3.sx} cy={dot3.sy} r="6.5" />
      <g class="axes">
        <line x1={axX.a.sx} y1={axX.a.sy} x2={axX.b.sx} y2={axX.b.sy} />
        <line x1={axY.a.sx} y1={axY.a.sy} x2={axY.b.sx} y2={axY.b.sy} />
        <line x1={axZ.a.sx} y1={axZ.a.sy} x2={axZ.b.sx} y2={axZ.b.sy} />
        <text x={lx.x} y={lx.y} text-anchor="middle">{S.vx}</text>
        <text x={ly.x} y={ly.y} text-anchor="middle">{S.vy}</text>
        <text x={lz.x} y={lz.y} text-anchor="middle">{S.vz}</text>
      </g>
    </svg>

    <svg viewBox={`0 0 ${GW} ${GH}`} width="100%" role="img" data-testid="ss-graph"
      aria-label={`The slice as an ordinary graph: ${S.vz} against ${vary}, with ${held} held at ${fmt(heldVal)}. At ${vary} = ${fmt(t0)} the height is ${num(fx0)} and the tangent slope is ${num(slope)}.`}>
      {#each xTicks as t (t)}
        <line class="grid" x1={gx(t)} x2={gx(t)} y1={M.t} y2={GH - M.b} />
        <text class="tick" x={gx(t)} y={GH - M.b + 15} text-anchor="middle">{fmt(t)}</text>
      {/each}
      {#each yTicks as z (z)}
        <line class="grid" y1={gy(z)} y2={gy(z)} x1={M.l} x2={GW - M.r} />
        <text class="tick" x={M.l - 5} y={gy(z) + 4} text-anchor="end">{fmt(z)}</text>
      {/each}
      <rect class="frame" x={M.l} y={M.t} width={GW - M.l - M.r} height={GH - M.t - M.b} />
      <polyline class="halo" points={graphCurve} />
      <polyline class="slice" points={graphCurve} data-testid="ss-graph-curve" />
      <line class="halo" x1={gx(tangent.t1)} y1={gy(tangent.z1)} x2={gx(tangent.t2)} y2={gy(tangent.z2)} />
      <line class="tan" x1={gx(tangent.t1)} y1={gy(tangent.z1)} x2={gx(tangent.t2)} y2={gy(tangent.z2)} data-testid="ss-graph-tangent" />
      <circle class="dot" cx={gx(t0)} cy={gy(fx0)} r="6.5" />
      <text class="axlabel" x={(M.l + GW - M.r) / 2} y={GH - 3} text-anchor="middle">{vary}  ({held} fixed at {fmt(heldVal)})</text>
      <text class="axlabel" x="6" y={M.t + 8}>{S.vz}</text>
    </svg>
  </div>

  <div class="widget-controls two">
    <Slider label={`${S.vx}₀ (first input)`} bind:value={x0} min={S.xr[0]} max={S.xr[1]} step={0.1} digits={1} oninput={slider((v) => (x0 = v))} />
    <Slider label={`${S.vy}₀ (second input)`} bind:value={y0} min={S.yr[0]} max={S.yr[1]} step={0.1} digits={1} oninput={slider((v) => (y0 = v))} />
    <Slider label="Turn the view" bind:value={yaw} min={0} max={360} step={5} digits={0} format={(v) => `${v}°`} />
  </div>

  <div class="readouts" data-testid="ss-readouts">
    <div data-testid="ss-point">the point: {S.vx} = {fmt(x0)}, {S.vy} = {fmt(y0)}, {S.vz} = {num(fx0)}</div>
    <div class="c-grad" class:on={along === 'x'} data-testid="ss-partial-x">∂{S.vz}/∂{S.vx} = {S.fxText} = <b>{num(px)}</b>{along === 'x' ? '  (the slope shown)' : ''}</div>
    <div class="c-grad" class:on={along === 'y'} data-testid="ss-partial-y">∂{S.vz}/∂{S.vy} = {S.fyText} = <b>{num(py)}</b>{along === 'y' ? '  (the slope shown)' : ''}</div>
    <div data-testid="ss-check">check (nudge both ways): with {held} held, the height is {num(fDown)} at {vary} − {h} and {num(fUp)} at {vary} + {h}, so (up − down) ÷ {2 * h} = <b>{num(nudged)}</b></div>
  </div>
  <p class="status" data-testid="ss-status" aria-live="polite">{status}</p>
  <p class="widget-hint">The 3-D picture shows the surface (blue shading gets stronger with height), the vertical plane that holds the other input fixed (thin dashed outline), the dark curve where that plane cuts the surface, and the point (blue dot). The 2-D graph shows the same slice as an ordinary curve. The orange line is its tangent, so its slope is the partial derivative. Neither picture is to scale: the 2-D graph is stretched to fit, and in the 3-D picture each axis is rescaled, so the drawn tangent's angle in 3-D is not the slope. Read the slope from the 2-D graph and the number.</p>
</div>

<style>
  .fn { margin: 0.4rem 0.25rem 0.2rem; font-family: var(--font-mono); font-size: 0.9rem; color: var(--text-muted); }
  .panels { display: grid; gap: 0.5rem; margin-top: 0.4rem; align-items: center; }
  @media (min-width: 56rem) { .panels { grid-template-columns: 1fr 1fr; } }
  svg { display: block; width: 100%; max-width: 460px; margin: 0 auto; font-family: var(--font-sans); touch-action: pan-y; }
  .floor { fill: none; stroke: var(--c-axis); stroke-width: 1; opacity: 0.7; }
  .mesh polygon { stroke: var(--bg-elev); stroke-width: 0.6; stroke-opacity: 0.8; }
  .plane { fill: var(--c-neutral); fill-opacity: 0.12; stroke: var(--c-neutral); stroke-width: 1.25; stroke-dasharray: 5 4; }
  .halo { fill: none; stroke: var(--bg-elev); stroke-width: 7; stroke-linecap: round; stroke-linejoin: round; }
  .slice { fill: none; stroke: var(--text); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
  .tan { stroke: var(--c-grad); stroke-width: 4.5; stroke-linecap: round; }
  .dot { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; }
  .axes line { stroke: var(--text-muted); stroke-width: 1.5; }
  .axes text { fill: var(--text-muted); font-size: 15px; font-weight: 700; font-style: italic; }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .frame { fill: none; stroke: var(--c-axis); stroke-width: 1.25; }
  .tick { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axlabel { fill: var(--text-muted); font-size: 12.5px; font-style: italic; }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
  .readouts .on { font-weight: 700; }
  .readouts div { overflow-wrap: anywhere; }
</style>
