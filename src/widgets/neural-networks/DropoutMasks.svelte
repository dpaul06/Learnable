<script lang="ts">
  // P4.17 signature visual: a small network where every training step draws a fresh dropout mask.
  // p is the DROP probability (PyTorch's nn.Dropout(p)); a unit is kept with probability 1 - p, and kept outputs are scaled by 1/(1 - p).
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { HIDDEN, MAX_STEPS, A_VALUE, keptMask, scaleFor, averages } from './dropoutFns';

  let p = $state(0.5);
  let step = $state(1);
  let evalMode = $state(false);
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  const animOK = $derived(!lite && !reduced);

  const mask = $derived(evalMode ? Array<boolean>(HIDDEN).fill(true) : keptMask(step, p));
  const kept = $derived(mask.filter(Boolean).length);
  const scale = $derived(evalMode ? 1 : scaleFor(p));
  const avg = $derived(averages(step, p));
  const sentNow = $derived(mask[0] ? A_VALUE * scale : 0);

  // Layout (viewBox 340 x 296): input column, two hidden columns of 8 units, output column.
  const XS = [36, 130, 222, 306];
  const hy = (i: number) => 44 + 30 * i;
  const inY = [89, 129, 169, 209];
  const outY = [129, 169];
  const R = 10;
  type Edge = { x1: number; y1: number; x2: number; y2: number };
  const edges = $derived.by(() => {
    const out: Edge[] = [];
    const k1 = mask.slice(0, 8);
    const k2 = mask.slice(8);
    for (const y1 of inY) k1.forEach((k, j) => k && out.push({ x1: XS[0] + R, y1, x2: XS[1] - R, y2: hy(j) }));
    k1.forEach((a, i) => a && k2.forEach((b, j) => b && out.push({ x1: XS[1] + R, y1: hy(i), x2: XS[2] - R, y2: hy(j) })));
    k2.forEach((k, i) => k && outY.forEach((y2) => out.push({ x1: XS[2] + R, y1: hy(i), x2: XS[3] - R, y2 })));
    return out;
  });

  function stop() { clearInterval(timer); playing = false; }
  function next() { if (step < MAX_STEPS) step += 1; else stop(); }
  function toggleEval() { stop(); evalMode = !evalMode; }
  function togglePlay() {
    if (playing) return stop();
    if (!animOK || evalMode) return;
    playing = true;
    timer = setInterval(next, 700);
  }
  function jump() { stop(); step = Math.min(MAX_STEPS, step + 100); }
  function reset() { stop(); step = 1; }

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => { window.removeEventListener('lml-lite-change', readLite); clearInterval(timer); };
  });

  const ariaNet = $derived(
    evalMode
      ? 'A network with 4 inputs, two hidden layers of 8 units and 2 outputs, in evaluation mode: all 16 hidden units are used and nothing is scaled.'
      : `A network with 4 inputs, two hidden layers of 8 units and 2 outputs. Training step ${step}, drop probability ${fmt(p, 2)}: ${kept} of 16 hidden units are kept and their outputs are multiplied by ${fmt(scale, 2)}.`,
  );
</script>

