<script lang="ts">
  // P8.14 signature widget: the volume-rendering sum for one camera ray with six samples (NeRF Eq. 3).
  // Sliders set each sample's density sigma_i (and one shared spacing delta); a menu sets its colour.
  // Bars show the transmittance T_i (the light that reaches sample i) and the weight w_i = T_i (1 - exp(-sigma_i delta));
  // the swatch is the sum of w_i * colour_i. Gaussian splatting blends splats with the same formula (3DGS Eq. 3).
  import { N_SAMPLES, PALETTE, PRESETS, renderRay, type ColourId } from './rayRenderFns';

  const idx = Array.from({ length: N_SAMPLES }, (_, i) => i);
  let sigma = $state<number[]>([...PRESETS[0].sigma]);
  let colours = $state<ColourId[]>([...PRESETS[0].colours]);
  let delta = $state(PRESETS[0].delta);
  let preset = $state('lesson');

  const r = $derived(renderRay(sigma, colours, delta));
  const f2 = (v: number) => v.toFixed(2);
  const css = (c: number[]) => `rgb(${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)).join(',')})`;
  const swatch = $derived(css(r.colour));
  const rgbText = $derived(r.colour.map(f2).join(', '));
  const sum = $derived(sigma.reduce((s, v) => s + v, 0) + delta);

  function apply(id: string) {
    const p = PRESETS.find((q) => q.id === id)!;
    sigma = [...p.sigma];
    colours = [...p.colours];
    delta = p.delta;
    preset = id;
  }
  function setSigma(i: number, v: number) {
    sigma[i] = v;
    preset = '';
  }
  function setColour(i: number, v: ColourId) {
    colours[i] = v;
    preset = '';
  }
</script>

