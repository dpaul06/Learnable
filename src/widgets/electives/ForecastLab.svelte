<script lang="ts">
  // P11.4: forecast against truth for seven methods on one made-up hourly series (recorded forecasts, no model runs
  // in the browser). The reader picks an origin (the last hour the method may look at), a horizon h, a method and
  // a second method to compare with; the page shows the forecast, the truth, and MAE and MASE for this origin and
  // for all 57 test origins (rolling-origin evaluation). The scoring is in forecastLab.ts (the spec checks it).
  import Slider from '../kit/Slider.svelte';
  import { METHODS, ORIGINS, N_ORIGINS, SERIES, H, L, SHIFT_AT, SCALE, forecast, truth, maeAt, maeAll, mase, type MethodId } from './forecastLab';

  let a = $state<MethodId>('patch');
  let b = $state<MethodId | 'none'>('snaive24');
  let oi = $state(24);
  let h = $state(24);

  const label = (id: MethodId) => METHODS.find((m) => m.id === id)!.label;
  const o = $derived(ORIGINS[oi]);
  const day = (t: number) => `day ${Math.floor(t / 24) + 1}, ${String(t % 24).padStart(2, '0')}:00`;

  const HIST = 72;
  const CW = 340, CH = 210, PL = 38, PR = 8, PT = 10, PB = 34;
  const hist = $derived(SERIES.slice(o - HIST + 1, o + 1));
  const tru = $derived(truth(oi));
  const fa = $derived(forecast(a, oi));
  const fb = $derived(b === 'none' ? null : forecast(b, oi));

  const range = $derived.by(() => {
    const vals = [...hist, ...tru, ...fa, ...(fb ?? [])];
    const lo = Math.floor(Math.min(...vals) / 5) * 5, hi = Math.ceil(Math.max(...vals) / 5) * 5;
    return { lo, hi };
  });
  const X = (k: number) => PL + ((CW - PL - PR) * (k + HIST - 1)) / (HIST + H - 1); // k = hours after the origin (0 = origin)
  const Y = (v: number) => CH - PB - ((CH - PT - PB) * (v - range.lo)) / (range.hi - range.lo);
  const pts = (vals: number[], from: number) => vals.map((v, i) => `${X(from + i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const yTicks = $derived.by(() => {
    const step = (range.hi - range.lo) / 4;
    return [0, 1, 2, 3, 4].map((i) => range.lo + i * step);
  });
  const shiftK = $derived(SHIFT_AT - o); // hours after the origin where the level jumps (may be outside the picture)

  const f2 = (x: number) => (Math.round(x * 100) / 100).toFixed(2);
  const rows = $derived.by(() => {
    const ids: MethodId[] = b === 'none' ? [a] : [a, b];
    return ids.map((id) => ({ id, hereMae: maeAt(id, oi, h), allMae: maeAll(id, h) }));
  });

  function setO(v: number) { oi = Math.round(v); }
</script>

<div class="widget fl" data-testid="fl-root" data-a={a} data-b={b} data-origin={oi} data-h={h}>
  <div class="widget-row" role="group" aria-label="Method to plot (solid blue line)">
    {#each METHODS as m (m.id)}
      <button type="button" class="btn btn-small" class:active={a === m.id} aria-pressed={a === m.id} data-testid={`fl-a-${m.id}`} onclick={() => (a = m.id)}>{m.label}</button>
    {/each}
  </div>
  <div class="cmp">
    <label for="fl-b">Compare with (dashed pink line)</label>
    <select id="fl-b" bind:value={b} data-testid="fl-b">
      <option value="none">nothing</option>
      {#each METHODS as m (m.id)}<option value={m.id}>{m.label}</option>{/each}
    </select>
  </div>

  <svg class="chart" viewBox={`0 0 ${CW} ${CH}`} role="img"
    aria-label={`Forecast from ${day(o)}: the last 72 hours, then ${h} forecast hours of ${label(a)}${b === 'none' ? '' : ' and ' + label(b)} against the truth. ${label(a)} has a mean absolute error of ${f2(rows[0].hereMae)} here.`}>
    {#each yTicks as v}
      <line class="grid" x1={PL} y1={Y(v)} x2={CW - PR} y2={Y(v)} />
      <text class="tk" x={PL - 4} y={Y(v) + 3.5} text-anchor="end">{Math.round(v)}</text>
    {/each}
    {#each [-72 + 1, -48, -24, 0, 24, 48] as k}
      <text class="tk" x={X(k)} y={CH - PB + 14} text-anchor={k < -60 ? 'start' : k > 40 ? 'end' : 'middle'}>{k === -71 ? '−71' : k < 0 ? `−${-k}` : k === 0 ? '0' : `+${k}`}</text>
    {/each}
    <text class="tk" x={(PL + CW - PR) / 2} y={CH - 3} text-anchor="middle">hours from the origin</text>
    <rect class="fut" x={X(1)} y={PT} width={X(H) - X(1)} height={CH - PT - PB} />
    {#if shiftK > -HIST && shiftK <= H}
      <line class="jump" x1={X(shiftK)} y1={PT} x2={X(shiftK)} y2={CH - PB} />
      <text class="jt" x={X(shiftK) + 3} y={PT + 9}>level jump</text>
    {/if}
    <line class="org" x1={X(0)} y1={PT} x2={X(0)} y2={CH - PB} />
    <polyline class="hist" points={pts(hist, -HIST + 1)} />
    <polyline class="truth faint" points={pts(tru, 1)} />
    <polyline class="truth" points={pts(tru.slice(0, h), 1)} />
    {#if fb}<polyline class="fb" points={pts(fb.slice(0, h), 1)} />{/if}
    <polyline class="fa" points={pts(fa.slice(0, h), 1)} />
    <line class="hz" x1={X(h)} y1={PT} x2={X(h)} y2={CH - PB} />
  </svg>
  <ul class="legend" aria-label="Legend">
    <li><span class="sw s-hist"></span>past (what the model sees)</li>
    <li><span class="sw s-truth"></span>truth</li>
    <li><span class="sw s-fa"></span>{label(a)}</li>
    {#if b !== 'none'}<li><span class="sw s-fb"></span>{label(b)}</li>{/if}
  </ul>

  <div class="sl">
    <Slider label="Forecast origin" bind:value={oi} min={0} max={N_ORIGINS - 1} step={1} digits={0} format={(v) => `${Math.round(v) + 1} of ${N_ORIGINS}`} oninput={setO} />
    <p class="when" data-testid="fl-when">Last hour seen: hour {o} ({day(o)}). The model looks back {L} hours.</p>
    <Slider label="Horizon h (hours)" bind:value={h} min={1} max={H} step={1} digits={0} />
  </div>

  <table class="tb" data-testid="fl-table">
    <thead>
      <tr><th></th>{#each rows as r, i}<th class={i === 0 ? 'ca' : 'cb'}>{label(r.id)}</th>{/each}</tr>
    </thead>
    <tbody>
      <tr><th>MAE, this origin, hours 1 to {h}</th>{#each rows as r, i}<td data-testid={`fl-here-${i === 0 ? 'a' : 'b'}`}>{f2(r.hereMae)}</td>{/each}</tr>
      <tr><th>MASE, this origin</th>{#each rows as r, i}<td data-testid={`fl-hmase-${i === 0 ? 'a' : 'b'}`}>{f2(mase(r.hereMae))}</td>{/each}</tr>
      <tr><th>MAE, all {N_ORIGINS} origins</th>{#each rows as r, i}<td data-testid={`fl-all-${i === 0 ? 'a' : 'b'}`}>{f2(r.allMae)}</td>{/each}</tr>
      <tr class="key"><th>MASE, all {N_ORIGINS} origins</th>{#each rows as r, i}<td data-testid={`fl-mase-${i === 0 ? 'a' : 'b'}`}>{f2(mase(r.allMae))}</td>{/each}</tr>
    </tbody>
  </table>
  <p class="note">MASE divides the MAE by {f2(SCALE)}, the error of repeating yesterday’s value in the training part. Below 1 means better than that.</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .cmp { display: grid; gap: 0.2rem; margin: 0.5rem 0 0.2rem; font-size: 0.88rem; font-weight: 600; }
  .cmp select { min-height: 44px; font: inherit; font-weight: 400; padding: 0 0.5rem; background: var(--bg-elev); color: var(--text); border: 1px solid var(--border); border-radius: 8px; max-width: 22rem; }
  .chart { display: block; width: 100%; max-width: 30rem; height: auto; margin: 0.3rem auto 0; }
  .grid { stroke: var(--border); stroke-width: 1; opacity: 0.7; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .fut { fill: var(--bg-elev); opacity: 0.8; }
  .org { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 3 3; }
  .hz { stroke: var(--text-muted); stroke-width: 1; opacity: 0.6; }
  .jump { stroke: var(--text-muted); stroke-width: 1.2; stroke-dasharray: 2 3; }
  .jt { font-size: 10px; fill: var(--text-muted); }
  .hist { fill: none; stroke: var(--text-muted); stroke-width: 1.6; stroke-linejoin: round; }
  .truth { fill: none; stroke: var(--text); stroke-width: 2.2; stroke-linejoin: round; }
  .truth.faint { stroke-width: 1.4; opacity: 0.3; }
  .fa { fill: none; stroke: var(--c-value); stroke-width: 2.6; stroke-linejoin: round; }
  .fb { fill: none; stroke: var(--c-second); stroke-width: 2.4; stroke-dasharray: 6 4; stroke-linejoin: round; }
  .legend { list-style: none; margin: 0.2rem 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.1rem 0.9rem; font-size: 0.78rem; }
  .sw { display: inline-block; width: 1.5rem; height: 0; border-top: 3px solid; margin-right: 0.35rem; vertical-align: middle; }
  .s-hist { border-color: var(--text-muted); }
  .s-truth { border-color: var(--text); }
  .s-fa { border-color: var(--c-value); }
  .s-fb { border-color: var(--c-second); border-top-style: dashed; }
  .sl { margin-top: 0.4rem; max-width: 30rem; display: grid; gap: 0.5rem; }
  .when { margin: 0; font-size: 0.82rem; color: var(--text-muted); }
  .tb { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; margin-top: 0.5rem; }
  .tb th, .tb td { text-align: left; padding: 0.25rem 0.35rem; border-bottom: 1px solid var(--border); }
  .tb td { text-align: right; font-weight: 600; width: 5.3rem; }
  .tb thead th { font-size: 0.78rem; vertical-align: bottom; text-align: right; }
  .tb thead th:first-child { text-align: left; }
  .ca { color: var(--c-value); }
  .cb { color: var(--c-second); }
  .key td, .key th { font-weight: 700; }
  .note { margin: 0.4rem 0.1rem 0; font-size: 0.8rem; color: var(--text-muted); }
</style>
