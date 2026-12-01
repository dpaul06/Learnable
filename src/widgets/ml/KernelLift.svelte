<script lang="ts">
  // P3.B7 signature widget. Two concentric rings of made-up points that no straight line can separate.
  // Mode 1 lifts them to 3-D with z = x1² + x2² (oblique projection, no WebGL) and cuts them with a horizontal plane;
  // the plane's height h is the circle of radius √h back in 2-D. Mode 2 shows an RBF-kernel classifier (kernel ridge
  // regression on ±1 labels) whose regions change with the width setting γ.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { makeRings, lift, kernelRidgeFit, kernelRidgePredict, accuracy, type Pt } from './kernelTrickFns';

  const SEED = 1;
  const { train: baseTrain, test } = makeRings(SEED);
  const FLIPPED = [3, 12, 40, 52]; // training labels flipped in the RBF mode when the box is ticked
  const LAMBDA = 0.1;
  const n = baseTrain.length;

  let mode = $state<'lift' | 'rbf'>('lift');

  // ---------- lift mode ----------
  let t = $state(0); // 0 = flat, 1 = fully lifted
  let h = $state(2.2); // plane height
  let turn = $state(35); // view angle, degrees
  let playing = $state(false);
  let calm = $state(false);
  let raf = 0;

  onMount(() => {
    const check = () => {
      calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.lite === 'true';
    };
    check();
    if (calm) t = 1; // Lite Mode: show the lifted picture statically
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lite'] });
    return () => {
      obs.disconnect();
      cancelAnimationFrame(raf);
    };
  });

  function play() {
    if (calm) {
      t = t >= 1 ? 0 : 1;
      return;
    }
    cancelAnimationFrame(raf);
    t = 0;
    playing = true;
    const t0 = performance.now();
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / 2200);
      t = u * u * (3 - 2 * u); // smooth start and stop
      if (u < 1) raf = requestAnimationFrame(step);
      else playing = false;
    };
    raf = requestAnimationFrame(step);
  }

  const inner = baseTrain.filter((p) => p.label === -1);
  const outer = baseTrain.filter((p) => p.label === 1);
  const correct = $derived(inner.filter((p) => lift(p) < h).length + outer.filter((p) => lift(p) >= h).length);
  const maxInner = Math.max(...inner.map(lift));
  const minOuter = Math.min(...outer.map(lift));
  const status = $derived(
    correct === n
      ? `The plane z = ${fmt(h, 2)} separates all ${n} points: the inner ring is below it and the outer ring above. Back in 2-D it is the circle of radius ${fmt(Math.sqrt(h), 2)}.`
      : h <= maxInner
        ? `The plane is too low: ${n - correct} inner-ring point${n - correct === 1 ? ' is' : 's are'} above it.`
        : h > minOuter
          ? `The plane is too high: ${n - correct} outer-ring point${n - correct === 1 ? ' is' : 's are'} below it.`
          : `${n - correct} points are on the wrong side.`
  );

  // oblique projection
  let w = $state(320);
  const H3 = 310;
  const ZMAX = 6.6;
  const KZ = 0.42;
  const ELEV = (28 * Math.PI) / 180;
  const th = $derived((turn * Math.PI) / 180);
  const scale = $derived(Math.min((w - 12) / 7.4, 52));
  const ox = $derived(w / 2);
  const oy = 212; // screen y of the origin on the floor
  function proj(x: number, y: number, z: number): [number, number, number] {
    const u = x * Math.cos(th) - y * Math.sin(th);
    const v = x * Math.sin(th) + y * Math.cos(th);
    const up = z * KZ * Math.cos(ELEV) + v * Math.sin(ELEV);
    return [ox + u * scale, oy - up * scale, v];
  }
  const lifted = $derived(
    baseTrain.map((p) => {
      const z = t * lift(p);
      const [sx, sy, depth] = proj(p.x, p.y, z);
      const [fx, fy] = proj(p.x, p.y, 0);
      return { p, sx, sy, depth, fx, fy, below: lift(p) < h };
    })
  );
  const planeZ = $derived(t * h);
  const planeCorners = $derived(
    [
      [-2.6, -2.6],
      [2.6, -2.6],
      [2.6, 2.6],
      [-2.6, 2.6],
    ]
      .map(([x, y]) => proj(x, y, planeZ))
      .map(([a, b]) => `${a},${b}`)
      .join(' ')
  );
  const belowPts = $derived(lifted.filter((q) => q.below).sort((a, b) => b.depth - a.depth));
  const abovePts = $derived(lifted.filter((q) => !q.below).sort((a, b) => b.depth - a.depth));
  const ax = $derived({
    o: proj(0, 0, 0),
    x1: proj(3.1, 0, 0), lx1: proj(3.5, 0, 0),
    x2: proj(0, 3.1, 0), lx2: proj(0, 3.5, 0),
    z: proj(0, 0, ZMAX),
  });
  // the circle of radius √h on the floor of the 3-D picture is not drawn; the 2-D panel shows it.
  const R = $derived(Math.sqrt(h));
  const circle = $derived(
    Array.from({ length: 73 }, (_, i) => {
      const a = (2 * Math.PI * i) / 72;
      return [R * Math.cos(a), R * Math.sin(a)] as [number, number];
    })
  );

  // ---------- RBF mode ----------
  let logGamma = $state(0); // γ = 10^logGamma
  let flip = $state(false);
  const gamma = $derived(10 ** logGamma);
  const trainSet = $derived(baseTrain.map((p, i): Pt => (flip && FLIPPED.includes(i) ? { ...p, label: (-p.label) as -1 | 1 } : p)));
  const fit = $derived.by(() => (mode === 'rbf' ? kernelRidgeFit(trainSet, gamma, LAMBDA) : []));
  const accTrain = $derived(mode === 'rbf' ? accuracy(trainSet, (p) => kernelRidgePredict(trainSet, fit, gamma, p)) : 0);
  const accTest = $derived(mode === 'rbf' ? accuracy(test, (p) => kernelRidgePredict(trainSet, fit, gamma, p)) : 0);
  const G = 28;
  const LIM = 2.8;
  const cells = $derived.by(() => {
    if (mode !== 'rbf') return [];
    const out: { x: number; y: number; pos: boolean }[] = [];
    const d = (2 * LIM) / G;
    for (let i = 0; i < G; i++)
      for (let j = 0; j < G; j++) {
        const x = -LIM + (i + 0.5) * d;
        const y = -LIM + (j + 0.5) * d;
        out.push({ x, y, pos: kernelRidgePredict(trainSet, fit, gamma, { x, y }) >= 0 });
      }
    return out;
  });
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const rbfStatus = $derived(
    gamma < 0.05
      ? 'Very small γ: every point influences a huge area, the boundary is nearly flat and the model is too simple.'
      : gamma > 30
        ? 'Very large γ: each point only influences a tiny area around itself, so the model memorizes the training points, mislabeled ones included.'
        : 'A middle γ: smooth regions that follow the rings.'
  );
