<script lang="ts">
  // P10.C7 signature widget: step through t tokens. Attention reads a growing KV cache (memory and work per
  // step grow with t); a recurrent scan updates a fixed-size state (constant memory and work per step).
  // All counters are computed from formulas (SsmFns.ts), toy sizes d = 64 and 128 channels. Nothing is
  // measured. The Play button is hidden in Lite Mode and with reduced motion, and no CSS animates.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { D_MODEL, EXPAND, NS, T_MAX, costs, crossovers, fmtInt } from './SsmFns';

  let t = $state(24);
  let n = $state(16);
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const c = $derived(costs(t, n));
  const x = $derived(crossovers(n));
  const canPlay = $derived(!lite && !reduced);

  const W = 320, X0 = 6, PITCH = 4.7, BAR = 15;
  const w = (units: number) => units * PITCH;
  const ticks = [8, 16, 24, 32, 40, 48, 56, 64];

  function stop() {
    playing = false;
    if (timer) { clearInterval(timer); timer = undefined; }
  }
  function setT(v: number) { t = Math.max(1, Math.min(T_MAX, v)); }
  function next() { stop(); setT(t + 1); }
  function back() { stop(); setT(t - 1); }
  function play() {
    if (playing) { stop(); return; }
    if (!canPlay) { t = T_MAX; return; }
    if (t >= T_MAX) t = 1;
    playing = true;
    timer = setInterval(() => { if (t >= T_MAX) stop(); else t = t + 1; }, 300);
  }
  onMount(() => {
    const read = () => {
      lite = document.documentElement.dataset.lite === 'true';
      reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (lite || reduced) stop();
    };
    read();
    window.addEventListener('lml-lite-change', read);
    return () => { stop(); window.removeEventListener('lml-lite-change', read); };
  });

  const summary = $derived(
    `After ${t} tokens. Attention cache: ${fmtInt(c.cache)} numbers, ${fmtInt(c.attnStep)} FLOPs for this step. ` +
      `Recurrent state: ${fmtInt(c.state)} numbers, ${fmtInt(c.ssmStep)} FLOPs for this step, whatever t is.`,
  );
</script>

