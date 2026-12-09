<script lang="ts">
  // P7.6 signature widget. Panel 1: the sinusoidal encoding of Vaswani et al. (2017) as a heatmap, 64 positions (rows)
  // by d_model dimensions (columns), with two outlined rows. Panel 2: the dot product p_s . p_t divided by d/2, against
  // the offset k = t - s, for two start positions. Everything is computed here (positionalFns.ts); nothing is trained.
  import { N_POS, D_OPTIONS, BASE_OPTIONS, encoding, wavelength, fmtWave, curve, overlapGap, dot, f2, f3, cellFill } from './positionalFns';

  let d = $state(32);
  let base = $state(10000);
  let s = $state(10);
  let s2 = $state(40);

  const P = $derived(encoding(N_POS, d, base));
  const pairs = $derived(d / 2);

  // heatmap geometry (viewBox units are CSS pixels at the widest size)
  const W = 300;
  const LEFT = 44;
  const RIGHT = 16;
  const TOP = 34;
  const ROW = 4.5;
  const cw = $derived((W - LEFT - RIGHT) / d);
  const HH = TOP + ROW * N_POS + 4;
  const dimTicks = $derived(d <= 8 ? Array.from({ length: d }, (_, j) => j) : [0, d / 4, d / 2, (3 * d) / 4, d - 1]);
  const posTicks = [0, 16, 32, 48, 63];

  // chart geometry
  const CW = 300;
  const CH = 215;
  const CL = 34;
  const CR = 8;
  const CT = 10;
  const CB = 36;
  const cx = (k: number) => CL + ((k + 63) / 126) * (CW - CL - CR);
  const cy = (v: number) => CT + ((1 - v) / 2) * (CH - CT - CB);
  const path = (pts: { k: number; y: number }[]) => pts.map((p, n) => `${n ? 'L' : 'M'}${cx(p.k).toFixed(1)},${cy(p.y).toFixed(1)}`).join(' ');
  const c1 = $derived(curve(P, s));
  const c2 = $derived(curve(P, s2));
  const over = $derived(overlapGap(P, s, s2));

  const wFast = $derived(wavelength(0, d, base));
  const wSlow = $derived(wavelength(pairs - 1, d, base));
  const showPairs = $derived(Array.from(new Set([0, 1, Math.floor(pairs / 2), pairs - 1])));

  const reach = $derived(
    [1, 5, 20].map((k) => (s + k < N_POS ? { k, v: dot(P[s], P[s + k]) } : null)).filter((x): x is { k: number; v: number } => x !== null),
  );
</script>

