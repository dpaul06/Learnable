<script lang="ts">
  // P5.17 signature widget: the P4.10 digits network (64-32-10) attacked in the browser. Pick a test digit, move epsilon, and
  // see the picture, the perturbation (the sign of the input gradient, orange; or a fixed pattern of random signs), the
  // perturbed picture and the ten probabilities before and after. Everything is computed here by backpropagation to the pixels.
  import data from './adversarialDigits.json';
  import { decode, logits, softmax, argmax, inputGrad, signOf, perturb, randomSigns, flipEps } from './adversarialFns';

  type Img = { digit: number; test: number; pixels: string };
  const images = data.images as Img[];
  let digit = $state(2);
  let variant = $state(0);
  let eps = $state(0.1);
  let mode = $state<'fgsm' | 'random'>('fgsm');

  const img = $derived(images.filter((d) => d.digit === digit)[variant % 3]);
  const x = $derived(decode(img.pixels));
  const g = $derived(inputGrad(x, img.digit));
  const dir = $derived(mode === 'fgsm' ? g.map(signOf) : randomSigns(img.test + 1));
  const xa = $derived(perturb(x, dir, eps));
  const delta = $derived(xa.map((v, i) => v - x[i]));
  const p0 = $derived(softmax(logits(x)));
  const p1 = $derived(softmax(logits(xa)));
  const c0 = $derived(argmax(p0));
  const c1 = $derived(argmax(p1));
  const flipped = $derived(c1 !== img.digit);
  const flipAt = $derived(flipEps(x, dir, img.digit));
  const changed = $derived(delta.filter((d) => Math.abs(d) > 1e-9).length);
  const margin = (z: number[], t: number) => z[t] - Math.max(...z.filter((_, k) => k !== t));
  const m0 = $derived(margin(logits(x), img.digit));
  const m1 = $derived(margin(logits(xa), img.digit));
  const maxD = $derived(Math.max(1e-9, ...delta.map(Math.abs)));

  const pct = (v: number) => (v >= 0.9995 ? '100' : (v * 100).toFixed(1)) + '%';
  const fmt2 = (v: number) => v.toFixed(2);
  const cell = 13;
  const idx = Array.from({ length: 8 }, (_, i) => i);
  const digits = Array.from({ length: 10 }, (_, i) => i);

  const summary = $derived(
    `Digit ${img.digit}. Epsilon ${eps.toFixed(2)}, ${mode === 'fgsm' ? 'worst-case signs' : 'random signs'}. Before: predicted ${c0} with probability ${pct(p0[c0])}. After: predicted ${c1} with probability ${pct(p1[c1])}${flipped ? ', so the prediction changed' : ', so the prediction did not change'}.`,
  );
</script>

