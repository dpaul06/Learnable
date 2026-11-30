<script lang="ts">
  // P1.B7: three vectors in 3-D. Their span is a line, a plane or all of 3-D space, and the box they
  // make (a parallelepiped) goes flat exactly when they are dependent. A plain SVG projection, like P1.B1.
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';

  type V3 = [number, number, number];
  let setup = $state<'independent' | 'parallel'>('independent');
  let cx = $state(1);
  let cy = $state(1);
  let cz = $state(1);
  let yaw = $state(35);

  // a and b: either two independent vectors (they span the plane z = x + y) or two parallel ones
  const O: V3 = [0, 0, 0];
  const a: V3 = [1, 0, 1];
  const bInd: V3 = [0, 1, 1];
  const bPar: V3 = [-2, 0, -2];
  const b = $derived<V3>(setup === 'independent' ? bInd : bPar);
  const c = $derived<V3>([cx, cy, cz]);

  const dot3 = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const cross3 = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const norm3 = (p: V3) => Math.hypot(p[0], p[1], p[2]);
  const scale3 = (p: V3, k: number): V3 => [p[0] * k, p[1] * k, p[2] * k];

  const TOL = 1e-9;
  // the rank of the three vectors, and a description of their span
  const info = $derived.by(() => {
    const zeroC = norm3(c) < TOL;
    const mk = (rank: number, normal: V3, u: V3, v: V3, p = NaN, q = NaN) => ({ rank, zeroC, normal, u, v, p, q });
    if (setup === 'parallel') {
      const along = zeroC || norm3(cross3(a, c)) <= TOL * norm3(a) * norm3(c);
      return along ? mk(1, O, a, a) : mk(2, cross3(a, c), a, c);
    }
    const n = cross3(a, b);
    const inPlane = Math.abs(dot3(c, n)) <= TOL * norm3(n) * Math.max(norm3(c), 1);
    // if c is in the plane, c = p*a + q*b; for a = (1,0,1) and b = (0,1,1) the first two entries of c are p and q
    return mk(inPlane ? 2 : 3, n, a, bInd, inPlane ? c[0] : NaN, inPlane ? c[1] : NaN);
  });
  const volume = $derived(Math.abs(dot3(a, cross3(b, c))));
  const flatness = $derived(volume / (norm3(a) * norm3(b) * Math.max(norm3(c), 1e-12)));
  const nearlyFlat = $derived(info.rank === 3 && flatness < 0.1);

  const status = $derived.by(() => {
    if (info.rank === 1) {
      return info.zeroC
        ? 'c is the zero vector, and b is a multiple of a, so all three lie on one line through the origin. The span is that line (dimension 1), and the rank is 1.'
        : 'All three vectors lie on one line through the origin (b and c are multiples of a). The span is that line (dimension 1), and the rank is 1. The box they make is completely flat.';
    }
    if (info.rank === 2) {
      if (setup === 'parallel')
        return 'Dependent: a and b are parallel, so they make only a line, and c adds one more direction. The span is a flat plane through the origin (dimension 2), and the rank is 2.';
      if (info.zeroC)
        return 'Dependent: c is the zero vector, which never adds anything. The span of a and b is a flat plane through the origin (dimension 2), and the rank is 2.';
      return `Dependent: c lies in the plane of a and b: c = ${fmt(info.p, 2)}×a + ${fmt(info.q, 2)}×b. The span is that flat plane through the origin (dimension 2), the rank is 2, and the box is flat (volume 0).`;
    }
    return nearlyFlat
      ? 'Independent, but almost dependent: c is very close to the plane of a and b, so the box is nearly flat. The three vectors still span all of 3-D space (dimension 3, rank 3), but the weights needed are large.'
      : 'Independent: c sticks out of the plane of a and b, so the three vectors span all of 3-D space (dimension 3, rank 3). The box has a volume above 0.';
  });

  // ---- the projection (the same idea as the P1.B1 widget) ----
  const TILT = (25 * Math.PI) / 180;
  const W = 360, H = 340, CX = 180, CY = 172;
  const add = (p: V3, q: V3): V3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
  // Zoom to fit in steps: the picture is scaled so that every point of the box (and the axes) stays inside
  // at every viewing angle. A rotation never moves a point farther than its length from the origin.
  const reach = $derived.by(() => {
    const ab = add(a, b), ac = add(a, c), bc = add(b, c);
    const pts: V3[] = [a, b, c, ab, ac, bc, add(ab, c)];
    return Math.max(...pts.map(norm3));
  });
  const AX = $derived([3, 4.5, 6, 8].find((L) => reach * 1.05 <= L) ?? 8); // axis half-length
  const S = $derived((Math.min(W, H) / 2 - 26) / (AX + 0.6));
  const proj = (p: V3) => {
    const th = (yaw * Math.PI) / 180;
    const xr = p[0] * Math.cos(th) - p[1] * Math.sin(th);
    const yr = p[0] * Math.sin(th) + p[1] * Math.cos(th);
    return { u: CX + S * xr, v: CY - S * (p[2] * Math.cos(TILT) + yr * Math.sin(TILT)) };
  };
  const pt = (p: V3) => { const q = proj(p); return `${q.u.toFixed(1)},${q.v.toFixed(1)}`; };

  const axes = $derived(
    (['x', 'y', 'z'] as const).map((name, i) => {
      const e = [0, 0, 0] as V3; e[i] = AX;
      const m = [0, 0, 0] as V3; m[i] = -AX;
      const l = [0, 0, 0] as V3; l[i] = AX + 0.6;
      return { name, from: proj(m), to: proj(e), end: proj(l) };
    }),
  );

  // the span, drawn as a flat patch (plane) or a long line
  const patch = $derived.by(() => {
    if (info.rank === 2) {
      const u = info.u;
      const e1 = scale3(u, 1 / norm3(u));
      const w0 = cross3(info.normal, e1);
      const e2 = scale3(w0, 1 / norm3(w0));
      const L = (AX * 0.95) / Math.SQRT2; // corners stay inside the axes' reach
      const corner = (s: number, t: number): V3 => [s * L * e1[0] + t * L * e2[0], s * L * e1[1] + t * L * e2[1], s * L * e1[2] + t * L * e2[2]];
      return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)].map(pt).join(' ');
    }
    return '';
  });
  const spanLine = $derived.by(() => {
    if (info.rank !== 1) return null;
    const d = scale3(a, AX / norm3(a));
    return { p1: proj(scale3(d, -1)), p2: proj(d) };
  });

  // the box (parallelepiped) with corners 0, a, b, c, a+b, a+c, b+c, a+b+c
  const edges = $derived.by(() => {
    const ab = add(a, b), ac = add(a, c), bc = add(b, c), abc = add(ab, c);
    const E: [V3, V3][] = [[O, a], [O, b], [O, c], [a, ab], [a, ac], [b, ab], [b, bc], [c, ac], [c, bc], [ab, abc], [ac, abc], [bc, abc]];
    return E.map(([p, q]) => ({ p: proj(p), q: proj(q) }));
  });

  const tips = $derived([
    { name: 'a', p: proj(a), cls: 'a' },
    { name: 'b', p: proj(b), cls: 'b' },
    { name: 'c', p: proj(c), cls: 'c' },
  ]);
  // keep each label inside the picture, a little beyond its tip
  const OFF: Record<string, [number, number]> = { a: [12, -10], b: [12, 17], c: [-12, -10] };
  const lab = (name: string, p: { u: number; v: number }) => ({
    x: Math.min(W - 12, Math.max(12, p.u + OFF[name][0])),
    y: Math.min(H - 8, Math.max(16, p.v + OFF[name][1])),
  });
