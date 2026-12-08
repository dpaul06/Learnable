<script lang="ts">
  // P10.C6: the schedule of ring attention. N hosts, host i holds query block i. At step t it holds key/value block
  // (i - t) mod N, computes attention of its queries with it, and passes the block to host i + 1.
  // A schedule diagram only: no numbers of a model, no animation.
  import Slider from '../kit/Slider.svelte';
  import { ringBlock, ringCell, ringWork, CHIPS, minBlock } from './LongCtxFns';

  let n = $state(4);
  let step = $state(0);
  let causal = $state(true);
  let chip = $state('nvlink');

  const spec = $derived(CHIPS.find((c) => c.id === chip) ?? CHIPS[0]);
  const stepc = $derived(Math.min(step, n - 1));
  const hosts = $derived(Array.from({ length: n }, (_, i) => i));
  const computed = $derived(hosts.reduce((a, i) => a + hosts.filter((j) => ['done', 'now'].includes(ringCell(i, j, stepc, n, causal))).length, 0));
  const total = $derived(hosts.reduce((a, i) => a + ringWork(i, n, causal), 0));
  const needNow = $derived(hosts.map((i) => ringBlock(i, stepc, n)));
  const CS = 40, X0 = 64, Y0 = 30;
  const label = (c: string) => (c === 'masked' ? '·' : c === 'later' ? '' : c === 'now' ? '▶' : '✓');
  const summary = $derived(
    `${n} hosts, step ${stepc + 1} of ${n}. ` + hosts.map((i) => `Host ${i + 1} holds key and value block ${needNow[i] + 1}`).join('; ') + `. ${computed} of ${total} block products done.`,
  );
</script>

<div class="rg" data-testid="rg-root" data-n={n} data-step={stepc} data-causal={causal} data-done={computed} data-total={total} data-holding={needNow.join(',')}>
  <div class="title">Hosts in the ring</div>
  <div class="row">
    {#each [3, 4, 6] as k}
      <button type="button" class="pill" aria-pressed={n === k} data-testid={`rg-n-${k}`} onclick={() => { n = k; step = Math.min(step, k - 1); }}>{k}</button>
    {/each}
    <button type="button" class="pill wide" aria-pressed={causal} data-testid="rg-causal" onclick={() => (causal = !causal)}>Causal mask: {causal ? 'on' : 'off'}</button>
  </div>
  <div class="sliders">
    <Slider label="Step" bind:value={step} min={0} max={n - 1} step={1} digits={0} format={(v) => `${Math.min(v, n - 1) + 1} of ${n}`} />
  </div>
  <svg class="plot" viewBox="0 0 320 {Y0 + n * CS + 34}" role="img" aria-label={summary} data-testid="rg-plot">
    <text x={X0} y="12" class="t dim">key and value block j</text>
    {#each hosts as j}
      <text x={X0 + j * CS + CS / 2} y="26" class="t" text-anchor="middle">{j + 1}</text>
    {/each}
    {#each hosts as i}
      <text x="0" y={Y0 + i * CS + CS / 2 + 3} class="t">host {i + 1}</text>
      {#each hosts as j}
        {@const c = ringCell(i, j, stepc, n, causal)}
        <g data-testid={`rg-cell-${i}-${j}`} data-state={c}>
          <rect x={X0 + j * CS + 1} y={Y0 + i * CS + 1} width={CS - 2} height={CS - 2} rx="3" class={`cell ${c}`} />
          <text x={X0 + j * CS + CS / 2} y={Y0 + i * CS + CS / 2 + 4} text-anchor="middle" class={c === 'now' ? 't onfill' : 't'}>{label(c)}</text>
        </g>
      {/each}
    {/each}
    <text x="0" y={Y0 + n * CS + 14} class="t dim">▶ computed in this step, ✓ earlier,</text>
    <text x="0" y={Y0 + n * CS + 27} class="t dim">· skipped by the causal mask</text>
  </svg>
  <p class="nowline" data-testid="rg-now" aria-live="polite">Step {stepc + 1} of {n}: blocks held by hosts 1 to {n}: {needNow.map((b) => b + 1).join(', ')}. <span data-testid="rg-count">{computed} of {total}</span> block products done. Work per host: <span data-testid="rg-min">{Math.min(...hosts.map((i) => ringWork(i, n, causal)))}</span> to <span data-testid="rg-max">{Math.max(...hosts.map((i) => ringWork(i, n, causal)))}</span> blocks.</p>
  <div class="title">When the transfer hides behind the arithmetic <span class="sub">(the paper's condition: block length ≥ F / BW)</span></div>
  <div class="row">
    {#each CHIPS as c}
      <button type="button" class="pill wide" aria-pressed={chip === c.id} data-testid={`rg-chip-${c.id}`} onclick={() => (chip = c.id)}>{c.name}</button>
    {/each}
  </div>
  <p class="note" data-testid="rg-chipnote">{spec.name}: F = {spec.tflops} TFLOPs, B = {spec.gbs} GB/s (values of the paper's Table 2). F / B = {Math.round(minBlock(spec.tflops, spec.gbs)).toLocaleString('en-US')} (the table prints {spec.id === 'nvlink' ? '1.0K' : '24.5K'}; {spec.gbs} GB/s is one way), so each host needs blocks of at least about that many tokens.</p>
</div>

<style>
  .rg { max-width: 32rem; margin-inline: auto; }
  .rg button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .title { margin: 0.5rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .title:first-child { margin-top: 0.2rem; }
  .sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .sliders { display: grid; gap: 0.4rem; margin-top: 0.5rem; }
  .pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.9rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .pill.wide { font-size: 0.82rem; }
  .pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .plot { display: block; width: 100%; height: auto; margin-top: 0.5rem; }
  .t { font: 11px var(--font-mono, monospace); fill: var(--text); }
  .t.dim { fill: var(--text-muted); font-size: 10px; }
  .t.onfill { fill: var(--bg); font-weight: 700; }
  .cell { stroke: var(--c-axis); stroke-width: 1; fill: none; }
  .cell.now { fill: var(--c-value); stroke: var(--c-value); }
  .cell.done { fill: color-mix(in srgb, var(--c-value) 22%, var(--bg)); stroke: var(--c-value); }
  .cell.masked { fill: color-mix(in srgb, var(--c-neutral) 18%, var(--bg)); stroke-dasharray: 3 2; }
  .nowline { margin: 0.3rem 0; font-size: 0.82rem; }
  .stats { display: grid; grid-template-columns: 1fr; gap: 0.1rem; margin: 0.3rem 0; }
  .st { display: flex; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--border); padding: 0.15rem 0; }
  dt { font-size: 0.82rem; }
  dd { margin: 0; font: 0.82rem var(--font-mono); font-variant-numeric: tabular-nums; text-align: right; }
  .note { margin: 0.3rem 0 0; font-size: 0.8rem; color: var(--text-muted); overflow-wrap: anywhere; }
  :global(html[data-lite='true']) .rg * { transition: none; animation: none; }
</style>
