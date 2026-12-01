<script lang="ts">
  // P3.B4 signature widget: a number-of-trees slider. Made-up two-moons data, forests of 100 trees grown ahead of time
  // (forestData.ts). The slider picks how many of them vote; the plot shows the vote for every cell of a grid.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { GRID, TRAIN_X, TRAIN_Y, TEST_X, TEST_Y } from './forestData';
  import { gridVotes, scores, voteClass, MAX_TREES, type Mode } from './forestFns';

  let mode = $state<Mode>('bag');
  let B = $state(1);
  let showTest = $state(false);

  const votes = $derived(gridVotes(mode, B));
  const sc = $derived(scores(mode, B));

  // Merge neighbouring cells with the same class and confidence level into one rectangle per run.
  const LEVELS = 4;
  const level = (v: number) => {
    const conf = Math.abs(2 * v - B) / B; // 0 (tie) .. 1 (all trees agree)
    return Math.min(LEVELS - 1, Math.floor(conf * LEVELS));
  };
  const runs = $derived.by(() => {
    const { nx, ny, x0, dx, y0, dy } = GRID;
    const out: { x: number; y: number; w: number; cls: number; lv: number }[] = [];
    for (let j = 0; j < ny; j++) {
      let i = 0;
      while (i < nx) {
        const v = votes[j * nx + i];
        const cls = voteClass(v, B);
        const lv = level(v);
        let e = i + 1;
        while (e < nx && voteClass(votes[j * nx + e], B) === cls && level(votes[j * nx + e]) === lv) e += 1;
        out.push({ x: x0 + dx * i, y: y0 + dy * j, w: dx * (e - i), cls, lv });
        i = e;
      }
    }
    return out;
  });
  // One path per (class, level): rectangles that touch inside a single path never blend twice, so no seams show.
  const paths = $derived.by(() => {
    const groups = new Map<string, { key: string; cls: number; lv: number; list: typeof runs }>();
    for (const r of runs) {
      const key = `${r.cls}-${r.lv}`;
      if (!groups.has(key)) groups.set(key, { key, cls: r.cls, lv: r.lv, list: [] });
      groups.get(key)!.list.push(r);
    }
    return [...groups.values()].map((g) => ({
      key: g.key,
      cls: g.cls,
      lv: g.lv,
      d: (s: { sx: (v: number) => number; sy: (v: number) => number }) =>
        g.list
          .map((r) => {
            const x1 = s.sx(r.x), x2 = s.sx(r.x + r.w), y2 = s.sy(r.y), y1 = s.sy(r.y + GRID.dy);
            return `M${x1.toFixed(2)} ${y1.toFixed(2)}H${(x2 + 0.5).toFixed(2)}V${(y2 + 0.5).toFixed(2)}H${x1.toFixed(2)}Z`;
          })
          .join(''),
    }));
  });
  const alpha = (lv: number) => [0.14, 0.26, 0.4, 0.55][lv];
  const pct = (v: number) => (Number.isFinite(v) ? `${Number((100 * v).toFixed(2))}%` : 'n/a');

  const xDom: [number, number] = [GRID.x0, GRID.x0 + GRID.dx * GRID.nx];
  const yDom: [number, number] = [GRID.y0, GRID.y0 + GRID.dy * GRID.ny];
  const tri = (cx: number, cy: number, r: number) => `${cx},${cy - r} ${cx - 0.9 * r},${cy + 0.7 * r} ${cx + 0.9 * r},${cy + 0.7 * r}`;

  const status = $derived.by(() => {
    if (B === 1) return `One tree: the boundary is a jagged set of rectangles that bends around single points, noise included. Test accuracy ${pct(sc.test)}.`;
    return `${B} trees: each cell takes the majority vote. Pale cells are close votes, strong colours are near-unanimous. Test accuracy ${pct(sc.test)}, against ${pct(sc.one)} for the first tree alone.`;
  });
</script>

<div class="widget" data-testid="fw-root" data-votes={Array.from(votes).join(',')}>
  <div class="widget-row" role="radiogroup" aria-label="How each tree picks its splits">
    <button type="button" class="btn btn-small" role="radio" aria-checked={mode === 'bag'} class:active={mode === 'bag'} data-testid="fw-bag" onclick={() => (mode = 'bag')}>Bagging: both features at each split</button>
    <button type="button" class="btn btn-small" role="radio" aria-checked={mode === 'rf'} class:active={mode === 'rf'} data-testid="fw-rf" onclick={() => (mode = 'rf')}>Random forest: one random feature</button>
  </div>

  <Plot x={xDom} y={yDom} aspect={GRID.ny / GRID.nx} minHeight={210} maxHeight={420} grid={false} xLabel="feature 1" yLabel="feature 2"
    pad={{ top: 14, right: 12, bottom: 30, left: 34 }}
    label={`Decision regions of ${B} tree${B === 1 ? '' : 's'} voting on 100 training points of two classes. Training accuracy ${pct(sc.train)}, test accuracy ${pct(sc.test)}.`}>
    {#snippet children(s)}
      <g>
        {#each paths as pt (pt.key)}
          <path d={pt.d(s)} class={pt.cls ? 'reg1' : 'reg0'} fill-opacity={alpha(pt.lv)} />
        {/each}
      </g>
      {#if showTest}
        {#each TEST_X as [x, y], i (i)}
          {#if TEST_Y[i] === 0}
            <circle class="te0" cx={s.sx(x)} cy={s.sy(y)} r="2.6" />
          {:else}
            <polygon class="te1" points={tri(s.sx(x), s.sy(y), 3.2)} />
          {/if}
        {/each}
      {/if}
      {#each TRAIN_X as [x, y], i (i)}
        {#if TRAIN_Y[i] === 0}
          <circle class="tr0" cx={s.sx(x)} cy={s.sy(y)} r="4" />
        {:else}
          <polygon class="tr1" points={tri(s.sx(x), s.sy(y), 5.2)} />
        {/if}
      {/each}
    {/snippet}
  </Plot>
  <p class="widget-hint">
    <span class="c-value">● class 0</span> and <span class="c-second">▲ class 1</span> training points; background colour is the vote of the trees (pale = close vote).
  </p>

  <div class="widget-controls">
    <Slider label="Number of trees B" bind:value={B} min={1} max={MAX_TREES} step={1} digits={0} />
    <label class="chk"><input type="checkbox" bind:checked={showTest} data-testid="fw-showtest" /> show the 400 test points (small, hollow)</label>
  </div>

  <div class="readouts two">
    <div>training accuracy: <b data-testid="fw-train">{pct(sc.train)}</b></div>
    <div>test accuracy: <b data-testid="fw-test">{pct(sc.test)}</b></div>
    <div>out-of-bag accuracy: <b data-testid="fw-oob">{pct(sc.oob)}</b></div>
    <div>examples with an out-of-bag tree: <b data-testid="fw-cov">{sc.oobCovered}</b> of {TRAIN_X.length}</div>
    <div class="full">first tree alone, test accuracy: <b data-testid="fw-one">{pct(sc.one)}</b></div>
  </div>
  <p class="status" data-testid="fw-status" aria-live="polite">{status}</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .chk { display: inline-flex; align-items: flex-start; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; }
  .chk input { margin-top: 0.2rem; }
  .reg0 { fill: var(--c-value); }
  .reg1 { fill: var(--c-second); }
  .tr0 { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .tr1 { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.5; stroke-linejoin: round; }
  .te0 { fill: none; stroke: var(--c-value); stroke-width: 1.2; }
  .te1 { fill: none; stroke: var(--c-second); stroke-width: 1.2; stroke-linejoin: round; }
</style>