<div class="ssm" data-testid="ssm-root" data-t={t} data-n={n} data-cache={c.cache} data-state={c.state} data-attn-step={c.attnStep} data-ssm-step={c.ssmStep} data-playing={playing}>
  <div class="title">State size <span class="sub">N per channel</span></div>
  <div class="row" role="group" aria-label="State size N">
    {#each NS as m}
      <button type="button" class="pill" aria-pressed={n === m} data-testid={`ssm-n-${m}`} onclick={() => { stop(); n = m; }}>{m}</button>
    {/each}
  </div>
  <div class="sliders">
    <Slider label="Tokens read so far, t" bind:value={t} min={1} max={T_MAX} step={1} digits={0} oninput={() => stop()} />
  </div>
  <div class="row nav">
    <button type="button" class="pill" aria-label="One token fewer" data-testid="ssm-back" onclick={back}>‹ −1</button>
    <button type="button" class="pill" aria-label="One token more" data-testid="ssm-next" onclick={next}>+1 ›</button>
    {#if canPlay}
      <button type="button" class="pill" data-testid="ssm-play" onclick={play}>{playing ? 'Pause' : 'Play'}</button>
    {/if}
  </div>

  <svg class="plot" viewBox="0 0 {W} 188" role="img" aria-label={summary} data-testid="ssm-plot">
    <text x={X0} y="11" class="t strong">Memory: 1 unit = 2·d numbers (K and V of a token)</text>
    <text x={X0} y="29" class="t dim">Attention: KV cache</text>
    <rect x={X0} y="33" width={w(c.cacheUnits)} height={BAR} class="bar attn" data-testid="ssm-bar-cache" />
    <text x={W - 4} y="29" class="t" text-anchor="end" data-testid="ssm-lab-cache">{c.cacheUnits} {c.cacheUnits === 1 ? "unit" : "units"}</text>
    <text x={X0} y="63" class="t dim">Recurrent: fixed state</text>
    <rect x={X0} y="67" width={w(c.stateUnits)} height={BAR} class="bar ssm" data-testid="ssm-bar-state" />
    <text x={W - 4} y="63" class="t" text-anchor="end" data-testid="ssm-lab-state">{c.stateUnits} {c.stateUnits === 1 ? "unit" : "units"}</text>

    <text x={X0} y="102" class="t strong">Work this step: 1 unit = 4·d FLOPs</text>
    <text x={X0} y="120" class="t dim">Attention: reads all t tokens</text>
    <rect x={X0} y="124" width={w(c.attnWorkUnits)} height={BAR} class="bar attn" data-testid="ssm-bar-attn-work" />
    <text x={W - 4} y="120" class="t" text-anchor="end" data-testid="ssm-lab-attn-work">{c.attnWorkUnits} {c.attnWorkUnits === 1 ? "unit" : "units"}</text>
    <text x={X0} y="154" class="t dim">Recurrent: updates the state</text>
    <rect x={X0} y="158" width={w(c.ssmWorkUnits)} height={BAR} class="bar ssm" data-testid="ssm-bar-ssm-work" />
    <text x={W - 4} y="154" class="t" text-anchor="end" data-testid="ssm-lab-ssm-work">{c.ssmWorkUnits} {c.ssmWorkUnits === 1 ? "unit" : "units"}</text>

    {#each ticks as k}
      <line x1={X0 + w(k)} y1="177" x2={X0 + w(k)} y2="181" class="axis" />
      {#if k % 16 === 0}
        <text x={X0 + w(k)} y="187" class="t dim" text-anchor="middle">{k}</text>
      {/if}
    {/each}
    <line x1={X0} y1="177" x2={X0 + w(T_MAX)} y2="177" class="axis" />
    <text x={X0} y="187" class="t dim">0</text>
  </svg>

  <dl class="stats">
    <div class="grp attn"><span class="gt">Attention, one layer (toy d = {D_MODEL})</span></div>
    <div class="st"><dt>Cache: 2·t·d</dt><dd data-testid="ssm-cache">{fmtInt(c.cache)} numbers</dd></div>
    <div class="st"><dt>This step: 4·t·d</dt><dd data-testid="ssm-attn-step">{fmtInt(c.attnStep)} FLOPs</dd></div>
    <div class="st"><dt>Total so far</dt><dd data-testid="ssm-attn-total">{fmtInt(c.attnTotal)} FLOPs</dd></div>
    <div class="grp ssm"><span class="gt">Recurrent layer ({EXPAND}·d = {EXPAND * D_MODEL} channels, N = {n})</span></div>
    <div class="st"><dt>State: D·N</dt><dd data-testid="ssm-state">{fmtInt(c.state)} numbers</dd></div>
    <div class="st"><dt>This step: about 5·D·N</dt><dd data-testid="ssm-ssm-step">{fmtInt(c.ssmStep)} FLOPs</dd></div>
    <div class="st"><dt>Total so far</dt><dd data-testid="ssm-ssm-total">{fmtInt(c.ssmTotal)} FLOPs</dd></div>
  </dl>
  <p class="note" data-testid="ssm-note">
    {#if t <= n}
      The state holds {c.stateUnits} tokens' worth of numbers, so up to t = {n} the cache is no larger than the state.
    {:else}
      The cache is already larger than the state (it passed it at t = {x.mem}), and it keeps growing.
    {/if}
    {#if t < x.work}
      One recurrent step costs {c.ssmWorkUnits} units, so up to t = {x.work - 1} an attention step costs no more.
    {:else}
      An attention step now costs more than a recurrent step (from t = {x.work}).
    {/if}
    Counts are per layer, without projections, discretisation and MLP. Key sharing (P10.C3) moves the crossovers to larger t.
  </p>
</div>

<style>
  .ssm { max-width: 32rem; margin-inline: auto; }
  .ssm button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .title { margin: 0.6rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .nav { margin-top: 0.3rem; }
  .sliders { display: grid; gap: 0.4rem; margin-top: 0.5rem; }
  .pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.9rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .plot { display: block; width: 100%; height: auto; margin-top: 0.5rem; }
  .t { font: 9.5px var(--font-mono, monospace); fill: var(--text); font-variant-numeric: tabular-nums; }
  .t.dim { fill: var(--text-muted); }
  .t.strong { font-weight: 700; }
  .axis { stroke: var(--c-axis); stroke-width: 1; }
  .bar.attn { fill: var(--c-value); }
  .bar.ssm { fill: var(--c-second); }
  .stats { display: grid; gap: 0.1rem; margin: 0.4rem 0; }
  .grp { margin-top: 0.3rem; }
  .gt { font-size: 0.82rem; font-weight: 700; padding-left: 0.4rem; border-left: 4px solid var(--c-value); }
  .grp.ssm .gt { border-left-color: var(--c-second); }
  .st { display: flex; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--border); padding: 0.15rem 0; }
  dt { font-size: 0.82rem; }
  dd { margin: 0; font: 0.82rem var(--font-mono); font-variant-numeric: tabular-nums; text-align: right; }
  .note { margin: 0.3rem 0 0; font-size: 0.8rem; color: var(--text-muted); overflow-wrap: anywhere; }
  :global(html[data-lite='true']) .ssm * { transition: none; animation: none; }
</style>
