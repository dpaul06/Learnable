<script lang="ts">
  // P1.C10: how many passes are needed to get every derivative of a function with n inputs and m outputs.
  // Forward mode: one pass per input. Reverse mode: one pass per output. Central finite differences: two evaluations per input.
  import Slider from '../kit/Slider.svelte';
  import { SIZES, passes } from './autodiff';

  let ni = $state(9); // index into SIZES: 1,000,000 inputs
  let mi = $state(0); // 1 output
  const n = $derived(SIZES[ni]);
  const m = $derived(SIZES[mi]);
  const p = $derived(passes(n, m));
  const fmt = (v: number) => v.toLocaleString('en-US');

  const presets = [
    { key: 'net', name: 'A network loss', n: 1000000, m: 1, note: 'one million weights, one loss' },
    { key: 'few', name: 'Few inputs, many outputs', n: 3, m: 1000, note: 'three settings, a thousand results' },
    { key: 'sq', name: 'Same number of each', n: 1000, m: 1000, note: 'a thousand inputs, a thousand outputs' },
  ];
  function pick(a: number, b: number) { ni = SIZES.indexOf(a); mi = SIZES.indexOf(b); }

  // bar length on a log scale, so one passes and ten million passes both fit
  const bar = (v: number) => 2 + (98 * Math.log10(v)) / Math.log10(SIZES[SIZES.length - 1]);

  const status = $derived.by(() => {
    if (p.winner === 'reverse') return { state: 'reverse', cls: 'good', text: `Reverse mode needs fewer passes: ${fmt(m)} against ${fmt(n)}. There are fewer outputs than inputs, which is the usual situation when training a model. A reverse pass is a forward sweep plus a backward sweep, so for small n it is a close call; the advantage is clear when n is much larger than m.` };
    if (p.winner === 'forward') return { state: 'forward', cls: 'good', text: `Forward mode needs fewer passes: ${fmt(n)} against ${fmt(m)}. There are fewer inputs than outputs. For small m it is a close call; the advantage is clear when m is much larger than n.` };
    return { state: 'tie', cls: '', text: `A tie in the number of passes (${fmt(n)} each). Other costs then decide: for one input and one output, forward mode does not need to keep the history of values for a later sweep, while reverse mode has to keep the forward values.` };
  });
</script>

<div class="widget pc-widget" data-n={n} data-m={m} data-forward={p.forward} data-reverse={p.reverse} data-finite={p.finite} data-state={status.state}>
  <p class="widget-title">Passes needed for every derivative</p>
  <div class="widget-row" role="group" aria-label="Examples">
    {#each presets as ex (ex.key)}
      <button type="button" class="btn btn-small" class:active={n === ex.n && m === ex.m} aria-pressed={n === ex.n && m === ex.m} data-testid={`pc-p-${ex.key}`} title={ex.note} onclick={() => pick(ex.n, ex.m)}>{ex.name}</button>
    {/each}
  </div>
  <div class="widget-controls two">
    <Slider label="Number of inputs n" value={ni} min={0} max={SIZES.length - 1} step={1} digits={0} format={() => fmt(n)} oninput={(val) => (ni = Math.round(val))} />
    <Slider label="Number of outputs m" value={mi} min={0} max={SIZES.length - 1} step={1} digits={0} format={() => fmt(m)} oninput={(val) => (mi = Math.round(val))} />
  </div>

  <div class="pc-rows">
    <div class="pc-row" data-testid="pc-forward">
      <span class="pc-name">Forward mode: one pass per input</span>
      <span class="pc-bar"><i class="pc-fill fwd" style={`width:${bar(p.forward)}%`}></i></span>
      <b>{fmt(p.forward)}</b>
    </div>
    <div class="pc-row" data-testid="pc-reverse">
      <span class="pc-name">Reverse mode: one pass per output</span>
      <span class="pc-bar"><i class="pc-fill rev" style={`width:${bar(p.reverse)}%`}></i></span>
      <b>{fmt(p.reverse)}</b>
    </div>
    <div class="pc-row" data-testid="pc-finite">
      <span class="pc-name">Central finite differences: two evaluations per input</span>
      <span class="pc-bar"><i class="pc-fill fin" style={`width:${bar(p.finite)}%`}></i></span>
      <b>{fmt(p.finite)}</b>
    </div>
  </div>

  <p class={`status ${status.cls}`} data-testid="pc-status" data-state={status.state} aria-live="polite">{status.text}</p>
  <p class="widget-hint">Each pass of forward or reverse mode costs a small constant multiple of one evaluation of the function (the multiples are not identical for the two modes, so a close call can go either way). The bars use a log scale: every tenfold increase in the number of passes adds the same length, so a million passes and one pass can both be drawn. The rows count passes to get all n × m derivatives, the full Jacobian (P1.C7).</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .pc-rows { display: grid; gap: 0.6rem; margin-top: 0.9rem; }
  .pc-row { display: grid; grid-template-columns: 1fr auto; gap: 0.15rem 0.6rem; align-items: center; font-size: 0.88rem; }
  .pc-name { grid-column: 1 / -1; font-weight: 600; }
  .pc-bar { display: block; height: 14px; background: var(--bg-sunken); border-radius: 7px; overflow: hidden; }
  .pc-fill { display: block; height: 100%; border-radius: 7px; min-width: 4px; transition: width 0.25s; }
  .pc-fill.fwd { background: var(--c-value); }
  .pc-fill.rev { background: var(--c-second); }
  .pc-fill.fin { background: var(--c-neutral); }
  .pc-row b { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  :global(html[data-lite='true']) .pc-fill { transition: none; }
  @media (prefers-reduced-motion: reduce) { .pc-fill { transition: none; } }
</style>
