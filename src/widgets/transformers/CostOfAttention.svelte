<script lang="ts">
  // P7.12 signature widget: the cost of attention against the sequence length T. Pure formulas (costFns.ts), no model.
  // Memory (log-scale bars) of the weights, one layer's (N, h, T, T) score table, the tables a plain implementation keeps
  // for the backward pass, and the other kept activations; FLOPs of the linear part (24 T d^2 per block) and the pair part
  // (4 T^2 d per block) with the crossover T = 6 d marked; and whether that lower bound is under or over 4, 16 and 80 GB.
  import {
    T_STOPS, PRESETS, D_OPTIONS, L_OPTIONS, N_OPTIONS, headOptions, GPU_GB, fits,
    flopsLinear, flopsPairs, pairShare, crossoverT, weightBytes, oneTableBytes, savedTableBytes, savedOtherBytes, totalBytes,
    tableOvertakesOther, tableOvertakesWeights, fmtBytes, fmtFlops, fmtInt, pct, type Cfg,
  } from './costFns';

  let ti = $state(5); // index into T_STOPS: 4,096
  let preset = $state('gpt2');
  let d = $state(768);
  let h = $state(12);
  let L = $state(12);
  let N = $state(1);
  let b = $state(2);
  let dropout = $state(false);

  const T = $derived(T_STOPS[ti]);
  const cfg = $derived<Cfg>({ T, d, h, L, N, b, dropout });
  const heads = $derived(headOptions(d));

  function applyPreset(id: string) {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    preset = id;
    d = p.d;
    h = p.h;
    L = p.L;
    b = p.b;
  }
  function custom() {
    preset = 'custom';
  }
  function setD(v: number) {
    d = v;
    const opts = headOptions(v);
    if (!opts.includes(h)) h = opts.includes(v / 64) ? v / 64 : opts[opts.length - 1];
    custom();
  }

  // ---- memory chart (log scale from 10 KB to 1 PB) ----
  const W = 330;
  const X0 = 4;
  const X1 = 326;
  const LO = 4;
  const HI = 15;
  const gx = (bytes: number) => X0 + ((Math.min(Math.max(Math.log10(Math.max(bytes, 1)), LO), HI) - LO) / (HI - LO)) * (X1 - X0);
  const rows = $derived([
    { id: 'weights', name: 'Weights, 12·d²·L', bytes: weightBytes(cfg), cls: 'w' },
    { id: 'table1', name: 'One layer’s score table', bytes: oneTableBytes(cfg), cls: 't' },
    { id: 'tables', name: 'T×T tables kept, all layers', bytes: savedTableBytes(cfg), cls: 't' },
    { id: 'other', name: 'Other kept activations', bytes: savedOtherBytes(cfg), cls: 'o' },
    { id: 'total', name: 'Weights + kept', bytes: totalBytes(cfg), cls: 'tot' },
  ]);
  const ROW = 34;
  const TOP = 18;
  const MEM_H = TOP + rows.length * ROW + 24;

  // ---- FLOPs chart (log-log) ----
  const FW = 330;
  const PL = 40;
  const PR = 8;
  const PT = 20;
  const PB = 28;
  const FH = 190;
  const series = $derived(
    T_STOPS.map((t) => {
      const c = { ...cfg, T: t };
      return { t, lin: flopsLinear(c), pair: flopsPairs(c) };
    }),
  );
  const yLo = $derived(Math.floor(Math.log10(Math.min(...series.map((s) => Math.min(s.lin, s.pair))))));
  const yHi = $derived(Math.ceil(Math.log10(Math.max(...series.map((s) => Math.max(s.lin, s.pair))))));
  const fx = (t: number) => PL + ((Math.log2(t) - 7) / 10) * (FW - PL - PR);
  const fy = (v: number) => FH - PB - ((Math.log10(v) - yLo) / (yHi - yLo)) * (FH - PB - PT);
  const path = (key: 'lin' | 'pair') => series.map((s, i) => `${i ? 'L' : 'M'}${fx(s.t).toFixed(1)} ${fy(s[key]).toFixed(1)}`).join(' ');
  const yTicks = $derived(Array.from({ length: yHi - yLo + 1 }, (_, i) => yLo + i).filter((e) => (yHi - yLo <= 8 ? true : (e - yLo) % 2 === 0)));
  const cross = $derived(crossoverT(d));
  const crossInRange = $derived(cross >= 128 && cross <= 131072);

  const status = $derived(
    `T = ${fmtInt(T)}: tables kept ${fmtBytes(savedTableBytes(cfg))}, weights ${fmtBytes(weightBytes(cfg))}; the T² part is ${pct(pairShare(cfg))} of the FLOPs.`,
  );

  function onSlide(e: Event) {
    ti = Number((e.target as HTMLInputElement).value);
  }