<div class="widget dm" data-testid="dm-root" data-step={step} data-p={p} data-eval={evalMode} data-kept={kept} data-lite={lite} data-playing={playing}>
  <svg viewBox="0 0 340 296" width="100%" role="img" aria-label={ariaNet}>
    {#each ['input', 'hidden 1', 'hidden 2', 'output'] as h, i (h)}
      <text class="hd" x={XS[i]} y="16" text-anchor="middle">{h}</text>
    {/each}
    {#each edges as e}
      <line class="edge" x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} />
    {/each}
    {#each inY as y}
      <rect class="inp" x={XS[0] - R} y={y - R} width={2 * R} height={2 * R} rx="4" />
    {/each}
    {#each outY as y}
      <rect class="inp" x={XS[3] - R} y={y - R} width={2 * R} height={2 * R} rx="4" />
    {/each}
    {#each mask as k, u (u)}
      {@const cx = XS[u < 8 ? 1 : 2]}
      {@const cy = hy(u % 8)}
      {#if k}
        <circle class="kept" cx={cx} cy={cy} r={R} />
      {:else}
        <circle class="drop" cx={cx} cy={cy} r={R} />
        <line class="cross" x1={cx - 6} y1={cy - 6} x2={cx + 6} y2={cy + 6} />
        <line class="cross" x1={cx - 6} y1={cy + 6} x2={cx + 6} y2={cy - 6} />
      {/if}
    {/each}
    <circle class="ringA" cx={XS[1]} cy={hy(0)} r={R + 4} />
    <text class="tagA" x={XS[1] - R - 8} y={hy(0) - 10} text-anchor="end">A</text>
    <text class="ft" x={XS[1]} y="284" text-anchor="middle">{evalMode ? 'all, ×1' : `kept × ${fmt(scale, 2)}`}</text>
    <text class="ft" x={XS[2]} y="284" text-anchor="middle">{evalMode ? 'all, ×1' : `kept × ${fmt(scale, 2)}`}</text>
  </svg>

  <p class="key">
    <span class="k"><svg width="22" height="22" aria-hidden="true"><circle class="kept" cx="11" cy="11" r="8" /></svg> kept unit</span>
    <span class="k"><svg width="22" height="22" aria-hidden="true"><circle class="drop" cx="11" cy="11" r="8" /><line class="cross" x1="6" y1="6" x2="16" y2="16" /><line class="cross" x1="6" y1="16" x2="16" y2="6" /></svg> dropped unit (crossed, dashed, no edges)</span>
  </p>

  <div class="reads" aria-live={playing ? 'off' : 'polite'}>
    {#if evalMode}
      <p data-testid="dm-kept"><b>Evaluation mode.</b> All {HIDDEN} hidden units are used and nothing is scaled, so unit A (output {A_VALUE}) sends exactly {A_VALUE}.</p>
    {:else}
      <p data-testid="dm-kept"><b>Step {step}:</b> {kept} of {HIDDEN} hidden units kept, {HIDDEN - kept} dropped.</p>
      <p data-testid="dm-avg">Average over all {step} step{step === 1 ? '' : 's'}: {fmt(avg.keptFraction, 3)} of the units kept. Keep probability 1 − p = {fmt(1 - p, 2)}.</p>
      <p data-testid="dm-sent">Unit A (output {A_VALUE}) sent <b>{fmt(sentNow, 2)}</b> this step. Average so far: <b>{fmt(avg.sentA, 2)}</b>. The unscaled output is {A_VALUE}.</p>
    {/if}
  </div>

  <div class="grid">
    <Slider label="Drop probability p" bind:value={p} min={0} max={0.9} step={0.05} digits={2} />
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small btn-primary" data-testid="dm-step" onclick={() => { stop(); next(); }} disabled={evalMode || step >= MAX_STEPS}>Next step</button>
    {#if animOK}
      <button type="button" class="btn btn-small tog" data-testid="dm-play" aria-pressed={playing} onclick={togglePlay} disabled={evalMode}>{playing ? 'Pause' : 'Play'}</button>
    {/if}
    <button type="button" class="btn btn-small" data-testid="dm-100" onclick={jump} disabled={evalMode || step >= MAX_STEPS}>+100 steps</button>
    <button type="button" class="btn btn-small" data-testid="dm-reset" onclick={reset}>Back to step 1</button>
    <button type="button" class="btn btn-small tog" data-testid="dm-eval" aria-pressed={evalMode} onclick={toggleEval}>Evaluation mode</button>
  </div>
  <p class="widget-hint">The masks are made-up but seeded: the same step always gives the same mask, and a larger p only drops more of the same units. Unit A is a made-up unit whose output would be {A_VALUE}.{#if !animOK} Lite Mode or reduced motion is on, so there is no Play button: press Next step.{/if}</p>
</div>

<style>
  .dm svg { display: block; max-width: 420px; margin: 0 auto; font-family: var(--font-sans); }
  .hd { fill: var(--text-muted); font-size: 11.5px; }
  .ft { fill: var(--text); font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .edge { stroke: var(--c-value); stroke-width: 1; opacity: 0.3; }
  .inp { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 2; }
  .kept { fill: var(--c-value); stroke: var(--c-value); stroke-width: 2; }
  .drop { fill: var(--bg-sunken); stroke: var(--c-neutral); stroke-width: 2; stroke-dasharray: 4 3; }
  .cross { stroke: var(--c-neutral); stroke-width: 2; stroke-linecap: round; }
  .ringA { fill: none; stroke: var(--text); stroke-width: 1.5; }
  .tagA { fill: var(--text); font-size: 12px; font-weight: 700; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; }
  .key { display: flex; flex-wrap: wrap; gap: 0.1rem 1rem; margin: 0.3rem 0; font-size: 0.8rem; color: var(--text-muted); }
  .k { display: inline-flex; align-items: center; gap: 0.35rem; }
  .reads p { margin: 0.2rem 0; font-size: 0.9rem; font-variant-numeric: tabular-nums; }
  .grid { margin: 0.5rem 0; }
  .tog[aria-pressed='true'] { background: var(--accent-soft); border-color: var(--accent); font-weight: 700; }
</style>