</script>

<div class="widget s3-widget">
  <p class="widget-title">Three vectors in 3-D: a line, a plane, or all of space</p>
  <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
    aria-label={`Three vectors from the origin in 3-D: a = (1, 0, 1), b = (${b.join(', ')}) and c = (${fmt(cx)}, ${fmt(cy)}, ${fmt(cz)}). Their span has dimension ${info.rank}.`}>
    {#each axes as ax (ax.name)}
      <line class="axis" x1={ax.from.u} y1={ax.from.v} x2={ax.to.u} y2={ax.to.v} />
      <text class="axis-label" x={ax.end.u} y={ax.end.v + 4} text-anchor="middle">{ax.name}</text>
    {/each}
    {#if info.rank === 2}<polygon class="patch" points={patch} data-testid="s3-plane" />{/if}
    {#if spanLine}<line class="spanline" x1={spanLine.p1.u} y1={spanLine.p1.v} x2={spanLine.p2.u} y2={spanLine.p2.v} data-testid="s3-line" />{/if}
    <g class="box" data-testid="s3-box">
      {#each edges as e, i (i)}<line x1={e.p.u} y1={e.p.v} x2={e.q.u} y2={e.q.v} />{/each}
    </g>
    {#each tips as tp (tp.name)}
      {@const o = proj(O)}
      <line class={`vec ${tp.cls}`} x1={o.u} y1={o.v} x2={tp.p.u} y2={tp.p.v} />
      <circle class={`tip ${tp.cls}`} cx={tp.p.u} cy={tp.p.v} r="5.5" />
    {/each}
    <circle cx={proj(O).u} cy={proj(O).v} r="3.5" fill="var(--text)" />
    {#each tips as tp (tp.name)}
      {@const l = lab(tp.name, tp.p)}
      <text class={`lbl ${tp.cls}`} x={l.x} y={l.y} text-anchor="middle" data-testid={`s3-label-${tp.name}`}>{tp.name}</text>
    {/each}
  </svg>

  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="s3-setup-ind" aria-pressed={setup === 'independent'} onclick={() => (setup = 'independent')}>a and b independent</button>
    <button class="btn btn-small" type="button" data-testid="s3-setup-par" aria-pressed={setup === 'parallel'} onclick={() => (setup = 'parallel')}>a and b parallel</button>
  </div>
  <div class="sliders">
    <Slider label="c, first entry" bind:value={cx} min={-3} max={3} step={0.25} />
    <Slider label="c, second entry" bind:value={cy} min={-3} max={3} step={0.25} />
    <Slider label="c, third entry" bind:value={cz} min={-3} max={3} step={0.25} />
    <Slider label="Turn the view" bind:value={yaw} min={0} max={360} step={5} digits={0} format={(v) => `${v}°`} />
  </div>

  <div class="readouts two">
    <div class="full"><span class="c-value"><b><i>a</i></b></span> = (1, 0, 1), <span class="c-second"><b><i>b</i></b></span> = ({b.map((v) => fmt(v)).join(', ')}), <b><i>c</i></b> = ({fmt(cx)}, {fmt(cy)}, {fmt(cz)})</div>
    <div class="full" data-testid="s3-rank">rank (the number of independent vectors among them) = {info.rank}</div>
    <div class="full" data-testid="s3-volume">volume of the box = |a · (b × c)| = {fmt(volume, 3)} (zero exactly when the three are dependent)</div>
  </div>
  <p class="status" class:warn={nearlyFlat} data-testid="s3-status" aria-live="polite">{status}</p>
  <p class="widget-hint">Thin lines: the box with edges <b>a</b>, <b>b</b> and <b>c</b>. When the vectors are dependent the box is flat. The tinted patch is part of the plane they span, and the thick line is the line they span. The picture is a projection onto a flat screen, so turn the view to read depth.</p>
</div>

<style>
  svg { display: block; max-width: 460px; margin: 0 auto; font-family: var(--font-sans); }
  .axis { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis-label { fill: var(--text-muted); font-size: 14px; font-style: italic; font-weight: 700; }
  .patch { fill: var(--text); fill-opacity: 0.1; stroke: var(--text); stroke-opacity: 0.3; stroke-width: 1; }
  .spanline { stroke: var(--text); stroke-width: 9; stroke-linecap: round; opacity: 0.2; }
  .box line { stroke: var(--text-muted); stroke-width: 1.25; opacity: 0.8; }
  .vec { stroke-width: 3.5; stroke-linecap: round; }
  .vec.a, .tip.a { stroke: var(--c-value); }
  .vec.b, .tip.b { stroke: var(--c-second); }
  .vec.c, .tip.c { stroke: var(--text); }
  .tip { stroke-width: 0; }
  .tip.a { fill: var(--c-value); }
  .tip.b { fill: var(--c-second); }
  .tip.c { fill: var(--text); }
  .lbl { font-size: 17px; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; }
  .lbl.a { fill: var(--c-value); }
  .lbl.b { fill: var(--c-second); }
  .lbl.c { fill: var(--text); }
  .sliders { display: grid; gap: 0.2rem 1.25rem; margin-top: 0.4rem; }
  @media (min-width: 40rem) { .sliders { grid-template-columns: 1fr 1fr; } }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
</style>
