<script lang="ts">
  // P10.B3 signature widget: a compute budget C (log slider) in, three allocations of parameters N and tokens D out.
  //   fit:    Hoffmann et al. 2022, Eq. (4) with the Approach 3 coefficients of Eq. (10), C = 6 N D
  //   20x:    the rule of thumb D = 20 N (Chinchilla: 1.4T tokens / 70B parameters), C = 6 N D
  //   kaplan: Kaplan et al. 2020, N = 1.3e9 * (C / 8.64e19)^0.73 (Table 6), D = C / (6 N)
  // The loss is always the Approach 3 fit of Hoffmann et al. (an extrapolation, on MassiveText), also for the Kaplan allocation.
  import Slider from '../kit/Slider.svelte';
  import { approach3, ruleOfTwenty, kaplanAlloc, hoffmannLoss, MODELS, GOPHER_FLOPS, sci, human } from './ScalingLawsMath';

  const LO = 18;
  const HI = 26;
  let logC = $state(Math.log10(GOPHER_FLOPS));
  let modelId = $state('');
  const C = $derived(Math.pow(10, logC));

  type Alloc = { key: string; short: string; name: string; glyph: string; N: number; D: number; L: number };
  function make(key: string, short: string, name: string, glyph: string, a: { N: number; D: number }): Alloc {
    return { key, short, name, glyph, N: a.N, D: a.D, L: hoffmannLoss(a.N, a.D) };
  }
  const allocs = $derived<Alloc[]>([
    make('fit', 'Eq. 10', 'Eq. 4 with the rounded Eq. 10 constants', '●', approach3(C)),
    make('r20', '20×', '20 tokens per parameter', '■', ruleOfTwenty(C)),
    make('kap', 'Kaplan', 'Kaplan et al. 2020', '◆', kaplanAlloc(C)),
  ]);
  const fit = $derived(allocs[0]);
  const r20 = $derived(allocs[1]);
  const kap = $derived(allocs[2]);
  const model = $derived(MODELS.find((m) => m.id === modelId));

  function setLog(v: number) {
    logC = Math.min(HI, Math.max(LO, v));
    modelId = '';
  }
  function pickModel(id: string) {
    modelId = id;
    const m = MODELS.find((q) => q.id === id);
    if (m) logC = Math.min(HI, Math.max(LO, Math.log10(6 * m.N * m.D)));
  }
  const presets = [
    { key: 'small', name: '1e20', c: 1e20 },
    { key: 'mid', name: '1e22', c: 1e22 },
    { key: 'gopher', name: 'Gopher budget 5.76e23', c: GOPHER_FLOPS },
    { key: 'big', name: '1e25', c: 1e25 },
  ];

  // ---- chart 1: tokens D against parameters N, both log10 -------------------------------
  let cw = $state(320);
  const H1 = 250;
  const P = { l: 42, r: 12, t: 18, b: 42 };
  const X1: [number, number] = [7, 13];
  const Y1: [number, number] = [9, 14.5];
  const x1 = (le: number) => P.l + ((le - X1[0]) / (X1[1] - X1[0])) * (cw - P.l - P.r);
  const y1 = (le: number) => P.t + ((Y1[1] - le) / (Y1[1] - Y1[0])) * (H1 - P.t - P.b);
  const tickX = [7, 8, 9, 10, 11, 12, 13];
  const tickY = [9, 10, 11, 12, 13, 14];
  const unitLabel = (e: number) => (e >= 12 ? `${10 ** (e - 12)}T` : e >= 9 ? `${10 ** (e - 9)}B` : `${10 ** (e - 6)}M`);
  const lg = Math.log10;
  // iso-compute line: log D = log C - log 6 - log N
  const isoY = (le: number) => logC - lg(6) - le;
  const isoLine = $derived(`${x1(X1[0])},${y1(isoY(X1[0]))} ${x1(X1[1])},${y1(isoY(X1[1]))}`);
  const frontier = (f: (c: number) => { N: number; D: number }) => {
    const out: string[] = [];
    for (let i = 0; i <= 40; i++) {
      const c = Math.pow(10, LO + ((HI - LO) * i) / 40);
      const a = f(c);
      out.push(`${x1(lg(a.N)).toFixed(1)},${y1(lg(a.D)).toFixed(1)}`);
    }
    return out.join(' ');
  };
  const fFit = frontier(approach3);
  const fR20 = frontier(ruleOfTwenty);
  const fKap = frontier(kaplanAlloc);

  // ---- chart 2: predicted loss along the iso-compute line --------------------------------
  const H2 = 180;
  const P2 = { l: 46, r: 12, t: 16, b: 42 };
  const nStar = $derived(lg(fit.N));
  const X2 = $derived<[number, number]>([nStar - 2, nStar + 2]);
  const lossAt = (le: number) => hoffmannLoss(Math.pow(10, le), C / (6 * Math.pow(10, le)));
  const curve2 = $derived(Array.from({ length: 121 }, (_, i) => {
    const le = X2[0] + ((X2[1] - X2[0]) * i) / 120;
    return { le, L: lossAt(le) };
  }));
  const Y2 = $derived.by<[number, number]>(() => {
    const lo = Math.min(fit.L, r20.L, kap.L) - 0.03;
    const hi = Math.max(fit.L, r20.L, kap.L, fit.L + 0.25) + 0.08;
    return [lo, hi];
  });
  const x2 = (le: number) => P2.l + ((le - X2[0]) / (X2[1] - X2[0])) * (cw - P2.l - P2.r);
  const y2 = (v: number) => P2.t + ((Y2[1] - v) / (Y2[1] - Y2[0])) * (H2 - P2.t - P2.b);
  const line2 = $derived(curve2.map((q) => `${x2(q.le).toFixed(1)},${Math.max(P2.t - 40, Math.min(H2, y2(q.L))).toFixed(1)}`).join(' '));
  const yTicks2 = $derived.by(() => {
    const step = Y2[1] - Y2[0] > 0.8 ? 0.2 : 0.1;
    const out: number[] = [];
    for (let v = Math.ceil(Y2[0] / step) * step; v <= Y2[1]; v += step) out.push(Math.round(v * 100) / 100);
    return out;
  });
  const xTicks2 = $derived(Array.from({ length: 5 }, (_, i) => Math.ceil(X2[0]) + i).filter((e) => e >= X2[0] && e <= X2[1]));

  const gap = (a: Alloc, b: Alloc) => a.N / b.N;
  const rf = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toPrecision(2));
  const modelRatio = $derived(model ? model.D / model.N / 20 : 0);
  const extrap = $derived(C > 3e21);