</script>

<div class="widget" data-testid="kl-root" data-train={JSON.stringify(baseTrain)}>
  <div class="widget-row" role="radiogroup" aria-label="View">
    <button type="button" class="btn btn-small" role="radio" aria-checked={mode === 'lift'} class:active={mode === 'lift'} data-testid="kl-mode-lift" onclick={() => (mode = 'lift')}>Lift to 3-D</button>
    <button type="button" class="btn btn-small" role="radio" aria-checked={mode === 'rbf'} class:active={mode === 'rbf'} data-testid="kl-mode-rbf" onclick={() => (mode = 'rbf')}>RBF kernel</button>
  </div>

  {#if mode === 'lift'}
    <div class="widget-row">
      <button type="button" class="btn btn-small" data-testid="kl-play" onclick={play} disabled={playing}>
        {calm ? (t >= 1 ? 'Show flat' : 'Show lifted') : 'Play the lift'}
      </button>
    </div>
    <Slider label="Lift amount (0 flat, 1 full lift)" bind:value={t} min={0} max={1} step={0.01} digits={2} />

    <div class="panels">
      <div>
        <p class="panel-title">In 2-D: no straight line works</p>
        <Plot x={[-2.8, 2.8]} y={[-2.8, 2.8]} aspect={1} minHeight={210} maxHeight={330} xLabel="x₁" yLabel="x₂"
          pad={{ top: 10, right: 10, bottom: 30, left: 34 }}
          label={`The ${n} training points in two rings. The circle of radius ${fmt(R, 2)} is where the plane meets the 2-D picture. ${correct} of ${n} points are on the correct side.`}>
          {#snippet children(s)}
            <polyline class="bound" data-testid="kl-circle" points={circle.map(([a, b]) => `${s.sx(a)},${s.sy(b)}`).join(' ')} />
            {#each inner as p, i (i)}<circle class="pin" cx={s.sx(p.x)} cy={s.sy(p.y)} r="4.6" />{/each}
            {#each outer as p, i (i)}<rect class="pout" x={s.sx(p.x) - 4} y={s.sy(p.y) - 4} width="8" height="8" />{/each}
          {/snippet}
        </Plot>
      </div>
      <div class="chart" bind:clientWidth={w}>
        <p class="panel-title">Lifted to 3-D: a flat plane separates them</p>
        <svg viewBox={`0 0 ${w} ${H3}`} width="100%" height={H3} role="img"
          aria-label={`Three-dimensional view. Each point is raised to a height equal to ${fmt(t, 2)} times x₁² plus x₂². The inner ring sits low and the outer ring high. A horizontal plane at height ${fmt(h, 2)} ${correct === n ? 'separates them' : 'does not yet separate them'}.`}>
          <g class="axis">
            <line x1={ax.o[0]} y1={ax.o[1]} x2={ax.x1[0]} y2={ax.x1[1]} />
            <line x1={ax.o[0]} y1={ax.o[1]} x2={ax.x2[0]} y2={ax.x2[1]} />
            <line x1={ax.o[0]} y1={ax.o[1]} x2={ax.z[0]} y2={ax.z[1]} />
            <text x={ax.lx1[0]} y={ax.lx1[1] + 4} text-anchor="middle">x₁</text>
            <text x={ax.lx2[0]} y={ax.lx2[1] + 4} text-anchor="middle">x₂</text>
            <text x={ax.z[0]} y={ax.z[1] - 6} text-anchor="middle">z</text>
          </g>
          {#each belowPts as q, i (i)}
            <line class="drop" x1={q.fx} y1={q.fy} x2={q.sx} y2={q.sy} />
          {/each}
          {#each belowPts as q, i (i)}
            {#if q.p.label === -1}<circle class="pin" cx={q.sx} cy={q.sy} r="4.4" />{:else}<rect class="pout" x={q.sx - 3.8} y={q.sy - 3.8} width="7.6" height="7.6" />{/if}
          {/each}
          <polygon class="plane" data-testid="kl-plane" points={planeCorners} />
          {#each abovePts as q, i (i)}
            <line class="drop" x1={q.fx} y1={q.fy} x2={q.sx} y2={q.sy} />
            {#if q.p.label === -1}<circle class="pin" cx={q.sx} cy={q.sy} r="4.4" />{:else}<rect class="pout" x={q.sx - 3.8} y={q.sy - 3.8} width="7.6" height="7.6" />{/if}
          {/each}
        </svg>
      </div>
    </div>
    <p class="widget-hint">
      <span class="c-second">● inner ring</span>, <span class="c-value">■ outer ring</span>, <span class="c-good">green: the plane and its circle in 2-D</span>. Thin grey lines drop each point to the floor. A point's height is lift amount × (x₁² + x₂²).
    </p>

    <Slider label="Plane height z" bind:value={h} min={0.2} max={6} step={0.05} digits={2} />
    <Slider label="Turn the view" bind:value={turn} min={0} max={80} step={1} digits={0} format={(v) => `${Math.round(v)}°`} />
    <div class="readouts">
      <div>circle radius √z: <b data-testid="kl-radius">{fmt(R, 2)}</b></div>
      <div class="c-good">on the correct side: <b data-testid="kl-correct">{correct}</b> of {n}</div>
    </div>
    <p class="status" data-testid="kl-status" aria-live="polite">{status}</p>
  {:else}
    <Slider label="Width setting γ" bind:value={logGamma} min={-2} max={3} step={0.1} format={(v) => fmt(10 ** v, v < 0 ? 3 : v < 1 ? 2 : 1)} />
    <label class="chk"><input type="checkbox" bind:checked={flip} data-testid="kl-flip" /> mislabel 4 training points</label>
    <Plot x={[-LIM, LIM]} y={[-LIM, LIM]} aspect={1} minHeight={230} maxHeight={400} xLabel="x₁" yLabel="x₂"
      pad={{ top: 10, right: 10, bottom: 30, left: 34 }}
      label={`RBF kernel classifier (kernel ridge, λ = 0.1) with gamma ${fmt(gamma, 3)}. Training accuracy ${pct(accTrain)}, test accuracy ${pct(accTest)}.`}>
      {#snippet children(s)}
        {#each cells as c, i (i)}
          <rect class={c.pos ? 'cell-pos' : 'cell-neg'} x={s.sx(c.x - LIM / G)} y={s.sy(c.y + LIM / G)} width={s.sx(c.x + LIM / G) - s.sx(c.x - LIM / G) + 0.5} height={s.sy(c.y - LIM / G) - s.sy(c.y + LIM / G) + 0.5} />
        {/each}
        {#each test as p, i (i)}
          {#if p.label === -1}<circle class="tin" cx={s.sx(p.x)} cy={s.sy(p.y)} r="3.4" />{:else}<rect class="tout" x={s.sx(p.x) - 3} y={s.sy(p.y) - 3} width="6" height="6" />{/if}
        {/each}
        {#each trainSet as p, i (i)}
          {#if p.label === -1}<circle class="pin" cx={s.sx(p.x)} cy={s.sy(p.y)} r="4.4" />{:else}<rect class="pout" x={s.sx(p.x) - 3.8} y={s.sy(p.y) - 3.8} width="7.6" height="7.6" />{/if}
        {/each}
        {#if flip}
          {#each FLIPPED as k (k)}<circle class="flipring" data-testid="kl-flipring" cx={s.sx(trainSet[k].x)} cy={s.sy(trainSet[k].y)} r="9" />{/each}
        {/if}
      {/snippet}
    </Plot>
    <p class="widget-hint">
      Thick rings mark the mislabeled points (when the box is ticked). Pink region: predicts the inner class. Blue region: predicts the outer class. Filled markers are training points (● inner, ■ outer), hollow markers are test points the model never saw.
    </p>
    <div class="readouts">
      <div>γ: <b data-testid="kl-gamma">{fmt(gamma, 3)}</b></div>
      <div class="c-second">training accuracy: <b data-testid="kl-acc-train">{pct(accTrain)}</b></div>
      <div class="c-good">test accuracy: <b data-testid="kl-acc-test">{pct(accTest)}</b></div>
    </div>
    <p class="status" aria-live="polite">{rbfStatus}</p>
  {/if}
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .chk { display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.9rem; min-height: 36px; }
  .panels { display: grid; gap: 0.75rem; margin-top: 0.4rem; }
  @media (min-width: 760px) { .panels { grid-template-columns: 1fr 1fr; } }
  .panel-title { margin: 0 0 0.2rem; font-size: 0.85rem; font-weight: 600; color: var(--text-muted); }
  .chart { width: 100%; min-width: 0; }
  .chart svg { display: block; font-family: var(--font-sans); }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 12.5px; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 3px; }
  .drop { stroke: var(--c-axis); stroke-width: 0.8; opacity: 0.5; }
  .plane { fill: var(--c-good); fill-opacity: 0.22; stroke: var(--c-good); stroke-width: 1.75; }
  .bound { fill: none; stroke: var(--c-good); stroke-width: 2.25; stroke-dasharray: 6 4; }
  .pin { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.2; }
  .pout { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.2; }
  .tin { fill: none; stroke: var(--c-second); stroke-width: 1.75; }
  .tout { fill: none; stroke: var(--c-value); stroke-width: 1.75; }
  .flipring { fill: none; stroke: var(--text); stroke-width: 2.5; }
  .cell-pos { fill: var(--c-value); fill-opacity: 0.17; }
  .cell-neg { fill: var(--c-second); fill-opacity: 0.17; }
</style>
