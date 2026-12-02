<script lang="ts">
  // P4.19 signature widget: a tensor of shape (N, C, L) = (4, 4, 3) drawn as an isometric cube. For each normalization
  // layer the cells that share one mean and variance are highlighted (colour plus diagonal hatching); Step walks through
  // every such slice. A panel shows the numbers of the slice before and after normalization.
  import { onMount } from 'svelte';
  import { N, C, L, EPS, MODES, slices, normalize, box, type Mode } from './normCubeFns';

  let mode = $state<Mode>('bn');
  let groups = $state(2);
  let idx = $state(0);
  let playing = $state(false);
  let lite = $state(false);

  onMount(() => {
    const check = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) playing = false; };
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lite'] });
    const timer = setInterval(() => { if (playing && !lite) idx = (idx + 1) % all.length; }, 1100);
    return () => { obs.disconnect(); clearInterval(timer); };
  });

  const g = $derived(mode === 'gn' ? groups : 1);
  const all = $derived(slices(mode, g));
  const cur = $derived(all[idx % all.length]);
  const res = $derived(normalize(mode, cur));
  const bx = $derived(box(cur));
  const M = $derived(MODES.find((m) => m.id === mode)!);
  const cols = $derived(mode === 'ln' || mode === 'rms' ? 4 : 3);

  function pick(m: Mode) { mode = m; idx = 0; }
  function pickG(k: number) { groups = k; idx = 0; }
  function step(d: number) { idx = (idx + d + all.length) % all.length; }

  // isometric projection: x = channel, z = example (towards the lower left), y = position (up)
  const U = 32, CW = U * 0.866, CH = U * 0.5, OX = 175, OY = 118;
  const P = (x: number, y: number, z: number): [number, number] => [OX + (x - z) * CW, OY + (x + z) * CH - y * U];
  const pts = (q: [number, number, number][]) => q.map(([x, y, z]) => P(x, y, z).map((v) => v.toFixed(1)).join(',')).join(' ');
  const inBox = (n: number, c: number, l: number) => n >= bx.n0 && n < bx.n1 && c >= bx.c0 && c < bx.c1 && l >= bx.l0 && l < bx.l1;

  type Poly = { p: string; hit: boolean };
  const cells = $derived.by(() => {
    const top: Poly[] = [], left: Poly[] = [], right: Poly[] = [];
    for (let c = 0; c < C; c++) for (let n = 0; n < N; n++)
      top.push({ p: pts([[c, L, n], [c + 1, L, n], [c + 1, L, n + 1], [c, L, n + 1]]), hit: inBox(n, c, L - 1) });
    for (let c = 0; c < C; c++) for (let l = 0; l < L; l++)
      left.push({ p: pts([[c, l, N], [c + 1, l, N], [c + 1, l + 1, N], [c, l + 1, N]]), hit: inBox(N - 1, c, l) });
    for (let n = 0; n < N; n++) for (let l = 0; l < L; l++)
      right.push({ p: pts([[C, l, n], [C, l, n + 1], [C, l + 1, n + 1], [C, l + 1, n]]), hit: inBox(n, C - 1, l) });
    return { top, left, right };
  });

  const boxGeom = $derived.by(() => {
    const { n0, n1, c0, c1, l0, l1 } = bx;
    const faces = [
      pts([[c0, l1, n0], [c1, l1, n0], [c1, l1, n1], [c0, l1, n1]]),
      pts([[c0, l0, n1], [c1, l0, n1], [c1, l1, n1], [c0, l1, n1]]),
      pts([[c1, l0, n0], [c1, l0, n1], [c1, l1, n1], [c1, l1, n0]]),
    ];
    const line = (a: [number, number, number], b: [number, number, number]) => {
      const [x1, y1] = P(...a), [x2, y2] = P(...b);
      return { x1, y1, x2, y2 };
    };
    // the three edges that meet at the far corner (c0, l0, n0) are hidden behind the cube
    const hidden = [line([c0, l0, n0], [c1, l0, n0]), line([c0, l0, n0], [c0, l1, n0]), line([c0, l0, n0], [c0, l0, n1])];
    const shown = [
      line([c1, l0, n0], [c1, l1, n0]), line([c1, l0, n0], [c1, l0, n1]), line([c0, l1, n0], [c1, l1, n0]), line([c0, l1, n0], [c0, l1, n1]),
      line([c0, l0, n1], [c1, l0, n1]), line([c0, l0, n1], [c0, l1, n1]), line([c1, l0, n1], [c1, l1, n1]), line([c1, l1, n0], [c1, l1, n1]),
      line([c0, l1, n1], [c1, l1, n1]),
    ];
    return { faces, hidden, shown };
  });

  function fmt(v: number): string {
    const s = (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
    return s === '-0.00' ? '0.00' : s.replace('-', '−');
  }
  function fmt1(v: number): string { return v.toFixed(1).replace('-', '−'); }

  const count = $derived(all.length);
  const size = $derived(cur.length);
  const statName = $derived(mode === 'rms' ? 'mean of squares' : 'variance');
  const afterMean = $derived(res.after.reduce((a, b) => a + b, 0) / res.after.length);
  const afterStat = $derived(mode === 'rms'
    ? res.after.reduce((a, b) => a + b * b, 0) / res.after.length
    : res.after.reduce((a, b) => a + (b - afterMean) ** 2, 0) / res.after.length);
  const label = $derived(`${M.name}${mode === 'gn' ? ` with ${groups} group${groups > 1 ? 's' : ''}` : ''}: ${count} statistics, each computed over ${size} numbers.`);
</script>

<div class="widget nc" data-testid="nc-root" data-mode={mode} data-groups={g} data-idx={idx} data-count={count} data-size={size} data-lite={lite}
  data-before={JSON.stringify(res.before)} data-after={JSON.stringify(res.after)} data-stat={res.stat} data-mean={res.mean}>
  <div class="widget-row" role="group" aria-label="Normalization layer">
    {#each MODES as m (m.id)}
      <button type="button" class="btn btn-small" class:active={mode === m.id} aria-pressed={mode === m.id} data-testid={`nc-mode-${m.id}`} onclick={() => pick(m.id)}>{m.name}</button>
    {/each}
  </div>
  {#if mode === 'gn'}
    <div class="widget-row" role="group" aria-label="Number of groups">
      {#each [1, 2, 4] as k (k)}
        <button type="button" class="btn btn-small" class:active={groups === k} aria-pressed={groups === k} data-testid={`nc-g-${k}`} onclick={() => pickG(k)}>{k} {k === 1 ? 'group' : 'groups'}</button>
      {/each}
    </div>
  {/if}
  <p class="rule"><b>{M.name}:</b> {M.short}.</p>

  <svg viewBox="0 0 320 252" class="cube" role="img" aria-label={`Cube of ${N} examples by ${C} channels by ${L} positions. ${label} The highlighted block is slice ${idx + 1} of ${count}.`}>
    <defs>
      <pattern id="nc-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" class="hbg" />
        <line x1="0" y1="0" x2="0" y2="6" class="hline" />
      </pattern>
    </defs>
    {#each [cells.top, cells.left, cells.right] as face, f (f)}
      <g class={`face f${f}`}>
        {#each face as q, i (i)}
          <polygon points={q.p} class="cell" class:hit={q.hit} fill={q.hit ? 'url(#nc-hatch)' : undefined} />
        {/each}
      </g>
    {/each}
    {#each boxGeom.faces as f, i (i)}<polygon points={f} class="bface" />{/each}
    {#each boxGeom.hidden as e, i (i)}<line class="bedge hid" x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} />{/each}
    {#each boxGeom.shown as e, i (i)}<line class="bedge" x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} />{/each}
    <text class="ax" x="112" y="238" text-anchor="end" data-testid="nc-ax-c">C channels</text>
    <text class="ax" x="238" y="238" text-anchor="start" data-testid="nc-ax-n">N examples</text>
    <text class="ax" x="58" y="96" text-anchor="end" data-testid="nc-ax-l">L<tspan x="58" dy="14">positions</tspan></text>
  </svg>

  <p class="readout" data-testid="nc-readout"><b>{count}</b> {count === 1 ? 'statistic' : 'statistics'}, each over <b>{size}</b> numbers. Showing slice <b>{idx + 1}</b> of {count}.</p>

  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="nc-prev" onclick={() => step(-1)}>Previous slice</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="nc-step" onclick={() => step(1)}>Step: next slice</button>
    {#if !lite}
      <button type="button" class="btn btn-small" aria-pressed={playing} class:active={playing} data-testid="nc-play" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
    {/if}
  </div>

  <div class="panel">
    <p class="widget-hint">The {size} numbers in the highlighted slice, before and after. The mean is {fmt1(res.mean)} and the {statName} is {fmt(res.stat)}.</p>
    <div class="pair" class:wide={cols === 4}>
      <div>
        <div class="cap">before</div>
        <div class="chips b" style={`--cols:${cols}`} data-testid="nc-before">
          {#each res.before as v, i (i)}<span class="chip">{fmt1(v)}</span>{/each}
        </div>
      </div>
      <div>
        <div class="cap">after</div>
        <div class="chips a" style={`--cols:${cols}`} data-testid="nc-after">
          {#each res.after as v, i (i)}<span class="chip">{fmt(v)}</span>{/each}
        </div>
      </div>
    </div>
    <p class="widget-hint" data-testid="nc-check">
      {#if mode === 'rms'}After: mean of squares {fmt(afterStat)} (the root mean square is 1), and the mean is not removed ({fmt(afterMean)}).
      {:else}After: mean {fmt(afterMean)} and variance {fmt(afterStat)} (just under 1, because of ε = {EPS}).{/if}
      {#if mode === 'gn' && groups === 4} With 4 groups every channel is alone in its group, which is InstanceNorm.{/if}
    </p>
  </div>
</div>

<style>
  .nc { --fc: var(--c-value); }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .rule { margin: 0.4rem 0 0.2rem; font-size: 0.92rem; }
  .cube { display: block; width: 100%; max-width: 420px; margin: 0.3rem auto; height: auto; }
  .cell { fill: var(--bg-elev); stroke: var(--c-grid); stroke-width: 1; }
  .face.f0 .cell:not(.hit) { fill: var(--bg-elev); }
  .face.f1 .cell:not(.hit) { fill: color-mix(in srgb, var(--bg-elev) 88%, var(--text-muted)); }
  .face.f2 .cell:not(.hit) { fill: color-mix(in srgb, var(--bg-elev) 76%, var(--text-muted)); }
  .cell.hit { stroke: var(--fc); }
  .hbg { fill: color-mix(in srgb, var(--fc) 22%, var(--bg-elev)); }
  .hline { stroke: var(--fc); stroke-width: 2; }
  .bface { fill: url(#nc-hatch); opacity: 0.4; stroke: none; pointer-events: none; }
  .bedge { stroke: var(--fc); stroke-width: 2.4; stroke-linecap: round; }
  .bedge.hid { stroke-dasharray: 4 4; stroke-width: 1.8; }
  .ax { font-size: 12px; fill: var(--text-muted); }
  .readout { margin: 0.2rem 0 0.4rem; font-size: 0.95rem; }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.6rem; }
  .pair.wide { grid-template-columns: minmax(0, 1fr); gap: 0.35rem; }
  .cap { font-size: 0.78rem; color: var(--text-muted); margin-bottom: 2px; }
  .chips { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 2px; }
  .chip { font-size: 0.72rem; font-variant-numeric: tabular-nums; text-align: center; padding: 2px 0; border-radius: 3px; border: 1px solid var(--c-grid); background: var(--bg-elev); white-space: nowrap; }
  .chips.b .chip { color: var(--c-value); }
  .chips.a .chip { color: var(--c-value); font-weight: 600; }
  .panel { margin-top: 0.4rem; }
  :global(html[data-lite='true']) .nc * { transition: none; animation: none; }
</style>