</script>

<div class="widget cbc" data-testid="cbc-root" data-logc={logC.toFixed(3)} data-fit-n={fit.N} data-fit-d={fit.D} data-fit-l={fit.L.toFixed(4)} data-r20-n={r20.N} data-r20-l={r20.L.toFixed(4)} data-kap-n={kap.N} data-kap-d={kap.D} data-kap-l={kap.L.toFixed(4)}>
  <p class="widget-title">Compute budget to parameters and tokens</p>
  <div class="widget-row" role="group" aria-label="Example budgets in FLOPs">
    {#each presets as ex (ex.key)}
      <button type="button" class="btn btn-small" class:active={Math.abs(logC - lg(ex.c)) < 0.005 && !modelId} aria-pressed={Math.abs(logC - lg(ex.c)) < 0.005 && !modelId} data-testid={`cbc-p-${ex.key}`} onclick={() => setLog(lg(ex.c))}>{ex.name}</button>
    {/each}
  </div>
  <div class="widget-controls">
    <Slider label="Compute budget C (FLOPs)" value={logC} min={LO} max={HI} step={0.01} digits={2} format={() => sci(C)} oninput={(v) => setLog(v)} />
    <label class="sel"><span>Or start from a published model (sets C to its 6ND)</span>
      <select value={modelId} data-testid="cbc-model" onchange={(e) => pickModel((e.currentTarget as HTMLSelectElement).value)}>
        <option value="">none</option>
        {#each MODELS as m (m.id)}<option value={m.id}>{m.name}: {human(m.N)} parameters, {human(m.D)} tokens</option>{/each}
      </select>
    </label>
  </div>

  <table class="allocs" data-testid="cbc-table">
    <thead>
      <tr><th></th>{#each allocs as a (a.key)}<th class={`k-${a.key}`}><span class="glyph" aria-hidden="true">{a.glyph}</span> {a.short}</th>{/each}</tr>
    </thead>
    <tbody>
      <tr><th scope="row">parameters N</th>{#each allocs as a (a.key)}<td data-testid={`cbc-n-${a.key}`}>{human(a.N)}</td>{/each}</tr>
      <tr><th scope="row">tokens D</th>{#each allocs as a (a.key)}<td data-testid={`cbc-d-${a.key}`}>{human(a.D)}</td>{/each}</tr>
      <tr><th scope="row">tokens per parameter</th>{#each allocs as a (a.key)}<td data-testid={`cbc-r-${a.key}`}>{rf(a.D / a.N)}</td>{/each}</tr>
      <tr><th scope="row">predicted loss</th>{#each allocs as a (a.key)}<td class="loss" data-testid={`cbc-l-${a.key}`}>{a.L.toFixed(3)}</td>{/each}</tr>
    </tbody>
  </table>
  <p class="widget-hint"><span class="glyph k-fit" aria-hidden="true">●</span> Eq. 10: Hoffmann et al. Eq. 4 with the rounded Eq. 10 constants (not the paper's own Approach 3 output). <span class="glyph k-r20" aria-hidden="true">■</span> 20 tokens per parameter. <span class="glyph k-kap" aria-hidden="true">◆</span> Kaplan et al. Table 6. All obey C = 6ND.</p>

  <p class="chart-title">Where the budget can go: tokens against parameters (both axes log)</p>
  <div class="chart" bind:clientWidth={cw}>
    <svg viewBox={`0 0 ${cw} ${H1}`} width="100%" height={H1} role="img"
      aria-label={`Training tokens against parameters on log axes. The straight line is every split of the budget C = ${sci(C)} FLOPs. Markers on it: fit ${human(fit.N)} parameters and ${human(fit.D)} tokens, 20 per parameter ${human(r20.N)} and ${human(r20.D)}, Kaplan ${human(kap.N)} and ${human(kap.D)}. Grey circles are published models.`}>
      <defs><clipPath id="cbc-clip1"><rect x={P.l} y={P.t} width={Math.max(0, cw - P.l - P.r)} height={H1 - P.t - P.b} /></clipPath></defs>
      <g class="grid">
        {#each tickX as e (e)}<line x1={x1(e)} x2={x1(e)} y1={P.t} y2={H1 - P.b} />{/each}
        {#each tickY as e (e)}<line x1={P.l} x2={cw - P.r} y1={y1(e)} y2={y1(e)} />{/each}
      </g>
      <g class="axes">
        {#each tickX as e (e)}<text x={x1(e)} y={H1 - P.b + 15} text-anchor="middle">{unitLabel(e)}</text>{/each}
        {#each tickY as e (e)}<text x={P.l - 5} y={y1(e) + 4} text-anchor="end">{unitLabel(e)}</text>{/each}
        <text class="axis-label" x={(cw + P.l - P.r) / 2} y={H1 - 4} text-anchor="middle">parameters N</text>
        <text class="axis-label" x={P.l} y={P.t - 6}>tokens D</text>
      </g>
      <g clip-path="url(#cbc-clip1)">
        <polyline class="fr f-fit" points={fFit} />
        <polyline class="fr f-r20" points={fR20} />
        <polyline class="fr f-kap" points={fKap} />
        <polyline class="iso" points={isoLine} data-testid="cbc-iso" />
        {#each MODELS as m (m.id)}
          <circle class="pub" class:sel={m.id === modelId} cx={x1(lg(m.N))} cy={y1(lg(m.D))} r={m.id === modelId ? 6 : 3.6} />
        {/each}
        <circle class="mk m-fit" cx={x1(lg(fit.N))} cy={y1(lg(fit.D))} r="6.5" />
        <rect class="mk m-r20" x={x1(lg(r20.N)) - 5.5} y={y1(lg(r20.D)) - 5.5} width="11" height="11" />
        <path class="mk m-kap" d={`M ${x1(lg(kap.N))} ${y1(lg(kap.D)) - 8} l 8 8 l -8 8 l -8 -8 z`} />
      </g>
      {#if model}
        <text class="mlabel" x={Math.min(cw - P.r - 4, x1(lg(model.N)) + 9)} y={Math.max(P.t + 12, y1(lg(model.D)) - 8)} text-anchor={x1(lg(model.N)) > cw - 90 ? 'end' : 'start'}>{model.name}</text>
      {/if}
    </svg>
  </div>
  <p class="widget-hint">Black line: every split of the budget. Thin lines: where each rule goes as the budget grows (a marker can fall off the chart at large budgets). <span class="pubkey">○</span> Published models at their reported N and D.</p>

  <p class="chart-title">Predicted loss for every split of this budget</p>
  <div class="chart">
    <svg viewBox={`0 0 ${cw} ${H2}`} width="100%" height={H2} role="img"
      aria-label={`Predicted loss of the Hoffmann fit along the line of constant compute, against parameters. The minimum is at ${human(fit.N)} parameters with loss ${fit.L.toFixed(3)}. The 20-per-parameter rule gives ${r20.L.toFixed(3)}, Kaplan's allocation ${kap.L.toFixed(3)}.`}>
      <defs><clipPath id="cbc-clip2"><rect x={P2.l} y={P2.t} width={Math.max(0, cw - P2.l - P2.r)} height={H2 - P2.t - P2.b} /></clipPath></defs>
      <g class="grid">
        {#each xTicks2 as e (e)}<line x1={x2(e)} x2={x2(e)} y1={P2.t} y2={H2 - P2.b} />{/each}
        {#each yTicks2 as v (v)}<line x1={P2.l} x2={cw - P2.r} y1={y2(v)} y2={y2(v)} />{/each}
      </g>
      <g class="axes">
        {#each xTicks2 as e (e)}<text x={x2(e)} y={H2 - P2.b + 15} text-anchor="middle">{unitLabel(e)}</text>{/each}
        {#each yTicks2 as v (v)}<text x={P2.l - 5} y={y2(v) + 4} text-anchor="end">{v.toFixed(2)}</text>{/each}
        <text class="axis-label" x={(cw + P2.l - P2.r) / 2} y={H2 - 4} text-anchor="middle">parameters N (tokens follow from C = 6ND)</text>
        <text class="axis-label" x={P2.l} y={P2.t - 5}>predicted loss</text>
      </g>
      <g clip-path="url(#cbc-clip2)">
        <polyline class="valley" points={line2} data-testid="cbc-valley" />
        <circle class="mk m-fit" cx={x2(lg(fit.N))} cy={y2(fit.L)} r="6.5" />
        <rect class="mk m-r20" x={x2(lg(r20.N)) - 5.5} y={y2(r20.L) - 5.5} width="11" height="11" />
        <path class="mk m-kap" d={`M ${x2(lg(kap.N))} ${y2(kap.L) - 8} l 8 8 l -8 8 l -8 -8 z`} />
      </g>
    </svg>
  </div>

  <div class="readouts">
    <div>fit versus Kaplan: <b data-testid="cbc-gap">{rf(gap(kap, fit))}</b> times the fit's parameters is Kaplan's N; its predicted loss is <b data-testid="cbc-dl">{(kap.L - fit.L).toFixed(3)}</b> higher</div>
    {#if model}
      <div data-testid="cbc-model-info">{model.name} ({model.source}): C = 6ND = <b>{sci(6 * model.N * model.D)}</b>; it uses <b>{rf(model.D / model.N)}</b> tokens per parameter, <b>{rf(modelRatio)}</b> times the 20-per-parameter rule.</div>
    {/if}
  </div>
  {#if extrap}
    <p class="status warn" data-testid="cbc-extrap">Extrapolation: the IsoFLOP runs behind the fit stop at 3e21 FLOPs (Hoffmann et al., Section 3.2). Beyond that every number is a projection, and the rules disagree most.</p>
  {/if}
  <p class="widget-hint">Loss: Hoffmann et al. Eq. 10 (their data and tokenizer), applied to all three splits. A projection from a fitted formula, not an experiment, and not comparable with another model's measured loss.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sel { display: grid; gap: 0.2rem; font-size: 0.9rem; font-weight: 600; min-width: 0; }
  .sel select { width: 100%; min-height: 40px; font: inherit; font-weight: 400; padding: 0.3rem 0.4rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg); color: var(--text); }
  .allocs { width: 100%; border-collapse: collapse; margin: 0.8rem 0 0; font-size: 0.86rem; font-variant-numeric: tabular-nums; }
  .allocs th, .allocs td { padding: 0.3rem 0.35rem; text-align: right; border-bottom: 1px solid var(--border); }
  .allocs th[scope='row'], .allocs thead th:first-child { text-align: left; font-weight: 600; width: 32%; }
  .allocs td { font-family: var(--font-mono); font-weight: 600; }
  .allocs thead th { font-size: 0.82rem; white-space: nowrap; }
  .allocs td.loss { color: var(--c-value); }
  .k-fit, .m-fit { color: var(--c-value); }
  .k-r20 { color: var(--text); }
  .k-kap { color: var(--c-second); }
  .glyph { font-size: 0.9em; }
  .chart-title { font-weight: 700; font-size: 0.88rem; margin: 1rem 0.25rem 0.2rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axes text { fill: var(--text-muted); font-size: 11px; font-variant-numeric: tabular-nums; }
  .axes .axis-label { font-style: italic; font-weight: 600; font-size: 12px; }
  .iso { fill: none; stroke: var(--text); stroke-width: 2; }
  .fr { fill: none; stroke-width: 1.5; stroke-dasharray: 3 3; opacity: 0.8; }
  .f-fit { stroke: var(--c-value); }
  .f-r20 { stroke: var(--text-muted); }
  .f-kap { stroke: var(--c-second); }
  .pub { fill: none; stroke: var(--c-neutral); stroke-width: 1.6; }
  .pub.sel { stroke: var(--text); stroke-width: 2.5; fill: var(--bg-elev); }
  .pubkey { color: var(--c-neutral); font-weight: 700; }
  .mlabel { fill: var(--text); font-size: 11.5px; font-weight: 700; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 3px; }
  .mk { stroke: var(--bg-elev); stroke-width: 1.5; }
  .m-fit { fill: var(--c-value); }
  .m-r20 { fill: var(--text); }
  .m-kap { fill: var(--c-second); }
  .valley { fill: none; stroke: var(--text-muted); stroke-width: 2; }
  .readouts { font-family: var(--font-sans); font-size: 0.85rem; }
  .readouts b { color: var(--c-value); font-family: var(--font-mono); }
</style>