<div class="widget pe" data-testid="pe-root" data-d={d} data-base={base} data-s={s} data-s2={s2}>
  <div class="pe-ctl" role="group" aria-label="Number of dimensions">
    <span class="pe-cap">Dimensions <i>d</i><sub>model</sub></span>
    <div class="widget-row">
      {#each D_OPTIONS as v (v)}
        <button type="button" class="btn btn-small" aria-pressed={d === v} data-testid={`pe-d-${v}`} onclick={() => { d = v; }}>{v}</button>
      {/each}
    </div>
  </div>
  <div class="pe-ctl" role="group" aria-label="Base of the wavelengths">
    <span class="pe-cap">Base (the paper uses 10,000)</span>
    <div class="widget-row">
      {#each BASE_OPTIONS as v (v)}
        <button type="button" class="btn btn-small" aria-pressed={base === v} data-testid={`pe-base-${v}`} onclick={() => { base = v; }}>{v === 10000 ? '10,000' : v}</button>
      {/each}
    </div>
  </div>

  <div class="pe-sl">
    <label for="pe-s-in"><span>Position <i>s</i> (blue outline)</span><output for="pe-s-in">{s}</output></label>
    <input id="pe-s-in" type="range" min="0" max={N_POS - 1} step="1" bind:value={s} data-testid="pe-s" aria-valuetext={`position ${s}`} />
  </div>
  <div class="pe-sl">
    <label for="pe-s2-in"><span>Position <i>s</i>′ (pink outline)</span><output for="pe-s2-in">{s2}</output></label>
    <input id="pe-s2-in" type="range" min="0" max={N_POS - 1} step="1" bind:value={s2} data-testid="pe-s2" aria-valuetext={`position ${s2}`} />
  </div>

  <svg class="pe-svg" viewBox={`0 0 ${W} ${HH}`} role="img" aria-label={`Sinusoidal encoding: ${N_POS} positions by ${d} dimensions. Even dimensions are sines, odd dimensions are cosines. Position ${s} and position ${s2} are outlined.`} data-testid="pe-heat">
    <text class="pe-ax" x={LEFT + 1} y="11">dimension j (even: sin, odd: cos) →</text>
    {#each dimTicks as j (j)}
      <text class="pe-tick" x={LEFT + cw * j + cw / 2} y={TOP - 5} text-anchor="middle">{j}</text>
    {/each}
    {#each posTicks as t (t)}
      <text class="pe-tick" x={LEFT - 5} y={TOP + ROW * t + ROW / 2 + 3} text-anchor="end">{t}</text>
    {/each}
    <text class="pe-ax" transform={`translate(8,${TOP + (ROW * N_POS) / 2}) rotate(-90)`} text-anchor="middle">position t ↓</text>
    {#each P as row, t (t)}
      {#each row as v, j (j)}
        <rect x={LEFT + cw * j} y={TOP + ROW * t} width={cw + 0.3} height={ROW + 0.3} style={`fill: ${cellFill(v)};`} data-testid={`pe-cell-${t}-${j}`} data-v={v.toFixed(4)} />
      {/each}
    {/each}
    <rect x={LEFT - 0.5} y={TOP + ROW * s - 0.5} width={cw * d + 1} height={ROW + 1} class="pe-sel1" />
    <rect x={LEFT - 0.5} y={TOP + ROW * s2 - 0.5} width={cw * d + 1} height={ROW + 1} class="pe-sel2" />
    <text class="pe-lab1" x={LEFT + cw * d + 3} y={TOP + ROW * s + ROW / 2 + 3}>s</text>
    <text class="pe-lab2" x={LEFT + cw * d + 3} y={TOP + ROW * s2 + ROW / 2 + 3 + (Math.abs(s - s2) < 3 ? 9 : 0)}>s′</text>
  </svg>

  <div class="pe-legend" aria-hidden="true"><span>−1</span><span class="pe-bar"></span><span>+1</span></div>
  <p class="pe-note">Colour is the value of the entry: purple negative, teal positive, fading to the page colour near 0. The left columns turn fast with the position, the right columns slowly.</p>

  <p class="pe-wave" data-testid="pe-wave">Wavelengths for <i>d</i><sub>model</sub> = {d}, base {base === 10000 ? '10,000' : base}: the first pair repeats every <b>{fmtWave(wFast)}</b> positions, the last pair every <b>{fmtWave(wSlow)}</b>.</p>

  <p class="pe-cap pe-cap2">The vector <b><i>p</i><sub>s</sub></b> for <i>s</i> = {s}, pair by pair (sin, cos)</p>
  <ul class="pe-list" data-testid="pe-readout">
    {#each showPairs as i (i)}
      <li>pair {i}, wavelength {fmtWave(wavelength(i, d, base))}: ({f3(P[s][2 * i])}, {f3(P[s][2 * i + 1])})</li>
    {/each}
  </ul>

  <svg class="pe-svg" viewBox={`0 0 ${CW} ${CH}`} role="img" aria-label={`Dot product of the vector of position s with the vector of position t, divided by ${pairs}, against the offset k equal to t minus s, for s = ${s} (blue) and s′ = ${s2} (pink).`} data-testid="pe-chart">
    {#each [1, 0, -1] as g (g)}
      <line class="pe-grid" x1={CL} x2={CW - CR} y1={cy(g)} y2={cy(g)} />
      <text class="pe-tick" x={CL - 5} y={cy(g) + 3} text-anchor="end">{g}</text>
    {/each}
    {#each [-63, -32, 0, 32, 63] as k (k)}
      <line class="pe-grid" x1={cx(k)} x2={cx(k)} y1={cy(1)} y2={cy(-1)} />
      <text class="pe-tick" x={cx(k)} y={cy(-1) + 12} text-anchor={k === -63 ? 'start' : k === 63 ? 'end' : 'middle'}>{k < 0 ? '−' + -k : k}</text>
    {/each}
    <text class="pe-ax" x={(CL + CW - CR) / 2} y={CH - 3} text-anchor="middle">offset k = t − s</text>
    <path d={path(c2)} class="pe-curve2" data-testid="pe-curve2" />
    <path d={path(c1)} class="pe-curve1" data-testid="pe-curve1" />
    <circle cx={cx(0)} cy={cy(1)} r="3.5" class="pe-peak" />
  </svg>
  <p class="pe-key" aria-hidden="true"><span class="pe-k1">━ <i>s</i> = {s}</span> <span class="pe-k2">╍ <i>s</i>′ = {s2}</span></p>
  <p class="pe-note">Plotted: <b><i>p</i><sub>s</sub></b> · <b><i>p</i><sub>t</sub></b> divided by <i>d</i><sub>model</sub>/2 = {pairs}, which is its value at <i>t</i> = <i>s</i> (the circle, <i>k</i> = 0). Only positions 0 to {N_POS - 1} exist, so a curve stops where <i>t</i> leaves that range.</p>

  <p class="pe-status" data-testid="pe-status">
    {#if over}
      For offsets <b>{over.lo < 0 ? '−' + -over.lo : over.lo} to {over.hi}</b>, which both start positions have, the largest difference between the two curves is <b>{over.gap < 5e-9 ? '0.000000' : over.gap.toFixed(6)}</b>: the dot product depends on <i>s</i> − <i>t</i> only.
    {:else}
      The two start positions share no offset range here.
    {/if}
  </p>
  <p class="pe-status2" data-testid="pe-dots">
    <span class="pe-off"><i>p</i><sub>s</sub>·<i>p</i><sub>s</sub> = {f2(dot(P[s], P[s]))} (always {pairs}).</span>
    {#each reach as r (r.k)}<span class="pe-off">Offset {r.k}: {f2(r.v)}.</span>{/each}
  </p>
</div>

<style>
  .pe { --hm-pos: #0e7c86; --hm-neg: #7a3fa8; }
  :global([data-theme='dark']) .pe { --hm-pos: #3fb8c4; --hm-neg: #b98ae0; }
  .pe-ctl { margin-bottom: 0.5rem; }
  .pe-cap { display: block; font-size: 0.82rem; font-weight: 600; color: var(--text-muted); }
  .pe-cap2 { margin: 0.6rem 0 0.2rem; }
  .pe .widget-row { margin-top: 0.25rem; }
  .pe .btn[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  :global([data-theme='dark']) .pe .btn[aria-pressed='true'] { color: #0b1020; }
  .pe button:focus-visible, .pe input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .pe-sl { display: grid; gap: 0.1rem; margin-bottom: 0.2rem; }
  .pe-sl label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .pe-sl output { font-family: var(--font-mono); color: var(--accent); }
  .pe-sl input { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); touch-action: pan-y; }
  .pe-svg { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.4rem auto 0; }
  .pe-ax { font-size: 9px; fill: var(--text-muted); }
  .pe-tick { font-size: 9px; fill: var(--text-muted); font-family: var(--font-mono); }
  .pe-sel1 { fill: none; stroke: var(--c-value); stroke-width: 1.6; }
  .pe-sel2 { fill: none; stroke: var(--c-second); stroke-width: 1.6; stroke-dasharray: 3 2; }
  .pe-lab1 { font-size: 10px; font-weight: 700; fill: var(--c-value); }
  .pe-lab2 { font-size: 10px; font-weight: 700; fill: var(--c-second); }
  .pe-legend { display: flex; align-items: center; gap: 0.4rem; justify-content: center; margin-top: 0.35rem; font-size: 0.78rem; font-family: var(--font-mono); color: var(--text-muted); }
  .pe-bar { width: 9rem; height: 0.6rem; border: 1px solid var(--c-grid); border-radius: 3px; background: linear-gradient(to right, var(--hm-neg), var(--bg-elev), var(--hm-pos)); }
  .pe-note { margin: 0.3rem 0 0; font-size: 0.8rem; color: var(--text-muted); }
  .pe-wave { margin: 0.5rem 0 0; font-size: 0.88rem; }
  .pe-list { margin: 0; padding-left: 1.1rem; font-size: 0.84rem; font-family: var(--font-mono); }
  .pe-grid { stroke: var(--c-grid); stroke-width: 0.6; }
  .pe-curve1 { fill: none; stroke: var(--c-value); stroke-width: 1.6; }
  .pe-curve2 { fill: none; stroke: var(--c-second); stroke-width: 4; stroke-dasharray: 4 3; opacity: 0.8; }
  .pe-peak { fill: none; stroke: var(--text); stroke-width: 1.5; }
  .pe-key { margin: 0.2rem 0 0; font-size: 0.82rem; display: flex; gap: 1rem; justify-content: center; }
  .pe-k1 { color: var(--c-value); font-weight: 700; }
  .pe-k2 { color: var(--c-second); font-weight: 700; }
  .pe-status { margin: 0.6rem 0 0; padding: 0.2rem 0 0.2rem 0.6rem; border-left: 4px solid var(--c-value); font-size: 0.9rem; }
  .pe-status2 { margin: 0.4rem 0 0; font-size: 0.86rem; display: flex; flex-wrap: wrap; gap: 0.15rem 0.7rem; }
  .pe-off { white-space: nowrap; }
  :global(html[data-lite='true']) .pe * { transition: none; animation: none; }
</style>