</script>

<div class="widget coa" data-testid="coa-root" data-t={T} data-d={d} data-h={h} data-l={L} data-n={N} data-b={b} data-dropout={dropout}>
  <p class="coa-cap">Shape</p>
  <div class="widget-row coa-presets" role="group" aria-label="Model shape">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small coa-btn" aria-pressed={preset === p.id} data-testid={`coa-preset-${p.id}`} onclick={() => applyPreset(p.id)}>{p.name}</button>
    {/each}
  </div>
  <p class="coa-note">{preset === 'custom' ? 'Your own numbers.' : PRESETS.find((p) => p.id === preset)?.note + '.'}</p>

  <div class="coa-slide">
    <label for="coa-t"><span>Sequence length T</span><output for="coa-t" data-testid="coa-t-out">{fmtInt(T)} tokens</output></label>
    <input id="coa-t" type="range" min="0" max={T_STOPS.length - 1} step="1" value={ti} oninput={onSlide} aria-valuetext={`${fmtInt(T)} tokens`} data-testid="coa-t" />
    <div class="coa-ends" aria-hidden="true"><span>128</span><span>131,072</span></div>
  </div>

  <div class="coa-grid">
    <label class="coa-sel"><span>Width d</span>
      <select value={d} onchange={(e) => setD(Number((e.target as HTMLSelectElement).value))} data-testid="coa-d">
        {#each D_OPTIONS as o (o)}<option value={o} selected={o === d}>{o}</option>{/each}
      </select>
    </label>
    <label class="coa-sel"><span>Heads h</span>
      <select value={h} onchange={(e) => { h = Number((e.target as HTMLSelectElement).value); custom(); }} data-testid="coa-h">
        {#each heads as o (o)}<option value={o} selected={o === h}>{o}</option>{/each}
      </select>
    </label>
    <label class="coa-sel"><span>Blocks L</span>
      <select value={L} onchange={(e) => { L = Number((e.target as HTMLSelectElement).value); custom(); }} data-testid="coa-l">
        {#each L_OPTIONS as o (o)}<option value={o} selected={o === L}>{o}</option>{/each}
      </select>
    </label>
    <label class="coa-sel"><span>Batch N</span>
      <select value={N} onchange={(e) => { N = Number((e.target as HTMLSelectElement).value); }} data-testid="coa-n">
        {#each N_OPTIONS as o (o)}<option value={o} selected={o === N}>{o}</option>{/each}
      </select>
    </label>
  </div>
  <div class="coa-opts">
    <div class="coa-og"><span class="coa-cap">Bytes per number</span>
    <div class="widget-row" role="group" aria-label="Bytes per number">
      <button type="button" class="btn btn-small coa-btn" aria-pressed={b === 2} data-testid="coa-b2" onclick={() => { b = 2; custom(); }}>2 (fp16)</button>
      <button type="button" class="btn btn-small coa-btn" aria-pressed={b === 4} data-testid="coa-b4" onclick={() => { b = 4; custom(); }}>4 (fp32)</button>
    </div>
    </div>
    <div class="coa-og"><span class="coa-cap">Dropout</span>
    <div class="widget-row" role="group" aria-label="Dropout">
      <button type="button" class="btn btn-small coa-btn" aria-pressed={!dropout} data-testid="coa-do-off" onclick={() => { dropout = false; }}>Off</button>
      <button type="button" class="btn btn-small coa-btn" aria-pressed={dropout} data-testid="coa-do-on" onclick={() => { dropout = true; }}>On</button>
    </div></div>
  </div>

  <h4 class="coa-h">Weights + kept values: a lower bound for one training step (log scale)</h4>
  <svg viewBox={`0 0 ${W} ${MEM_H}`} class="coa-svg" role="img" aria-label={`Bars of weights and kept values, on a log scale: ${rows.map((r) => `${r.name} ${fmtBytes(r.bytes)}`).join('; ')}.`} data-testid="coa-mem">
    {#each GPU_GB as g (g)}
      <line x1={gx(g * 1e9)} x2={gx(g * 1e9)} y1={TOP - 4} y2={TOP + rows.length * ROW} class="coa-gpu" />
      <text x={gx(g * 1e9)} y={11} text-anchor="middle" class="coa-tick">{g}</text>
    {/each}
    <text x={X0} y={11} class="coa-tick">GB of memory:</text>
    {#each rows as r, i (r.id)}
      {@const y = TOP + i * ROW}
      <text x={X0} y={y + 11} class={`coa-lab ${r.cls === 'tot' ? 'strong' : ''}`}>{r.name}</text>
      <text x={X1} y={y + 11} text-anchor="end" class="coa-val" data-testid={`coa-val-${r.id}`}>{fmtBytes(r.bytes)}{r.bytes > 10 ** HI ? ' (off chart)' : ''}</text>
      <rect x={X0} y={y + 16} width={Math.max(2, gx(r.bytes) - X0)} height="10" class={`coa-bar ${r.cls}`} />
    {/each}
    {#each [4, 6, 9, 12, 15] as e (e)}
      <text x={gx(10 ** e)} y={TOP + rows.length * ROW + 14} text-anchor={e === 15 ? 'end' : e === 4 ? 'start' : 'middle'} class="coa-tick">{e === 4 ? '10 KB' : e === 6 ? '1 MB' : e === 9 ? '1 GB' : e === 12 ? '1 TB' : '1 PB'}</text>
    {/each}
  </svg>
  <p class="coa-note">Dashed lines mark 4, 16 and 80 GB. A bar's length is the logarithm of its size, so each tick on the bottom is 1000 times the one before.</p>

  <ul class="coa-fit" aria-label="Lower bound against 4, 16 and 80 GB" data-testid="coa-fit">
    {#each GPU_GB as g (g)}
      {@const ok = fits(cfg, g)}
      <li class={ok ? 'ok' : 'no'} data-gb={g} data-fits={ok}><span class="sym" aria-hidden="true">{ok ? '✓' : '✕'}</span> <strong>{ok ? 'Under' : 'Over'}</strong> {g} GB</li>
    {/each}
  </ul>
  <p class="coa-note">These are lower bounds: gradients, optimiser numbers, the output layer and the embedding table are not counted, so a bar under 4 GB does not mean that the step fits in 4 GB.</p>

  <h4 class="coa-h">FLOPs of one forward pass (log scale)</h4>
  <svg viewBox={`0 0 ${FW} ${FH}`} class="coa-svg" role="img" aria-label={`Two lines against T on log scales. Linear part ${fmtFlops(flopsLinear(cfg))}, T squared part ${fmtFlops(flopsPairs(cfg))} at T = ${fmtInt(T)}; they are equal at T = 6 times the model width = ${fmtInt(cross)}.`} data-testid="coa-flops">
    {#each yTicks as e (e)}
      <line x1={PL} x2={FW - PR} y1={fy(10 ** e)} y2={fy(10 ** e)} class="coa-grid-l" />
      <text x={PL - 4} y={fy(10 ** e) + 3} text-anchor="end" class="coa-tick">10<tspan dy="-3.5" font-size="7">{e}</tspan></text>
    {/each}
    {#each [128, 1024, 8192, 65536] as t (t)}
      <text x={fx(t)} y={FH - PB + 13} text-anchor="middle" class="coa-tick">{fmtInt(t)}</text>
    {/each}
    <text x={(PL + FW - PR) / 2} y={FH - 3} text-anchor="middle" class="coa-tick">T, tokens (log scale)</text>
    <path d={path('lin')} class="coa-line lin" />
    <path d={path('pair')} class="coa-line pair" />
    {#if crossInRange}
      <line x1={fx(cross)} x2={fx(cross)} y1={PT} y2={FH - PB} class="coa-cross" />
      <text x={fx(cross)} y={PT + 9} text-anchor={cross > 20000 ? 'end' : 'start'} dx={cross > 20000 ? -3 : 3} class="coa-tick strong halo" data-testid="coa-cross-lab">6d = {fmtInt(cross)}</text>
    {/if}
    <line x1={fx(T)} x2={fx(T)} y1={PT} y2={FH - PB} class="coa-now" />
    <text x={fx(T)} y={PT - 6} text-anchor={ti > 7 ? 'end' : 'start'} class="coa-tick strong halo">T = {fmtInt(T)}</text>
    <circle cx={fx(T)} cy={fy(flopsLinear(cfg))} r="4" class="coa-dot lin" />
    <rect x={fx(T) - 4} y={fy(flopsPairs(cfg)) - 4} width="8" height="8" class="coa-dot pair" />
  </svg>
  <dl class="coa-nums">
    <dt><svg class="sw" viewBox="0 0 26 10" aria-hidden="true"><line x1="0" x2="26" y1="5" y2="5" class="coa-line lin" /><circle cx="13" cy="5" r="4" class="coa-dot lin" /></svg> Linear part (projections and feed-forward), 24·T·d²·L·N</dt>
    <dd data-testid="coa-flin">{fmtFlops(flopsLinear(cfg))}</dd>
    <dt><svg class="sw" viewBox="0 0 26 10" aria-hidden="true"><line x1="0" x2="26" y1="5" y2="5" class="coa-line pair" /><rect x="9" y="1" width="8" height="8" class="coa-dot pair" /></svg> T² part (QKᵀ and weights×V), 4·T²·d·L·N</dt>
    <dd data-testid="coa-fpair">{fmtFlops(flopsPairs(cfg))}</dd>
    <dt>Share of the T² part, T/(T + 6d)</dt>
    <dd data-testid="coa-share">{pct(pairShare(cfg))}</dd>
  </dl>
  <p class="coa-note">Equal at T = 6·d = {fmtInt(cross)} (d is the model width). The kept T×T tables pass the other kept activations at T ≈ <span data-testid="coa-over-other">{fmtInt(tableOvertakesOther(cfg))}</span> and the weights at T ≈ <span data-testid="coa-over-weights">{fmtInt(tableOvertakesWeights(cfg))}</span>.</p>
  <p class="coa-sr" aria-live="polite" data-testid="coa-status">{status}</p>
</div>

<style>
  .coa { max-width: 36rem; margin-inline: auto; --on: #ffffff; }
  :global([data-theme='dark']) .coa { --on: #0b1020; }
  .coa button:focus-visible, .coa select:focus-visible, .coa input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .coa-cap { margin: 0.2rem 0 0; font-size: 0.82rem; font-weight: 600; color: var(--text-muted); }
  .coa-note { margin: 0.3rem 0 0; font-size: 0.8rem; color: var(--text-muted); }
  .coa-h { margin: 0.9rem 0 0.2rem; font-size: 0.92rem; }
  .coa .btn[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--on); }
  .coa-btn { min-height: 44px; }
  .coa-presets { margin-top: 0.25rem; }
  .coa-slide { display: grid; gap: 0.1rem; margin-top: 0.5rem; }
  .coa-slide label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .coa-slide output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); color: var(--accent); }
  .coa-slide input { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); touch-action: pan-y; }
  .coa-ends { display: flex; justify-content: space-between; font-size: 0.72rem; color: var(--text-muted); }
  .coa-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.4rem 0.5rem; margin-top: 0.5rem; }
  .coa-sel { display: grid; gap: 0.1rem; font-size: 0.74rem; font-weight: 600; }
  .coa-sel select { min-height: 44px; font: inherit; font-size: 0.9rem; padding: 0 0.2rem; background: var(--bg-elev); color: var(--text); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); }
  .coa-opts { display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; margin-top: 0.4rem; }
  .coa-og { display: grid; gap: 0.1rem; }
  .coa-svg { display: block; width: 100%; height: auto; margin-top: 0.2rem; }
  .coa-tick { font-size: 9px; fill: var(--text-muted); }
  .coa-tick.strong { fill: var(--text); font-weight: 700; }
  .coa-lab { font-size: 10.5px; fill: var(--text); }
  .coa-lab.strong { font-weight: 700; }
  .coa-lab.lin { fill: var(--c-value); font-weight: 700; }
  .coa-lab.pair { fill: var(--c-second); font-weight: 700; }
  .coa-val { font-size: 10.5px; fill: var(--text); font-weight: 700; font-family: var(--font-mono); }
  .coa-bar.w { fill: var(--c-value); }
  .coa-bar.t { fill: var(--c-second); }
  .coa-bar.o { fill: var(--c-neutral); }
  .coa-bar.tot { fill: var(--text); }
  .coa-gpu { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 3 3; }
  .coa-grid-l { stroke: var(--c-grid); stroke-width: 0.5; }
  .coa-line { fill: none; stroke-width: 2.2; }
  .coa-line.lin { stroke: var(--c-value); }
  .coa-line.pair { stroke: var(--c-second); stroke-dasharray: 6 3; }
  .coa-cross { stroke: var(--text); stroke-width: 1; stroke-dasharray: 2 3; }
  .coa-now { stroke: var(--text-muted); stroke-width: 1.5; }
  .coa-dot.lin { fill: var(--c-value); }
  .coa-dot.pair { fill: var(--c-second); }
  .coa-fit { display: flex; flex-wrap: wrap; gap: 0.3rem 0.5rem; margin: 0.5rem 0 0; padding: 0; list-style: none; }
  .coa-fit li { padding: 0.2rem 0.5rem; border-radius: var(--radius-sm); border: 2px solid; font-size: 0.84rem; }
  .coa-fit li.ok { border-color: var(--c-good); }
  .coa-fit li.no { border-color: var(--c-bad); }
  .coa-fit .sym { font-weight: 700; }
  .coa-fit .ok .sym { color: var(--c-good); }
  .coa-fit .no .sym { color: var(--c-bad); }
  .coa-nums { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.2rem 0.6rem; margin: 0.4rem 0 0; font-size: 0.84rem; }
  .coa-nums dt { margin: 0; }
  .coa-nums dd { margin: 0; font-family: var(--font-mono); font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
  .sw { width: 26px; height: 10px; vertical-align: middle; }
  .coa-tick.halo { paint-order: stroke; stroke: var(--bg-elev); stroke-width: 3px; }
  .coa-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  :global(html[data-lite='true']) .coa * { transition: none; animation: none; }
</style>
