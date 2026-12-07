<script lang="ts">
  // P8.10 signature widget: pre-generated samples of a small class-conditional diffusion model on the 8x8 digits, at six
  // guidance scales. Pick a digit, move the scale; the same twelve noise seeds are used at every scale, so you see each
  // sample change. Measured readouts (a digit classifier's agreement, the mean pairwise pixel distance) come from 200 samples.
  import { SCALES, NSHOW, NMEAS, N_CLASSES, samplePixels, measure, measureAll, realDiversity, realDiversityAll } from './guidanceFns';

  const digits = Array.from({ length: N_CLASSES }, (_, i) => i);
  const idx8 = Array.from({ length: 8 }, (_, i) => i);
  const ks = Array.from({ length: NSHOW }, (_, i) => i);

  let cls = $state(3);
  let si = $state(1);

  const s = $derived(SCALES[si]);
  const imgs = $derived(ks.map((k) => samplePixels(cls, si, k)));
  const m = $derived(measure(cls, si));
  const all = $derived(measureAll(si));
  const real = $derived(realDiversity(cls));
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const f2 = (v: number) => v.toFixed(2);
  const what = $derived(
    s === 0 ? 'the label is ignored (the unconditional model)' : s === 1 ? 'the plain conditional model, no extra guidance' : 'guided: the label’s effect is stretched by the factor s',
  );
  const sum = $derived(imgs.reduce((t, p) => t + p.reduce((u, v) => u + v, 0), 0));
</script>

{#snippet img(p: number[])}
  <svg viewBox="0 0 8 8" class="pic" aria-hidden="true">
    {#each idx8 as rr (rr)}{#each idx8 as c (c)}
      <rect x={c} y={rr} width="1.02" height="1.02" class="px" style={`--a:${(p[rr * 8 + c] / 255).toFixed(3)}`} />
    {/each}{/each}
  </svg>
{/snippet}

<div class="widget gg" data-testid="gg-root" data-class={cls} data-si={si} data-scale={s} data-sum={sum}
  data-agree={m.agree} data-div={m.div} role="group" aria-label="Guidance scale and class-conditional samples">
  <div class="row" role="group" aria-label="Digit to ask for">
    <span class="lab">Ask for digit</span>
    <div class="digs">
      {#each digits as d (d)}
        <button type="button" class="dbtn" aria-pressed={cls === d} data-testid={`gg-class-${d}`} onclick={() => (cls = d)}>{d}</button>
      {/each}
    </div>
  </div>

  <div class="tsl">
    <label for="gg-s"><span>Guidance scale <i>s</i></span><output for="gg-s" data-testid="gg-s-out">s = {s}</output></label>
    <input id="gg-s" type="range" min="0" max={SCALES.length - 1} step="1" bind:value={si} aria-valuetext={`s = ${s}: ${what}`} data-testid="gg-s" />
    <div class="ticks" aria-hidden="true">{#each SCALES as v, i (i)}<span class:on={i === si}>{v}</span>{/each}</div>
  </div>
  <p class="widget-hint" data-testid="gg-what">s = {s}: {what}.</p>

  <div class="grid" data-testid="gg-grid" role="img"
    aria-label={`Twelve samples asked to be a ${cls} at guidance scale ${s}. Same twelve noise seeds at every scale.`}>
    {#each imgs as p, i (i)}<div class="cell">{@render img(p)}</div>{/each}
  </div>
  <p class="widget-hint">First {NSHOW} of {NMEAS} samples, in seed order, none picked. Same noise at every scale.</p>

  <dl class="read" role="status" data-testid="gg-readout">
    <div><dt>A digit classifier says “{cls}”</dt><dd data-testid="gg-agree">{pct(m.agree)}</dd></div>
    <div><dt>Mean probability it gives “{cls}”</dt><dd>{f2(m.conf)}</dd></div>
    <div><dt>Diversity (real {cls}s: {f2(real)})</dt><dd data-testid="gg-div">{f2(m.div)}</dd></div>
  </dl>
  <p class="widget-hint">All ten digits at s = {s}: agree {pct(all.agree)}, diversity {f2(all.div)} (real digits: {f2(realDiversityAll)}). Measured on {NMEAS} samples per digit.</p>

  <table class="tab" data-testid="gg-table">
    <caption>Digit {cls}: all six scales</caption>
    <thead><tr><th scope="col">s</th><th scope="col">Agree</th><th scope="col">Diversity</th></tr></thead>
    <tbody>
      {#each SCALES as v, i (i)}
        {@const r = measure(cls, i)}
        <tr class:cur={i === si} aria-current={i === si ? 'true' : undefined}><th scope="row">{v}</th><td>{pct(r.agree)}</td><td>{f2(r.div)}</td></tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .gg { max-width: 480px; margin-left: auto; margin-right: auto; }
  .row { margin-bottom: 0.4rem; }
  .lab { display: block; font-size: 0.9rem; font-weight: 600; margin-bottom: 0.2rem; }
  .digs { display: grid; grid-template-columns: repeat(10, 1fr); gap: 3px; }
  .dbtn { min-height: 40px; min-width: 0; padding: 0; font: inherit; font-weight: 700; border: 1px solid var(--border, #888); border-radius: 6px; background: var(--bg-elev); color: var(--text); cursor: pointer; }
  .dbtn[aria-pressed='true'] { background: var(--accent); color: var(--bg-elev); border-color: var(--accent); }
  .dbtn:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  .tsl label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .tsl output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 700; color: var(--accent); }
  .tsl input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .ticks { display: flex; justify-content: space-between; font-size: 0.75rem; color: var(--text-muted); font-variant-numeric: tabular-nums; padding: 0 6px; }
  .ticks .on { color: var(--accent); font-weight: 800; }
  .grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; margin: 0.4rem 0; }
  .cell { aspect-ratio: 1; }
  .pic { display: block; width: 100%; height: auto; border: 1px solid color-mix(in srgb, var(--text-muted) 60%, transparent); }
  .px { fill: color-mix(in srgb, var(--text) calc(var(--a) * 100%), var(--bg-elev)); }
  .read { margin: 0.4rem 0; display: grid; gap: 0.15rem; }
  .read div { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; }
  .read dt { min-width: 0; }
  .read dd { margin: 0; font-family: var(--font-mono); font-weight: 700; font-variant-numeric: tabular-nums; color: var(--accent); }
  .tab { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin: 0.4rem 0; font-variant-numeric: tabular-nums; }
  .tab caption { text-align: left; font-weight: 600; padding-bottom: 0.2rem; }
  .tab th, .tab td { padding: 0.15rem 0.5rem; text-align: right; border-bottom: 1px solid color-mix(in srgb, var(--text-muted) 40%, transparent); }
  .tab thead th { font-weight: 600; color: var(--text-muted); }
  .tab tbody th { font-weight: 600; }
  .tab tr.cur th, .tab tr.cur td { font-weight: 800; color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); }
  :global(html[data-lite='true']) .gg * { transition: none; animation: none; }
</style>
