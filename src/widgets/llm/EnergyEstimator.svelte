<script lang="ts">
  // P10.G6 signature visual: energy = accelerator-hours x power x PUE; emissions = energy x grid intensity.
  // Presets are published estimates (energyEstimatorData.ts); the sliders show how the answer moves with each assumption.
  import { PRESETS, CI_REFS, PUE_REFS, energy } from './energyEstimatorData';

  let pid = $state(PRESETS[0].id);
  const preset = $derived(PRESETS.find((p) => p.id === pid) ?? PRESETS[0]);
  // State holds the exact preset values. A range input snaps to its step, so the sliders are one-way:
  // they show the state and only change it when the reader moves them.
  let hoursV = $state(PRESETS[0].hours);
  let watts = $state(PRESETS[0].watts);
  let pue = $state(PRESETS[0].pue);
  let ci = $state(PRESETS[0].ci);

  function pick(id: string) {
    const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0];
    pid = p.id;
    hoursV = p.hours;
    watts = p.watts;
    pue = p.pue;
    ci = p.ci;
  }
  const hours = $derived(hoursV);
  const out = $derived(energy(hours, watts, pue, ci));
  const changed = $derived(
    Math.abs(hoursV - preset.hours) > 1e-6 * preset.hours ||
      Math.abs(watts - preset.watts) > 1e-9 ||
      Math.abs(pue - preset.pue) > 1e-9 ||
      Math.abs(ci - preset.ci) > 1e-9
  );
  const base = $derived(energy(preset.hours, preset.watts, preset.pue, preset.ci));

  function fmtN(x: number): string {
    const a = Math.abs(x);
    const d = a >= 1000 ? 0 : a >= 10 ? 1 : 2;
    return x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function fmtH(h: number): string {
    return h >= 1e6 ? `${(h / 1e6).toFixed(2)} million` : Math.round(h).toLocaleString('en-US');
  }

  const gridRows = $derived(CI_REFS.map((r) => ({ ...r, t: out.facMWh * r.v })));
  const pueRows = $derived(PUE_REFS.map((r) => ({ ...r, t: out.accMWh * r.v * ci })));
  const gridMax = $derived(Math.max(...gridRows.map((r) => r.t), out.tonnes, 1e-9));
  const pueMax = $derived(Math.max(...pueRows.map((r) => r.t), out.tonnes, 1e-9));
  const gridSpread = $derived(CI_REFS[CI_REFS.length - 1].v / CI_REFS[0].v);
  const pueSpread = $derived(PUE_REFS[PUE_REFS.length - 1].v / PUE_REFS[0].v);
  const vsPub = $derived(preset.pubT > 0 ? out.tonnes / preset.pubT : 1);
</script>

<div class="widget ee" data-testid="ee-root" data-preset={pid} data-changed={changed}>
  <p class="widget-title">Energy and emissions of a training run</p>
  <p class="sim" data-testid="ee-note"><b>A calculator, not a measurement.</b> It multiplies the inputs of published estimates. It counts electricity used to run the chips, not making the hardware, water or later use.</p>

  <label class="pick" for="ee-select"><span>Start from a published estimate</span></label>
  <select id="ee-select" data-testid="ee-select" value={pid} onchange={(e) => pick(e.currentTarget.value)}>
    {#each PRESETS as p (p.id)}
      <option value={p.id}>{p.label}</option>
    {/each}
  </select>
  <p class="src" data-testid="ee-source"><b>Source.</b> {preset.source}</p>
  <p class="src" data-testid="ee-how">{preset.how}</p>

  <div class="sliders">
    <div class="slider">
      <label for="ee-h"><span>Accelerator-hours</span><output for="ee-h">{fmtH(hours)}</output></label>
      <input id="ee-h" type="range" min="4" max="7.7" step="0.001" value={Math.log10(hoursV)} aria-valuetext={fmtH(hours)} oninput={(e) => { hoursV = 10 ** +e.currentTarget.value; }} />
    </div>
    <div class="slider">
      <label for="ee-w"><span>Power per chip (W)</span><output for="ee-w">{fmtN(watts)}</output></label>
      <input id="ee-w" type="range" min="50" max="1000" step="1" value={watts} aria-valuetext={`${fmtN(watts)} watts`} oninput={(e) => { watts = +e.currentTarget.value; }} />
    </div>
    <div class="slider">
      <label for="ee-p"><span>PUE (facility overhead)</span><output for="ee-p">{pue.toFixed(2)}</output></label>
      <input id="ee-p" type="range" min="1" max="2" step="0.01" value={pue} aria-valuetext={pue.toFixed(2)} oninput={(e) => { pue = +e.currentTarget.value; }} />
    </div>
    <div class="slider">
      <label for="ee-c"><span>Grid (kg CO2e per kWh)</span><output for="ee-c">{ci.toFixed(3)}</output></label>
      <input id="ee-c" type="range" min="0" max="0.9" step="0.001" value={ci} aria-valuetext={`${ci.toFixed(3)} kilograms per kilowatt-hour`} oninput={(e) => { ci = +e.currentTarget.value; }} />
    </div>
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="ee-reset" onclick={() => pick(pid)} disabled={!changed}>Reset to the published inputs</button>
  </div>

  <dl class="out" aria-live="polite" data-testid="ee-out">
    <div><dt>Energy at the chips</dt><dd data-testid="ee-acc">{fmtN(out.accMWh)} MWh</dd></div>
    <div><dt>Energy at the facility</dt><dd data-testid="ee-fac">{fmtN(out.facMWh)} MWh</dd></div>
    <div class="big"><dt>Emissions</dt><dd data-testid="ee-t">{fmtN(out.tonnes)} t CO2e</dd></div>
  </dl>
  <p class="widget-hint" data-testid="ee-compare">
    Published: {fmtN(preset.pubT)} t{#if preset.pubMWh !== null}, {fmtN(preset.pubMWh)} MWh{/if}.
    {#if changed}Your settings give {fmtN(vsPub)} times the published emissions.{:else}With the published inputs this formula gives {fmtN(base.tonnes)} t: the small gap, if any, is rounding in the inputs.{/if}
  </p>

  <p class="h">If only the grid changed (other settings as above)</p>
  <ul class="bars" data-testid="ee-grid">
    {#each gridRows as r (r.label)}
      <li data-testid="ee-grid-row">
        <span class="lab">{r.label} <span class="v">{r.v}</span></span>
        <span class="track" aria-hidden="true"><span class="fill" style={`width:${Math.max(1, (r.t / gridMax) * 100)}%`}></span></span>
        <span class="num">{fmtN(r.t)} t</span>
      </li>
    {/each}
  </ul>
  <p class="widget-hint" data-testid="ee-grid-spread">The grid values quoted in these papers span a factor of {fmtN(gridSpread)} ({CI_REFS[0].v} to {CI_REFS[CI_REFS.length - 1].v} kg per kWh), so the answer spans the same factor.</p>

  <p class="h">If only the PUE changed</p>
  <ul class="bars" data-testid="ee-pue">
    {#each pueRows as r (r.label)}
      <li data-testid="ee-pue-row">
        <span class="lab">{r.label} <span class="v">{r.v}</span></span>
        <span class="track" aria-hidden="true"><span class="fill alt" style={`width:${Math.max(1, (r.t / pueMax) * 100)}%`}></span></span>
        <span class="num">{fmtN(r.t)} t</span>
      </li>
    {/each}
  </ul>
  <p class="widget-hint" data-testid="ee-pue-spread">The PUE values quoted span a factor of {fmtN(pueSpread)} ({PUE_REFS[0].v} to {PUE_REFS[PUE_REFS.length - 1].v}).</p>
  <details class="refs" data-testid="ee-refs">
    <summary>Where the grid and PUE values come from</summary>
    <p class="widget-hint">Grid: {CI_REFS.map((r) => `${r.label}, ${r.src}`).join('; ')}. PUE: {PUE_REFS.map((r) => `${r.label}, ${r.src}`).join('; ')}.</p>
  </details>
</div>

<style>
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .pick { font-size: 0.9rem; font-weight: 600; display: block; }
  select { width: 100%; min-height: 44px; font: inherit; font-size: 0.9rem; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border-strong); border-radius: 6px; padding: 0.2rem 0.4rem; }
  .src { margin: 0.35rem 0 0; font-size: 0.84rem; overflow-wrap: anywhere; }
  .sliders { display: grid; gap: 0.2rem; margin-top: 0.5rem; }
  .slider { display: grid; gap: 0.15rem; min-width: 0; }
  .slider label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .slider output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 600; color: var(--accent); }
  .slider input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .out { margin: 0.5rem 0 0; display: grid; gap: 0.25rem; }
  .out div { display: flex; justify-content: space-between; gap: 0.75rem; border: 1px solid var(--border); border-radius: 4px; padding: 0.2rem 0.5rem; background: var(--bg-elev); }
  .out dt { font-size: 0.88rem; }
  .out dd { margin: 0; font-family: var(--font-mono); font-weight: 700; font-variant-numeric: tabular-nums; text-align: right; }
  .out .big dd { color: var(--accent); }
  .h { margin: 0.7rem 0 0.2rem; font-weight: 700; font-size: 0.9rem; }
  .bars { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.25rem; }
  .bars li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.1rem 0.5rem; align-items: center; }
  .lab { font-size: 0.84rem; overflow-wrap: anywhere; }
  .v { font-family: var(--font-mono); color: var(--text-muted); margin-left: 0.2rem; }
  .num { font-family: var(--font-mono); font-size: 0.84rem; font-variant-numeric: tabular-nums; text-align: right; }
  .track { grid-column: 1 / -1; order: 3; display: block; height: 8px; border-radius: 4px; background: var(--c-grid); overflow: hidden; }
  .fill { display: block; height: 100%; background: var(--c-value); }
  .fill.alt { background: var(--c-neutral); }
  button:disabled { opacity: 0.5; }
  .refs { margin-top: 0.4rem; font-size: 0.84rem; }
  .refs summary { cursor: pointer; min-height: 32px; }
</style>
