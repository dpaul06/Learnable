<script lang="ts">
  // P1.D7: a cloud of points from a 2-D distribution with mean (0, 0) and covariance matrix Sigma, and the 1-sigma and
  // 2-sigma ellipses of Sigma. The source of truth is the matrix itself (sxx, sxy, syy). The sliders (sigma_x, sigma_y, rho)
  // and the two drag handles (the tips of the 1-sigma axes) both edit it. The ellipse is drawn from the eigen-decomposition
  // of Sigma: its axes point along the eigenvectors, and its half-lengths are sqrt(lambda) (times 1 or 2).
  // The points are x = L z with L the Cholesky factor of Sigma, so a new Sigma moves the same cloud instead of redrawing it.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt } from '../kit/math';
  import { placeLabels, tickRects } from '../linear-algebra/labels';

  const N = 400;
  const LIM = 6; // the plot shows -6..6 in both directions
  const SMIN = 0.3; // smallest standard deviation of x or y
  const SMAX = 2; // largest standard deviation of x or y

  // Start: the matrix of P1.B12 and P1.B13, [[2, 1], [1, 2]].
  let sxx = $state(2);
  let sxy = $state(1);
  let syy = $state(2);
  let shape = $state<'gauss' | 'square' | 'ring'>('gauss');
  let seed = $state(7);
  let slice = $state(false);
  let x0 = $state(2);
  let showReg = $state(true);
  const cid = `ce-${Math.random().toString(36).slice(2, 8)}`;

  // ---- the random cloud: one fixed set of standard draws per seed ----------------------------------------------------------
  function mulberry32(a: number) {
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  type Draws = { g: [number, number][]; u: [number, number][]; r: [number, number][] };
  function makeDraws(s: number): Draws {
    const rnd = mulberry32(s * 7919 + 13);
    const g: [number, number][] = [], u: [number, number][] = [], r: [number, number][] = [];
    const R = Math.sqrt(2); // z uniform on a circle of radius sqrt(2) has covariance I
    for (let i = 0; i < N; i++) {
      const a = Math.sqrt(-2 * Math.log(1 - rnd())), b = 2 * Math.PI * rnd();
      g.push([a * Math.cos(b), a * Math.sin(b)]);
      u.push([(2 * rnd() - 1) * Math.sqrt(3), (2 * rnd() - 1) * Math.sqrt(3)]); // uniform on a square: variance 1 each way
      const t = 2 * Math.PI * rnd();
      r.push([R * Math.cos(t), R * Math.sin(t)]);
    }
    return { g, u, r };
  }
  const draws = $derived(makeDraws(seed));

  // ---- the matrix and its eigen-decomposition -----------------------------------------------------------------------------
  const sx = $derived(Math.sqrt(sxx));
  const sy = $derived(Math.sqrt(syy));
  const det = $derived(sxx * syy - sxy * sxy);
  const rho = $derived(clamp(sxy / (sx * sy), -1, 1));
  // |rho| is treated as exactly 1 when the determinant is at rounding level
  const singular = $derived(Math.abs(det) <= 1e-9 * sxx * syy);
  const E = $derived.by(() => {
    const tr = sxx + syy;
    const disc = Math.hypot((sxx - syy) / 2, sxy);
    const l1 = tr / 2 + disc;
    const l2 = singular ? 0 : Math.max(0, tr / 2 - disc);
    const round = disc < 1e-9 * Math.max(1e-12, tr); // sxx = syy and sxy = 0: every direction is an eigenvector
    let th = round ? 0 : 0.5 * Math.atan2(2 * sxy, sxx - syy);
    if (th <= -Math.PI / 2 + 1e-9) th += Math.PI; // keep the first eigenvector pointing right (or up)
    return { l1, l2, round, th, u1: { x: Math.cos(th), y: Math.sin(th) }, u2: { x: -Math.sin(th), y: Math.cos(th) } };
  });

  /** Set the matrix from eigenvalues and the angle of the first eigenvector. Returns false when a standard deviation would leave its range. */
  function setFromEigen(l1: number, l2: number, th: number): boolean {
    const c = Math.cos(th), s = Math.sin(th);
    const a = l1 * c * c + l2 * s * s, d = l1 * s * s + l2 * c * c, b = (l1 - l2) * s * c;
    if (a < SMIN * SMIN - 1e-12 || d < SMIN * SMIN - 1e-12) return false;
    sxx = a; syy = d; sxy = b;
    return true;
  }
  // Sliders: keep the other two numbers fixed.
  function setSx(v: number) { const r = rho; sxx = v * v; sxy = r * v * sy; }
  function setSy(v: number) { const r = rho; syy = v * v; sxy = r * sx * v; }
  function setRho(v: number) { sxy = v * sx * sy; }

  // Handles: drag the tip of the 1-sigma major axis (rotates and stretches), or of the minor axis (changes its length).
  function moveMajor(px: number, py: number) {
    const r = Math.hypot(px, py);
    const th = r < 0.05 ? E.th : Math.atan2(py, px);
    // keep the angle in (-90, 90] degrees so the first eigenvector points right
    const t = th > Math.PI / 2 ? th - Math.PI : th <= -Math.PI / 2 ? th + Math.PI : th;
    // the long axis cannot be shorter than the short one, so a shorter long axis pulls the short one down with it
    const l1 = clamp(r * r, SMIN * SMIN, SMAX * SMAX);
    setFromEigen(l1, Math.min(E.l2, l1), t);
  }
  function moveMinor(px: number, py: number, snapToZero = true) {
    let r = Math.abs(px * E.u2.x + py * E.u2.y);
    r = Math.min(r, Math.sqrt(E.l1));
    if (snapToZero && r < 0.04) r = 0; // snap to the degenerate case
    setFromEigen(E.l1, r * r, E.th);
  }
  const tip1 = $derived({ x: Math.sqrt(E.l1) * E.u1.x, y: Math.sqrt(E.l1) * E.u1.y });
  const tip2 = $derived({ x: Math.sqrt(E.l2) * E.u2.x, y: Math.sqrt(E.l2) * E.u2.y });
  function keys(e: KeyboardEvent, tip: { x: number; y: number }, move: (x: number, y: number) => void) {
    const m: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const d = m[e.key];
    if (!d) return;
    e.preventDefault();
    const st = e.shiftKey ? 0.02 : 0.1;
    move(tip.x + d[0] * st, tip.y + d[1] * st);
  }

  // ---- the points and their sample statistics -----------------------------------------------------------------------------
  const pts = $derived.by(() => {
    const z = shape === 'gauss' ? draws.g : shape === 'square' ? draws.u : draws.r;
    const k = Math.sqrt(Math.max(0, 1 - rho * rho));
    // Cholesky: x = sx z1, y = rho sy z1 + sqrt(1 - rho^2) sy z2
    return z.map(([a, b]) => ({ x: sx * a, y: sy * (rho * a + k * b) }));
  });
  const stats = $derived.by(() => {
    let mx = 0, my = 0;
    for (const p of pts) { mx += p.x; my += p.y; }
    mx /= N; my /= N;
    let a = 0, b = 0, d = 0;
    for (const p of pts) { a += (p.x - mx) ** 2; b += (p.x - mx) * (p.y - my); d += (p.y - my) ** 2; }
    a /= N - 1; b /= N - 1; d /= N - 1;
    return { mx, my, a, b, d, r: b / Math.sqrt(a * d) };
  });

  // ---- the conditional slice ----------------------------------------------------------------------------------------------
  const slope = $derived(rho * sy / sx); // regression slope of y on x
  const condMean = $derived(slope * x0);
  const condVar = $derived(Math.max(0, syy * (1 - rho * rho)));
  const band = 0.25;
  const inBand = $derived(pts.filter((p) => Math.abs(p.x - x0) <= band));
  const bandStats = $derived.by(() => {
    const n = inBand.length;
    if (n < 2) return { n, m: NaN, s: NaN };
    const m = inBand.reduce((t, p) => t + p.y, 0) / n;
    const s = Math.sqrt(inBand.reduce((t, p) => t + (p.y - m) ** 2, 0) / (n - 1));
    return { n, m, s };
  });

  // ---- the ellipse outline in data coordinates ---------------------------------------------------------------------------
  const M = 120;
  const ellipse = (k: number) =>
    Array.from({ length: M }, (_, i) => {
      const t = (2 * Math.PI * i) / M;
      const a = k * Math.sqrt(E.l1) * Math.cos(t), b = k * Math.sqrt(E.l2) * Math.sin(t);
      return { x: a * E.u1.x + b * E.u2.x, y: a * E.u1.y + b * E.u2.y };
    });
  const e1 = $derived(ellipse(1));
  const e2 = $derived(ellipse(2));

  const kind = $derived.by((): 'singular' | 'near' | 'round' | 'aligned' | 'pos' | 'neg' => {
    if (singular) return 'singular';
    if (E.round) return 'round';
    if (Math.abs(rho) >= 0.95) return 'near';
    if (Math.abs(rho) < 5e-3) return 'aligned';
    return rho > 0 ? 'pos' : 'neg';
  });
  const status = $derived.by(() => {
    const sgn = rho > 0 ? 'positive' : 'negative';
    let t = '';
    if (kind === 'singular')
      t = `ρ = ${rho > 0 ? '1' : '−1'}: Σ is singular (det Σ = 0). Every point lies on one line, so the ellipse has collapsed to a segment (λ₂ = 0). The Gaussian density formula is undefined here, because it needs Σ⁻¹ and divides by √(det Σ); such a distribution has no density in the plane.`;
    else if (kind === 'near')
      t = `ρ = ${fmt(rho)}: nearly a line. The minor axis is tiny (√λ₂ = ${fmt(Math.sqrt(E.l2), 3)}), det Σ = ${fmt(det, 4)} is close to 0, and Σ⁻¹ has large entries, growing without bound as |ρ| → 1.`;
    else if (kind === 'round')
      t = `Equal spread and ρ = 0: the ellipses are circles. Every direction is an eigenvector with the same eigenvalue, so the green axes drawn along x and y are just one choice.`;
    else if (kind === 'aligned')
      t = `ρ = 0: no linear relation. The ellipse axes line up with the x and y axes, and the eigenvalues are the two variances.`;
    else t = `ρ = ${fmt(rho)}: ${sgn} correlation. The cloud leans ${rho > 0 ? 'up to the right' : 'down to the right'}, along the first eigenvector u₁ (the long axis).`;
    if (shape !== 'gauss') t += ` This cloud is not Gaussian, yet it has the same mean and the same covariance matrix as a Gaussian cloud would.`;
    return t;
  });

  const pair = (p: { x: number; y: number }, d = 2) => `(${fmt(p.x, d)}, ${fmt(p.y, d)})`;
  const sub = (i: number) => (i === 0 ? '₁' : '₂');

  const presets: Record<string, [number, number, number]> = {
    base: [Math.SQRT2, Math.SQRT2, 0.5],
    strong: [1.5, 1, 0.9],
    none: [1.5, 1, 0],
    neg: [1.5, 1, -0.7],
    circle: [1.2, 1.2, 0],
    line: [1.5, 1, 1],
  };
  const presetNames: [string, string][] = [
    ['base', 'Example (ρ = 0.5)'], ['strong', 'ρ = 0.9'], ['none', 'ρ = 0'], ['neg', 'ρ = −0.7'], ['circle', 'Circle'], ['line', 'ρ = 1'],
  ];
  function preset(k: string) {
    const [a, b, r] = presets[k];
    sxx = a * a; syy = b * b; sxy = r * a * b;
  }

  const handleR = 9;
</script>

<div class="widget ce-widget">
  <p class="widget-title">Drag the ellipse: one covariance matrix, one cloud</p>
  <div class="square">
    <Plot x={[-LIM, LIM]} y={[-LIM, LIM]} aspect={1} maxHeight={520} axesAtZero grid={false} xLabel="x" yLabel="y" pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`${N} points with mean (0, 0) and covariance matrix Σ with rows (${fmt(sxx, 2)}, ${fmt(sxy, 2)}) and (${fmt(sxy, 2)}, ${fmt(syy, 2)}); correlation ρ = ${fmt(rho)}. The 1σ and 2σ ellipses have their long axis along the direction ${pair(E.u1)} with half-length ${fmt(Math.sqrt(E.l1), 2)} times 1 or 2, and their short axis along ${pair(E.u2)} with half-length ${fmt(Math.sqrt(E.l2), 2)} times 1 or 2. ${status}`}>
      {#snippet children(s)}
        {@const P = (p: { x: number; y: number }) => ({ x: s.sx(p.x), y: s.sy(p.y) })}
        {@const o = P({ x: 0, y: 0 })}
        {@const path = (list: { x: number; y: number }[]) => list.map((p, i) => `${i ? 'L' : 'M'}${s.sx(p.x).toFixed(1)},${s.sy(p.y).toFixed(1)}`).join('') + 'Z'}
        <clipPath id={cid}><rect x={s.box.left} y={s.box.top} width={Math.max(0, s.box.right - s.box.left)} height={Math.max(0, s.box.bottom - s.box.top)} /></clipPath>
        <g clip-path={`url(#${cid})`}>
          {#each [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5] as k (k)}
            <line class="g" x1={s.sx(k)} x2={s.sx(k)} y1={s.box.top} y2={s.box.bottom} />
            <line class="g" y1={s.sy(k)} y2={s.sy(k)} x1={s.box.left} x2={s.box.right} />
          {/each}

          {#if slice}
            <rect class="band" x={s.sx(x0 - band)} y={s.box.top} width={s.sx(x0 + band) - s.sx(x0 - band)} height={s.box.bottom - s.box.top} />
          {/if}

          <g data-testid="ce-cloud">
            {#each pts as p, i (i)}
              <circle class={`pt${slice && Math.abs(p.x - x0) <= band ? ' inband' : ''}`} cx={s.sx(p.x)} cy={s.sy(p.y)} r="2.6" />
            {/each}
          </g>

          {#if showReg}
            <line class="reg" data-testid="ce-regline" x1={s.sx(-LIM)} y1={s.sy(-LIM * slope)} x2={s.sx(LIM)} y2={s.sy(LIM * slope)} />
          {/if}

          <path class="e2" data-testid="ce-e2" data-pts={JSON.stringify(e2.map((p) => [+p.x.toFixed(6), +p.y.toFixed(6)]))} d={path(e2)} />
          <path class="e1" data-testid="ce-e1" data-pts={JSON.stringify(e1.map((p) => [+p.x.toFixed(6), +p.y.toFixed(6)]))} d={path(e1)} />

          <!-- the eigen-axes, from -2 sigma to +2 sigma -->
          <line class="ax" data-testid="ce-axis1" data-ux={E.u1.x} data-uy={E.u1.y} data-half={2 * Math.sqrt(E.l1)}
            x1={s.sx(-2 * Math.sqrt(E.l1) * E.u1.x)} y1={s.sy(-2 * Math.sqrt(E.l1) * E.u1.y)} x2={s.sx(2 * Math.sqrt(E.l1) * E.u1.x)} y2={s.sy(2 * Math.sqrt(E.l1) * E.u1.y)} />
          {#if !singular}
            <line class="ax second" data-testid="ce-axis2" data-ux={E.u2.x} data-uy={E.u2.y} data-half={2 * Math.sqrt(E.l2)}
              x1={s.sx(-2 * Math.sqrt(E.l2) * E.u2.x)} y1={s.sy(-2 * Math.sqrt(E.l2) * E.u2.y)} x2={s.sx(2 * Math.sqrt(E.l2) * E.u2.x)} y2={s.sy(2 * Math.sqrt(E.l2) * E.u2.y)} />
          {/if}

          {#if slice}
            {@const lo = P({ x: x0, y: condMean - Math.sqrt(condVar) })}
            {@const hi = P({ x: x0, y: condMean + Math.sqrt(condVar) })}
            {@const mu = P({ x: x0, y: condMean })}
            <line class="vline" x1={s.sx(x0)} x2={s.sx(x0)} y1={s.box.top} y2={s.box.bottom} />
            <line class="cond" data-testid="ce-condseg" x1={lo.x} y1={lo.y} x2={hi.x} y2={hi.y} />
            <circle class="condpt" data-testid="ce-condpt" cx={mu.x} cy={mu.y} r="5.5" />
          {/if}
          <circle class="origin" cx={o.x} cy={o.y} r="3" />
        </g>

        <!-- handles: the tips of the 1-sigma axes -->
        {@const H1 = P(tip1)}
        {@const H2 = P(tip2)}
        <g class="handle" tabindex="0" role="slider" data-testid="ce-handle-major" aria-label={`Long axis tip of the 1σ ellipse at ${pair(tip1)}. Drag it, or use the arrow keys, to rotate and stretch the ellipse.`}
          aria-valuemin="-90" aria-valuemax="90" aria-valuenow={Math.round((E.th * 180) / Math.PI)} aria-valuetext={`long axis at ${fmt((E.th * 180) / Math.PI, 0)} degrees, half-length ${fmt(Math.sqrt(E.l1), 2)}`}
          onkeydown={(e) => keys(e, tip1, moveMajor)} {@attach draggable(() => s, moveMajor)}>
          <circle class="hit" cx={H1.x} cy={H1.y} r="22" />
          <circle class="ring" cx={H1.x} cy={H1.y} r={handleR} />
        </g>
        <g class="handle" tabindex="0" role="slider" data-testid="ce-handle-minor" aria-label={`Short axis tip of the 1σ ellipse at ${pair(tip2)}. Drag it, or use the arrow keys, to make the ellipse thinner or fatter.`}
          aria-valuemin="0" aria-valuemax="2" aria-valuenow={+Math.sqrt(E.l2).toFixed(2)} aria-valuetext={`short axis half-length ${fmt(Math.sqrt(E.l2), 2)}`}
          onkeydown={(e) => keys(e, tip2, (x, y) => moveMinor(x, y, false))} {@attach draggable(() => s, moveMinor)}>
          <circle class="hit" cx={H2.x} cy={H2.y} r="22" />
          <circle class="ring" cx={H2.x} cy={H2.y} r={handleR} />
        </g>

        {@const marks = [o, H1, H2].map((p) => ({ l: p.x - 14, r: p.x + 14, t: p.y - 14, b: p.y + 14 }))}
        {@const at = (list: { x: number; y: number }[], i: number) => P(list[i % M])}
        {@const lamLabel = (i: 0 | 1) => {
          const t = i === 0 ? tip1 : tip2;
          const p = P({ x: t.x * 1.0, y: t.y * 1.0 });
          const ang = Math.atan2(-(i === 0 ? E.u1.y : E.u2.y), i === 0 ? E.u1.x : E.u2.x);
          return { text: `λ${sub(i)} = ${fmt(i === 0 ? E.l1 : E.l2, 2)}`, x: p.x, y: p.y, ang, size: 15 };
        }}
        {@const sigmaLabel = (text: string, list: { x: number; y: number }[]) => {
          const p = at(list, Math.round(M * 0.625));
          return { text, x: p.x, y: p.y, ang: Math.atan2(p.y - o.y, p.x - o.x), size: 14, alt: [at(list, Math.round(M * 0.875)), at(list, Math.round(M * 0.375)), at(list, Math.round(M * 0.125))].map((q) => ({ x: q.x, y: q.y, ang: Math.atan2(q.y - o.y, q.x - o.x) })) };
        }}
        {@const items = [lamLabel(0), ...(singular ? [] : [lamLabel(1)]), sigmaLabel('1σ', e1), sigmaLabel('2σ', e2)]}
        {#each placeLabels(items, s, [...tickRects(s, [-LIM, LIM], [-LIM, LIM]), ...marks]) as l, i (i)}
          {@const k = l.text.startsWith('λ') ? 'lam' : 'sig'}
          <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
          <text class={`lbl ${k}`} x={l.x} y={l.y} text-anchor="middle" data-testid={`ce-label-${i}`}>{l.text}</text>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="widget-row">
    {#each presetNames as [k, name] (k)}
      <button class="btn btn-small" type="button" data-testid={`ce-${k}`} onclick={() => preset(k)}>{name}</button>
    {/each}
  </div>

  <div class="sliders">
    <Slider label="σx (spread in x)" value={sx} min={SMIN} max={SMAX} step={0.01} digits={2} oninput={setSx} />
    <Slider label="σy (spread in y)" value={sy} min={SMIN} max={SMAX} step={0.01} digits={2} oninput={setSy} />
    <Slider label="ρ (correlation)" value={rho} min={-1} max={1} step={0.01} digits={2} oninput={setRho} />
  </div>

  <div class="widget-row">
    <span class="lab">Cloud shape:</span>
    <label class="chk"><input type="radio" name={cid + 'shape'} value="gauss" bind:group={shape} data-testid="ce-shape-gauss" /> Gaussian</label>
    <label class="chk"><input type="radio" name={cid + 'shape'} value="square" bind:group={shape} data-testid="ce-shape-square" /> Uniform square</label>
    <label class="chk"><input type="radio" name={cid + 'shape'} value="ring" bind:group={shape} data-testid="ce-shape-ring" /> Ring</label>
    <button class="btn btn-small" type="button" data-testid="ce-new" onclick={() => (seed = seed + 1)}>New sample</button>
  </div>
  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={showReg} data-testid="ce-showreg" /> Show the line E[y | x]</label>
    <label class="chk"><input type="checkbox" bind:checked={slice} data-testid="ce-slice" /> Condition on x</label>
  </div>
  {#if slice}
    <div class="sliders one">
      <Slider label="Slice at x" bind:value={x0} min={-4} max={4} step={0.1} digits={1} />
    </div>
  {/if}

  <div class="readouts two">
    <div class="mat" data-testid="ce-matrix" data-sxx={sxx} data-sxy={sxy} data-syy={syy} aria-label="The covariance matrix Σ">
      <span class="eq">Σ =</span>
      <span class="brk"><span data-testid="ce-sxx">{fmt(sxx, 2)}</span><span data-testid="ce-sxy">{fmt(sxy, 2)}</span><span>{fmt(sxy, 2)}</span><span data-testid="ce-syy">{fmt(syy, 2)}</span></span>
    </div>
    <div class="mat" aria-label="The sample covariance matrix of the drawn points">
      <span class="eq">sample Σ =</span>
      <span class="brk"><span data-testid="ce-hxx">{fmt(stats.a, 2)}</span><span data-testid="ce-hxy">{fmt(stats.b, 2)}</span><span>{fmt(stats.b, 2)}</span><span data-testid="ce-hyy">{fmt(stats.d, 2)}</span></span>
    </div>
    <div data-testid="ce-rho">ρ = {fmt(rho, 2)}, σx = {fmt(sx, 2)}, σy = {fmt(sy, 2)}</div>
    <div data-testid="ce-hrho">sample ρ = {fmt(stats.r, 2)} ({N} drawn points)</div>
    <div data-testid="ce-det">det Σ = {fmt(singular ? 0 : det, 3)}, trace = {fmt(sxx + syy, 2)}</div>
    <div data-testid="ce-eig">λ₁ = {fmt(E.l1, 3)}, λ₂ = {fmt(E.l2, 3)}</div>
    <div class="full" data-testid="ce-u1">u₁ = {pair(E.u1, 3)}{E.round ? ' (any direction would do)' : ''}, half-length of the 1σ ellipse √λ₁ = {fmt(Math.sqrt(E.l1), 3)}</div>
    <div class="full" data-testid="ce-u2">u₂ = {pair(E.u2, 3)}, half-length √λ₂ = {fmt(Math.sqrt(E.l2), 3)}</div>
    {#if slice}
      <div class="full" data-testid="ce-cond">At x = {fmt(x0, 1)}: E[y | x] = ρ(σy/σx)x = {fmt(condMean, 2)} and sd(y | x) = σy√(1 − ρ²) = {fmt(Math.sqrt(condVar), 2)}.</div>
      <div class="full" data-testid="ce-bandstat">Drawn points with x within {band} of {fmt(x0, 1)}: {bandStats.n}{bandStats.n >= 2 ? `, mean y = ${fmt(bandStats.m, 2)}, sd y = ${fmt(bandStats.s, 2)}` : ' (too few to measure)'}.</div>
    {/if}
  </div>
  <p class="status" data-testid="ce-status" data-state={kind} aria-live="polite">{status}</p>
  <p class="widget-hint">Dots: {N} points drawn from a distribution with mean (0, 0). Solid ring: the 1σ ellipse; dashed ring: the 2σ ellipse. <span class="c-good">Green</span> lines: the eigenvector axes of Σ (dashed green: the short one). Drag the two open circles (or focus one and use the arrow keys; hold Shift for finer steps), or use the sliders. <span class="c-second">Pink</span>: the line E[y | x] and the slice. Points outside the frame still count in the sample Σ.</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .g { stroke: var(--c-grid); stroke-width: 1; }
  .pt { fill: var(--c-value); fill-opacity: 0.5; }
  .pt.inband { fill-opacity: 0.95; }
  .hit { fill: transparent; }
  .origin { fill: var(--text); }
  .e1 { fill: none; stroke: var(--text); stroke-width: 2.75; stroke-linejoin: round; }
  .e2 { fill: none; stroke: var(--text); stroke-width: 2; stroke-dasharray: 8 6; stroke-linejoin: round; }
  .ax { stroke: var(--c-good); stroke-width: 3; stroke-linecap: round; opacity: 0.9; }
  .ax.second { stroke-dasharray: 10 6; }
  .reg { stroke: var(--c-second); stroke-width: 2.25; opacity: 0.9; }
  .vline { stroke: var(--c-second); stroke-width: 1.5; stroke-dasharray: 4 4; }
  .band { fill: var(--c-second); opacity: 0.12; }
  .cond { stroke: var(--c-second); stroke-width: 6; stroke-linecap: round; opacity: 0.85; }
  .condpt { fill: var(--bg-elev); stroke: var(--c-second); stroke-width: 3; }
  .ring { fill: var(--bg-elev); stroke: var(--c-good); stroke-width: 3; }
  .handle:focus-visible .ring { stroke: var(--accent); stroke-width: 4.5; }
  .handle:focus { outline: none; }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.85; pointer-events: none; }
  .lbl { pointer-events: none; font-weight: 800; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; stroke-linejoin: round; font-size: 14px; }
  .lbl.lam { fill: var(--c-good); font-style: italic; }
  .lbl.sig { fill: var(--text); }
  .sliders { display: grid; grid-template-columns: 1fr; gap: 0.2rem 1rem; margin-top: 0.6rem; }
  @media (min-width: 40rem) { .sliders { grid-template-columns: 1fr 1fr 1fr; } .sliders.one { grid-template-columns: 1fr; } }
  .mat { display: flex; align-items: center; gap: 0.5rem; }
  .brk { display: inline-grid; grid-template-columns: repeat(2, minmax(2.6rem, auto)); gap: 0.1rem 0.8rem; padding: 0.15rem 0.6rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; text-align: right; font-weight: 700; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  .lab { font-size: 0.9rem; font-weight: 600; }
  .c-good { font-weight: 700; }
</style>