<div class="widget aef" data-testid="aef-root" data-eps={eps} data-mode={mode} data-digit={digit} data-pred0={c0} data-pred1={c1}
  data-flipped={flipped} data-flip-at={flipAt ?? ''} data-p0={JSON.stringify(p0.map((v) => Math.round(v * 1e6) / 1e6))}
  data-p1={JSON.stringify(p1.map((v) => Math.round(v * 1e6) / 1e6))} data-changed={changed} data-test={img.test} role="group" aria-label="Epsilon slider">
  <div class="widget-row" role="group" aria-label="Choose a test digit">
    <span class="lab">Digit</span>
    {#each digits as d (d)}
      <button type="button" class="btn btn-small dbtn" class:active={digit === d} aria-pressed={digit === d} data-testid={`aef-digit-${d}`}
        onclick={() => { digit = d; variant = 0; }}>{d}</button>
    {/each}
    <button type="button" class="btn btn-small" data-testid="aef-other" onclick={() => (variant = (variant + 1) % 3)}>Another {digit} ({variant % 3 + 1} of 3)</button>
  </div>
  <div class="widget-row" role="group" aria-label="Perturbation direction">
    <button type="button" class="btn btn-small" class:active={mode === 'fgsm'} aria-pressed={mode === 'fgsm'} data-testid="aef-fgsm" onclick={() => (mode = 'fgsm')}>Worst-case signs (FGSM)</button>
    <button type="button" class="btn btn-small" class:active={mode === 'random'} aria-pressed={mode === 'random'} data-testid="aef-random" onclick={() => (mode = 'random')}>Random signs</button>
  </div>

  <div class="eps">
    <label for="aef-eps"><span>Budget ε (pixel scale 0 to 1)</span><output for="aef-eps" data-testid="aef-eps-out">{eps.toFixed(2)}</output></label>
    <input id="aef-eps" type="range" min="0" max="0.6" step="0.01" bind:value={eps} aria-valuetext={`${eps.toFixed(2)}, about ${(eps * 16).toFixed(1)} of 16 ink levels`} data-testid="aef-eps" />
    <div class="eps-note">ε = {eps.toFixed(2)} moves each pixel by at most {(eps * 16).toFixed(1)} of the 16 ink levels ({(eps * 255).toFixed(0)} of 255 if the picture were 8-bit).</div>
  </div>

  <div class="grids">
    <figure class="gcol">
      <svg viewBox={`0 0 ${8 * cell} ${8 * cell}`} class="grid" role="img" aria-label={`Original digit ${img.digit}`} data-testid="aef-orig">
        {#each idx as r (r)}{#each idx as c (c)}
          <rect x={c * cell} y={r * cell} width={cell} height={cell} class="px" style={`--a:${x[r * 8 + c]}`} />
        {/each}{/each}
      </svg>
      <figcaption>Original<br /><b>{c0}</b> ({pct(p0[c0])})</figcaption>
    </figure>
    <div class="op" aria-hidden="true">+</div>
    <figure class="gcol">
      <svg viewBox={`0 0 ${8 * cell} ${8 * cell}`} class="grid" role="img" aria-label={`Change applied to each pixel: ${changed} of 64 pixels changed`} data-testid="aef-delta">
        {#each idx as r (r)}{#each idx as c (c)}
          {@const d = delta[r * 8 + c]}
          <rect x={c * cell} y={r * cell} width={cell} height={cell} class="px dpx" class:rnd={mode === 'random'}
            style={`--a:${Math.abs(d) < 1e-9 ? 0 : 0.2 + 0.8 * (Math.abs(d) / maxD)}`} class:neg={d < 0} />
          {#if Math.abs(d) > 1e-9}<text x={c * cell + cell / 2} y={r * cell + cell / 2 + 4} class="sg">{d > 0 ? '+' : '−'}</text>{/if}
        {/each}{/each}
      </svg>
      <figcaption>{mode === 'fgsm' ? 'Gradient signs' : 'Random signs'}<br />{changed} of 64 pixels</figcaption>
    </figure>
    <div class="op" aria-hidden="true">=</div>
    <figure class="gcol">
      <svg viewBox={`0 0 ${8 * cell} ${8 * cell}`} class="grid" class:bad={flipped} role="img" aria-label={`Perturbed picture, predicted ${c1}`} data-testid="aef-adv">
        {#each idx as r (r)}{#each idx as c (c)}
          <rect x={c * cell} y={r * cell} width={cell} height={cell} class="px" style={`--a:${xa[r * 8 + c]}`} />
        {/each}{/each}
      </svg>
      <figcaption>Perturbed<br /><b>{c1}</b> ({pct(p1[c1])})</figcaption>
    </figure>
  </div>

  <p class="readout" role="status" data-testid="aef-readout">
    <span class="sr">{summary}</span>
    <span aria-hidden="true">True digit <b>{img.digit}</b>. Before: <b>{c0}</b> at {pct(p0[c0])}. After: <b>{c1}</b> at {pct(p1[c1])}.
    {#if flipped}<span class="flip">✗ The prediction changed.</span>{:else}<span class="ok">✓ The prediction is unchanged.</span>{/if}</span>
  </p>
  <p class="readout2" data-testid="aef-flip">
    {#if eps === 0}ε = 0 is the original picture.{/if}
    {#if flipAt !== null}With these signs the prediction first changes at <b>ε = {flipAt.toFixed(3).replace(/0$/, '')}</b> (checked on a grid of 0.005).{:else}With these signs the prediction does not change for any ε up to 0.6.{/if}
    {#if flipAt !== null}<button type="button" class="btn btn-small" data-testid="aef-jump" onclick={() => (eps = Math.min(0.6, flipAt))}>Set ε to the flip</button>{/if}
  </p>
  <p class="readout2" data-testid="aef-margin">
    Score margin (the true digit's score minus the best other digit's score, before the softmax): {fmt2(m0)} before, {fmt2(m1)} after. A margin below 0 means the prediction is wrong.
  </p>

  <div class="bars" role="group" aria-label="Probabilities of the ten digits, before and after">
    {#each digits as k (k)}
      <div class="brow" class:t={k === img.digit}>
        <span class="bl">{k}{#if k === img.digit}<i class="tag">true</i>{/if}</span>
        <span class="bt">
          {#if p0[k] > 0.002}<span class="b0" style={`width:${p0[k] * 100}%`}></span>{/if}
          {#if p1[k] > 0.002}<span class="b1" style={`width:${p1[k] * 100}%`}></span>{/if}
        </span>
        <span class="bn" data-testid={`aef-p1-${k}`}>{pct(p1[k])}{#if k === c1} ◀{/if}</span>
      </div>
    {/each}
  </div>
  <ul class="legend">
    <li><span class="sw s0"></span> before (outline)</li>
    <li><span class="sw s1"></span> after (solid)</li>
    <li><span class="sw so" class:gr={mode === 'random'}>+</span> pixel made darker (ink added)</li>
    <li><span class="sw sp" class:gr={mode === 'random'}>−</span> pixel made lighter</li>
    <li>◀ predicted class after</li>
  </ul>
  <p class="widget-hint">The network is the 64-32-10 network of P4.10. Perturbed pixels are clipped to 0 to 1, so a pixel already at the limit cannot move and the third picture can change by less than ε.</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .lab { font-size: 0.85rem; color: var(--text-muted); }
  .dbtn { min-width: 2.4rem; }
  .eps label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .eps output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 700; color: var(--accent); }
  .eps input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .eps-note { font-size: 0.8rem; color: var(--text-muted); }
  .grids { display: flex; flex-wrap: nowrap; align-items: flex-start; justify-content: center; gap: 0.3rem; margin: 0.6rem 0; }
  .gcol { margin: 0; flex: 0 1 140px; min-width: 0; text-align: center; font-size: 0.8rem; line-height: 1.25; }
  .gcol figcaption { margin-top: 3px; color: var(--text-muted); }
  .gcol figcaption b { color: var(--text); font-size: 0.95rem; }
  .grid { display: block; width: 100%; height: auto; border: 1px solid color-mix(in srgb, var(--text-muted) 60%, transparent); }
  .grid.bad { border: 2px solid var(--c-bad); }
  .op { align-self: center; font-size: 1.2rem; color: var(--text-muted); padding-bottom: 1.5rem; }
  .px { fill: color-mix(in srgb, var(--text) calc(var(--a) * 100%), var(--bg-elev)); }
  .dpx { fill: color-mix(in srgb, var(--c-grad) calc(var(--a) * 100%), var(--bg-elev)); }
  .dpx.rnd { fill: color-mix(in srgb, var(--text-muted) calc(var(--a) * 100%), var(--bg-elev)); }
  .dpx.rnd.neg { fill: color-mix(in srgb, var(--text-muted) calc(var(--a) * 45%), var(--bg-elev)); }
  .dpx.neg { fill: color-mix(in srgb, var(--c-grad) calc(var(--a) * 45%), var(--bg-elev)); }
  .sg { font-size: 11px; font-weight: 800; text-anchor: middle; fill: var(--text); paint-order: stroke; stroke: var(--bg); stroke-width: 2.5px; stroke-linejoin: round; pointer-events: none; }
  .readout { margin: 0.3rem 0; font-size: 0.95rem; }
  .readout2 { margin: 0.25rem 0; font-size: 0.85rem; color: var(--text-muted); }
  .flip { color: var(--c-bad); font-weight: 700; }
  .ok { color: var(--c-good); font-weight: 700; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bars { display: grid; gap: 2px; margin: 0.5rem 0; }
  .brow { display: grid; grid-template-columns: 3.1rem 1fr 3.2rem; align-items: center; gap: 0.4rem; font-size: 0.8rem; }
  .brow.t .bl { font-weight: 700; }
  .bl { font-variant-numeric: tabular-nums; }
  .tag { font-style: normal; font-size: 0.65rem; margin-left: 3px; color: var(--c-good); font-weight: 700; }
  .bt { position: relative; height: 14px; background: color-mix(in srgb, var(--text-muted) 12%, transparent); border-radius: 2px; }
  .b0, .b1 { position: absolute; left: 0; }
  .b0 { top: 0; height: 100%; border: 1.5px solid var(--c-value); box-sizing: border-box; border-radius: 2px; }
  .b1 { top: 4px; height: 6px; background: var(--c-value); border-radius: 1px; }
  .bn { font-variant-numeric: tabular-nums; text-align: right; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.2rem 0.9rem; list-style: none; padding: 0; margin: 0.4rem 0; font-size: 0.78rem; color: var(--text-muted); }
  .sw { display: inline-block; width: 14px; height: 12px; vertical-align: -1px; margin-right: 3px; text-align: center; font-size: 10px; line-height: 12px; font-weight: 800; color: var(--text); }
  .s0 { border: 1.5px solid var(--c-value); }
  .s1 { background: var(--c-value); }
  .so { background: var(--c-grad); }
  .so.gr { background: var(--text-muted); }
  .sp.gr { background: color-mix(in srgb, var(--text-muted) 45%, var(--bg-elev)); }
  .sp { background: color-mix(in srgb, var(--c-grad) 45%, var(--bg-elev)); }
</style>
