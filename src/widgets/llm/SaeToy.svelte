<script lang="ts">
  // P10.G5: sparse autoencoders on the two-dimensional hidden layer of the toy model (sparsity 0.9, five equal features).
  // Ground truth is known, so recovery can be counted. Every cell of the grid is a separate trained autoencoder (precomputed).
  import { SIZES, LAMS, TRUE_W, POINTS, cell, pct, f2, unit } from './saeToyFns';

  let d = $state(5);
  let li = $state(4);
  const lam = $derived(LAMS[li]);
  const c = $derived(cell(d, lam));
  const SC = 100;
</script>

<div class="widget sa" data-testid="sa-root" data-d={d} data-lam={lam} data-rec={c.rec}>
  <p class="widget-title">Can a sparse autoencoder find the five features?</p>
  <p class="sim" data-testid="sa-note"><b>Trained in advance on this machine.</b> Hidden vectors of the toy model (sparsity 0.9, five equal features). One stored run per setting, trained on all inputs; the 300 dots shown are inputs with a feature on.</p>

  <div class="widget-row" role="group" aria-label="Number of latents">
    {#each SIZES as s (s)}
      <button type="button" class="btn btn-small" class:active={d === s} aria-pressed={d === s} data-testid={`sa-d-${s}`} onclick={() => (d = s)}>{s} latents</button>
    {/each}
  </div>

  <div class="sa-sl">
    <label for="sa-l"><span>Sparsity penalty</span><output for="sa-l" data-testid="sa-lam">{lam}</output></label>
    <input id="sa-l" type="range" min="0" max={LAMS.length - 1} step="1" value={li} oninput={(e) => { li = +(e.currentTarget as HTMLInputElement).value; }} data-testid="sa-slider" aria-valuetext={`penalty ${lam}`} />
  </div>

  <svg viewBox="-150 -150 300 300" class="plot" role="img" aria-label={`Hidden vectors of the toy model as dots, the five true feature directions as dashed lines and the ${d} decoder directions of the autoencoder as arrows. ${c.rec} of 5 true directions are matched.`} data-testid="sa-plot">
    <circle cx="0" cy="0" r={SC} class="ring" />
    {#each TRUE_W[0] as _, i (i)}
      <line x1="0" y1="0" x2={(TRUE_W[0][i] / 1.1) * 140} y2={(-TRUE_W[1][i] / 1.1) * 140} class="true" />
    {/each}
    {#each POINTS as p, i (i)}
      <circle cx={p[0] * SC} cy={-p[1] * SC} r="1.8" class="pt" />
    {/each}
    {#each c.dec.map(unit) as v, i (i)}
      <line x1="0" y1="0" x2={v[0] * 120} y2={-v[1] * 120} class="dec" />
      <circle cx={v[0] * 120} cy={-v[1] * 120} r="4.5" class="decd" />
    {/each}
  </svg>
  <p class="widget-hint">Blue dots: hidden vectors. Grey dashes: true feature directions. Pink arrows: decoder directions, one per latent.</p>

  <dl class="sa-read">
    <div><dt>True features matched</dt><dd data-testid="sa-rec">{c.rec} of 5</dd></div>
    <div><dt>Latents pointing at a true feature</dt><dd data-testid="sa-al">{c.al} of {d}</dd></div>
    <div><dt>Share of the signal not rebuilt</dt><dd data-testid="sa-mse">{pct(c.mse)}%</dd></div>
    <div><dt>Latents active per input</dt><dd data-testid="sa-l0">{f2(c.l0)}</dd></div>
    <div><dt>Latents that never fire</dt><dd data-testid="sa-dead">{c.dead}</dd></div>
  </dl>
  <p class="widget-hint">Matched: a decoder direction within about 14 degrees (cosine 0.97) of a true one. The data have 0.5 features on per input.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .sa-sl label { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.88rem; margin-top: 0.4rem; }
  .sa-sl output { font-family: var(--font-mono); font-size: 0.85rem; }
  .sa-sl input { width: 100%; margin: 0.3rem 0; }
  .plot { display: block; width: 100%; max-width: 18rem; margin: 0.3rem auto; }
  .ring { fill: none; stroke: var(--c-axis); stroke-dasharray: 4 4; }
  .true { stroke: var(--c-neutral); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .pt { fill: var(--c-value); opacity: 0.55; }
  .dec { stroke: var(--c-second); stroke-width: 2.5; stroke-linecap: round; }
  .decd { fill: var(--c-second); }
  .sa-read { display: grid; gap: 0.2rem; margin: 0.5rem 0 0; }
  .sa-read div { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.88rem; }
  .sa-read dt { margin: 0; }
  .sa-read dd { margin: 0; font-family: var(--font-mono); font-weight: 700; }
  :global(html[data-lite='true']) .sa * { transition: none; animation: none; }
</style>