<div class="widget rr" data-testid="ray-root" data-sum={sum} data-w={r.w.map((v) => v.toFixed(4)).join(',')} role="group" aria-label="One camera ray through six samples">
  <div class="presets" role="group" aria-label="Example rays">
    {#each PRESETS as p (p.id)}
      <button type="button" class="pbtn" aria-pressed={preset === p.id} data-testid={`ray-preset-${p.id}`} onclick={() => apply(p.id)}>{p.label}</button>
    {/each}
  </div>

  <div class="dl">
    <label for="ray-delta"><span>Spacing <i>δ</i> between samples</span><output for="ray-delta" data-testid="ray-delta-out">{f2(delta)}</output></label>
    <input id="ray-delta" type="range" min="0.1" max="1" step="0.05" bind:value={delta} oninput={() => (preset = '')} data-testid="ray-delta" />
  </div>

  <p class="widget-hint">Sample 1 is nearest the camera. <b class="kt">T</b> (blue bar) is the light that reaches a sample; <b class="kw">w</b> (green bar) is its weight.</p>

  <ol class="rows">
    {#each idx as i (i)}
      <li class="row" data-testid={`ray-row-${i}`}>
        <div class="top">
          <span class="num">{i + 1}</span>
          <label class="sl" for={`ray-s-${i}`}>
            <span>Density <i>σ</i><sub>{i + 1}</sub></span>
            <output for={`ray-s-${i}`} data-testid={`ray-sigma-out-${i}`}>{f2(sigma[i])}</output>
          </label>
          <select aria-label={`Colour of sample ${i + 1}`} value={colours[i]} onchange={(e) => setColour(i, e.currentTarget.value as ColourId)} data-testid={`ray-colour-${i}`}>
            {#each PALETTE as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
          </select>
        </div>
        <input id={`ray-s-${i}`} type="range" min="0" max="10" step="0.1" value={sigma[i]} oninput={(e) => setSigma(i, parseFloat(e.currentTarget.value))} data-testid={`ray-sigma-${i}`} />
        <div class="bars">
          <span class="pair" title="Light reaching sample {i + 1}">
            <span class="bl">T<sub>{i + 1}</sub></span>
            <span class="track"><span class="bar t" style={`width:${r.T[i] * 100}%`}></span></span>
            <span class="val" data-testid={`ray-T-${i}`}>{f2(r.T[i])}</span>
          </span>
          <span class="pair" title="Weight of sample {i + 1}">
            <span class="bl">w<sub>{i + 1}</sub></span>
            <span class="track"><span class="bar w" style={`width:${r.w[i] * 100}%`}></span></span>
            <span class="val" data-testid={`ray-w-${i}`}>{f2(r.w[i])}</span>
          </span>
        </div>
      </li>
    {/each}
  </ol>

  <div class="out" role="status" data-testid="ray-out">
    <div class="sw" style={`background:${swatch}`} data-testid="ray-swatch" role="img" aria-label={`Pixel colour, red green blue: ${rgbText}`}></div>
    <dl>
      <div><dt>Pixel colour (R, G, B)</dt><dd data-testid="ray-rgb">{rgbText}</dd></div>
      <div><dt>Sum of the weights</dt><dd data-testid="ray-wsum">{f2(r.wSum)}</dd></div>
      <div><dt>Left over, sees black</dt><dd data-testid="ray-tend">{f2(r.tEnd)}</dd></div>
    </dl>
  </div>
  <p class="widget-hint">The weights and the left-over light always add to 1. A dense early sample takes most of the weight, and everything behind it fades out.</p>
</div>

<style>
  .rr { max-width: 480px; margin-left: auto; margin-right: auto; }
  .presets { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-bottom: 0.5rem; }
  .pbtn { min-height: 44px; padding: 0.2rem 0.4rem; font: inherit; font-size: 0.85rem; font-weight: 600; border: 1px solid var(--border, #888); border-radius: 6px; background: var(--bg-elev); color: var(--text); cursor: pointer; }
  .pbtn[aria-pressed='true'] { background: var(--accent); color: var(--bg-elev); border-color: var(--accent); }
  .pbtn:focus-visible, select:focus-visible, input:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  label { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.85rem; font-weight: 600; }
  output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 700; color: var(--accent); }
  input[type='range'] { width: 100%; height: 32px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .rows { list-style: none; margin: 0.25rem 0; padding: 0; display: grid; gap: 0.35rem; }
  .row { border-top: 1px solid color-mix(in srgb, var(--text-muted) 40%, transparent); padding-top: 0.25rem; min-width: 0; }
  .top { display: grid; grid-template-columns: 1.4rem 1fr 6.2rem; gap: 0.4rem; align-items: center; }
  .num { font-weight: 800; color: var(--text-muted); }
  select { min-height: 36px; font: inherit; font-size: 0.85rem; background: var(--bg-elev); color: var(--text); border: 1px solid var(--border, #888); border-radius: 6px; width: 100%; min-width: 0; }
  .bars { display: grid; grid-template-columns: 1fr 1fr; gap: 0.1rem 0.8rem; font-size: 0.78rem; }
  .pair { display: grid; grid-template-columns: 1.3rem 1fr 2.3rem; gap: 0.3rem; align-items: center; min-width: 0; }
  .bl { color: var(--text-muted); }
  .track { height: 0.7rem; background: color-mix(in srgb, var(--text-muted) 22%, transparent); border-radius: 3px; overflow: hidden; display: block; }
  .bar { display: block; height: 100%; }
  .bar.t { background: var(--c-value, #5aa2ff); }
  .bar.w { background: var(--c-good, #4cc584); }
  .val { font-family: var(--font-mono); font-variant-numeric: tabular-nums; text-align: right; font-weight: 700; }
  .out { display: grid; grid-template-columns: 4.2rem 1fr; gap: 0.7rem; align-items: center; margin: 0.5rem 0; }
  .sw { height: 4.2rem; border-radius: 8px; border: 2px solid var(--text-muted); }
  dl { margin: 0; display: grid; gap: 0.15rem; }
  dl div { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.85rem; }
  dt { min-width: 0; }
  dd { margin: 0; font-family: var(--font-mono); font-weight: 700; font-variant-numeric: tabular-nums; color: var(--accent); }
  :global(html[data-lite='true']) .rr * { transition: none; animation: none; }
</style>
