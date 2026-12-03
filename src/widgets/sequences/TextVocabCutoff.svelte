<script lang="ts">
  // P6.1 second widget: rank-frequency of the words of a real book on log-log axes (Zipf's law) and a cut-off slider.
  // Words seen fewer than m times in the training text are left out of the vocabulary and become <unk>. The readouts
  // show the vocabulary size, how much of the training text stays words, and the <unk> rate on text the vocabulary
  // was not built from. Counts are those of Alice's Adventures in Wonderland (see textVocabFns.ts).
  import Slider from '../kit/Slider.svelte';
  import { TRAIN, TYPES, ZIPF_C, MAX_MIN, N_TRAIN, N_TEST, cut } from './textVocabFns';

  let m = $state(2);
  let guide = $state(true);
  const c = $derived(cut(m));
  const pct = (x: number) => (x * 100).toFixed(1) + '%';
  const num = (n: number) => n.toLocaleString('en-US');

  const W = 320, H = 210, L = 38, R = 10, Tp = 10, B = 34;
  const x0 = Math.log10(1), x1 = Math.log10(TYPES);
  const y0 = Math.log10(1), y1 = Math.log10(TRAIN[0]);
  const px = (rank: number) => L + ((Math.log10(rank) - x0) / (x1 - x0)) * (W - L - R);
  const py = (count: number) => H - B - ((Math.log10(count) - y0) / (y1 - y0)) * (H - B - Tp);
  const line = TRAIN.map((n, i) => `${i ? 'L' : 'M'}${px(i + 1).toFixed(1)} ${py(n).toFixed(1)}`).join('');
  const zipf = Array.from({ length: 60 }, (_, k) => {
    const r = Math.pow(TYPES, k / 59);
    return `${k ? 'L' : 'M'}${px(r).toFixed(1)} ${py(ZIPF_C / r).toFixed(1)}`;
  }).join('');
  const ticks = [1, 10, 100, 1000];
  const xCut = $derived(px(Math.max(c.V, 1)));
  const yCut = $derived(py(m));
</script>

<div class="widget vc" data-testid="vc-root" data-m={m} data-v={c.V} data-covered={c.covered} data-unknew={c.unkNew} data-guide={guide}>
  <Slider label="Keep words seen at least" bind:value={m} min={1} max={MAX_MIN} step={1} digits={0} format={(v) => `${v} time${v === 1 ? '' : 's'}`} />
  <svg viewBox={`0 0 ${W} ${H}`} class="pl" role="img" aria-label={`Log-log plot of word count against rank for ${TYPES} word types. With the cut-off at ${m}, the ${c.V} most frequent types are kept.`}>
    <rect class="kept" x={L} y={Tp} width={Math.max(xCut - L, 0)} height={H - B - Tp} />
    {#each ticks as t (t)}
      <line class="grid" x1={px(t)} y1={Tp} x2={px(t)} y2={H - B} />
      <line class="grid" x1={L} y1={py(t)} x2={W - R} y2={py(t)} />
      <text class="tk" x={px(t)} y={H - B + 13} text-anchor="middle">{t}</text>
      <text class="tk" x={L - 4} y={py(t) + 4} text-anchor="end">{t}</text>
    {/each}
    <rect class="frame" x={L} y={Tp} width={W - L - R} height={H - B - Tp} />
    {#if guide}<path class="zipf" d={zipf} />{/if}
    <path class="data" d={line} />
    <line class="cutv" x1={xCut} y1={Tp} x2={xCut} y2={H - B} />
    <line class="cuth" x1={L} y1={yCut} x2={W - R} y2={yCut} />
    <text class="ax" x={(L + W - R) / 2} y={H - 4} text-anchor="middle">rank of the word (1 = most frequent)</text>
    <text class="ax" x="9" y={(Tp + H - B) / 2} text-anchor="middle" transform={`rotate(-90 9 ${(Tp + H - B) / 2})`}>times it occurs</text>
  </svg>
  <div class="widget-row">
    <button type="button" class="btn btn-small" class:active={guide} aria-pressed={guide} data-testid="vc-guide" onclick={() => (guide = !guide)}>Zipf guide: count = {ZIPF_C} / rank</button>
  </div>
  <p class="widget-hint">Solid line: word counts, most frequent first. Shaded: words kept. Solid vertical bar: the cut-off rank; dotted line: the cut-off count.</p>
  <ul class="read" data-testid="vc-read">
    <li>Words kept: <b data-testid="vc-v">{num(c.V)}</b> of {num(TYPES)}. With <code>&lt;pad&gt;</code> and <code>&lt;unk&gt;</code>, one-hot rows have <b>{num(c.V + 2)}</b> numbers.</li>
    <li>Training text ({num(N_TRAIN)} tokens) that stays words: <b data-testid="vc-cov">{pct(c.covered)}</b>; the other <b>{pct(c.unkTrain)}</b> becomes <code>&lt;unk&gt;</code>.</li>
    <li>New text ({num(N_TEST)} tokens, not used to build the vocabulary): <b data-testid="vc-new">{pct(c.unkNew)}</b> becomes <code>&lt;unk&gt;</code>.</li>
  </ul>
</div>

<style>
  .vc .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .pl { display: block; width: 100%; max-width: 480px; height: auto; margin: 0.3rem auto; }
  .kept { fill: var(--accent-soft); }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .frame { fill: none; stroke: var(--c-neutral); stroke-width: 1; }
  .data { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .zipf { fill: none; stroke: var(--c-second); stroke-width: 2; stroke-dasharray: 6 4; }
  .cutv { stroke: var(--text); stroke-width: 2; }
  .cuth { stroke: var(--text); stroke-width: 1.5; stroke-dasharray: 2 3; }
  .tk { font-size: 10px; fill: var(--text-muted); }
  .ax { font-size: 10.5px; fill: var(--text-muted); }
  .read { margin: 0.2rem 0 0; padding-left: 1.1rem; font-size: 0.9rem; }
  .read li { margin: 0.2rem 0; }
  :global(html[data-lite='true']) .vc * { transition: none; animation: none; }
</style>
