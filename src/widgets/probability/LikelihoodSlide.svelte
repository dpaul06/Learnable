<script lang="ts">
  // P1.D10: slide a Gaussian over a small data set. Each data point gets a bar (the density the curve gives it);
  // the log-likelihood is the sum of the logs of those bars, plotted against mu or against sigma.
  import Plot, { type Scales } from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, clamp } from '../kit/math';
  import { GAUSS_PRESETS, SIGMA_MIN, dens, lnDens, logLik, mean, sumSq, bestSigma, sciFromLn } from './likelihoodMath';

  let { initial = 'six' }: { initial?: string } = $props();
  const first = GAUSS_PRESETS.find((p) => p.key === initial) ?? GAUSS_PRESETS[0];

  let key = $state(first.key);
  let mu = $state(first.mu0);
  let sigma = $state(first.sigma0);
  let tab = $state<'mu' | 'sigma'>('mu');

  const P = $derived(GAUSS_PRESETS.find((p) => p.key === key)!);
  const data = $derived(P.data);
  const N = $derived(data.length);
  const xbar = $derived(mean(data));
  const degenerate = $derived(sumSq(data, xbar) < 1e-12); // every value identical: no best sigma
  const sigHat = $derived(degenerate ? 0 : bestSigma(data, xbar)); // the 1/N standard deviation
  const sigHatN1 = $derived(degenerate ? 0 : Math.sqrt(sumSq(data, xbar) / (N - 1)));
  const LLmax = $derived(degenerate ? Infinity : logLik(data, xbar, sigHat));

  const LL = $derived(logLik(data, mu, sigma));
  const lnp = $derived(data.map((x) => lnDens(x, mu, sigma)));
  const dp = $derived(data.map((x) => dens(x, mu, sigma)));
  const sigStar = $derived(bestSigma(data, mu)); // best sigma for the current mu
  const peak = $derived(dens(mu, mu, sigma));
  const gap = $derived(LL - LLmax);

  const TOL = 0.005;
  const atMuBest = $derived(Math.abs(mu - xbar) < TOL);
  const atMLE = $derived(!degenerate && atMuBest && Math.abs(sigma - sigHat) < TOL);

  // ---------- axes
  const xr = $derived<[number, number]>(P.xr);
  const TIERS = [0.8, 1.6, 3.2, 6.4, 9];
  const ytop = $derived(TIERS.find((t) => t >= peak * 1.08) ?? 9);

  const NG = 240;
  const gridX = $derived(Array.from({ length: NG + 1 }, (_, i) => xr[0] + ((xr[1] - xr[0]) * i) / NG));
  const gridS = $derived(Array.from({ length: NG + 1 }, (_, i) => SIGMA_MIN + ((P.sigMax - SIGMA_MIN) * i) / NG));
  const curveTop = $derived(gridX.map((x) => dens(x, mu, sigma)));

  // lower plot: log-likelihood against mu (sigma fixed) or against sigma (mu fixed)
  const lowerXs = $derived(tab === 'mu' ? gridX : gridS);
  const lowerYs = $derived(tab === 'mu' ? gridX.map((m) => logLik(data, m, sigma)) : gridS.map((s) => logLik(data, mu, s)));
  const lowerTopRaw = $derived(Math.max(...lowerYs, tab === 'mu' ? logLik(data, xbar, sigma) : sigStar >= SIGMA_MIN && sigStar <= P.sigMax ? logLik(data, mu, sigStar) : -Infinity));
  const lowerBotRaw = $derived(Math.min(...lowerYs));
  const lowY = $derived.by<[number, number]>(() => {
    const top = lowerTopRaw;
    const bot = Math.max(lowerBotRaw, top - 40, top - 1e9);
    const lo = Math.min(bot, top - 3);
    return [lo, top + 0.12 * (top - lo)];
  });
  const lowerCoord = $derived(tab === 'mu' ? mu : sigma);
  const bestCoord = $derived(tab === 'mu' ? xbar : sigStar);
  const bestShown = $derived(tab === 'mu' || (sigStar >= SIGMA_MIN && sigStar <= P.sigMax));
  const bestLL = $derived(tab === 'mu' ? logLik(data, xbar, sigma) : logLik(data, mu, Math.max(sigStar, 1e-9)));
  const lowerLimit = $derived<[number, number]>(tab === 'mu' ? xr : [SIGMA_MIN, P.sigMax]);
  const belowPlot = $derived(LL < lowY[0]);

  // ---------- text
  const sgn = (v: number) => (v > 0 ? 'right' : 'left');
  const smallest = $derived.by(() => {
    let j = 0;
    lnp.forEach((d, i) => { if (d < lnp[j]) j = i; });
    return { i: j, x: data[j], ln: lnp[j] };
  });
  const status = $derived.by(() => {
    const ll = fmt(LL, 2);
    if (degenerate) {
      if (atMuBest) {
        return `All ${N} values are ${fmt(xbar, 2)}, so a curve centred there gives every point the same tall bar, ${fmt(peak, 3)}. A narrower curve makes the bars taller still: each halving of σ adds ${N} ln 2 = ${fmt(N * Math.LN2, 2)} to the log-likelihood. There is no best σ (the maximum is infinitely narrow), so the maximum-likelihood fit is degenerate. The slider stops at σ = ${SIGMA_MIN}, and the jump button goes there. Density values above 1 are fine: they are heights, not probabilities.`;
      }
      return `The points all sit at ${fmt(xbar, 2)}, but the curve is centred at ${fmt(mu, 2)}, so every bar is short. Move μ to ${fmt(xbar, 2)} first, then shrink σ and watch the log-likelihood rise without limit.`;
    }
    if (atMLE) {
      return `This is the maximum: μ = x̄ = ${fmt(xbar, 2)} and σ = ${fmt(sigHat, 4)}, the standard deviation that divides by N = ${N}. The log-likelihood is ${ll}, and no other μ or σ gives more. The (N − 1) version, ${fmt(sigHatN1, 4)}, is a little larger and gives a slightly lower log-likelihood.`;
    }
    const muPart = atMuBest
      ? `μ is at the sample mean ${fmt(xbar, 2)}, the best centre for any σ.`
      : `μ = ${fmt(mu, 2)} is ${fmt(Math.abs(mu - xbar), 2)} to the ${sgn(mu - xbar)} of the sample mean ${fmt(xbar, 2)}; the best centre is x̄ whatever σ is.`;
    const sigPart = Math.abs(sigma - sigStar) < TOL
      ? `σ is the best width for this centre (${fmt(sigStar, 3)}).`
      : sigma < sigStar
        ? `The curve is narrower than the best width for this centre (${fmt(sigStar, 3)}): the point at ${fmt(smallest.x, 2)} gets only ${sciFromLn(smallest.ln, 2)}, which drags the sum of logs down.`
        : `The curve is wider than the best width for this centre (${fmt(sigStar, 3)}): the probability is spread thin, so every bar is low.`;
    const clip = belowPlot ? ' The point is below the bottom of the lower plot.' : '';
    return `${muPart} ${sigPart} The log-likelihood is ${ll}, which is ${fmt(-gap, 2)} below the best possible ${fmt(LLmax, 2)}.${clip}`;
  });

  // ---------- interaction
  const roundTo = (v: number) => Number(v.toFixed(4));
  function setMu(v: number) { mu = roundTo(clamp(v, P.xr[0], P.xr[1])); }
  function setSigma(v: number) { sigma = roundTo(clamp(v, SIGMA_MIN, P.sigMax)); }
  let dragging: 'top' | 'low' | null = null;
  function down(e: PointerEvent, s: Scales, which: 'top' | 'low') {
    dragging = which;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    move(e, s, which);
    e.preventDefault();
  }
  function move(e: PointerEvent, s: Scales, which: 'top' | 'low') {
    if (dragging !== which) return;
    const x = s.toData(e).x;
    if (which === 'top' || tab === 'mu') setMu(x);
    else setSigma(x);
  }
  function up(e: PointerEvent) {
    dragging = null;
    (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
  }
  function keys(e: KeyboardEvent) {
    const step = 0.05, big = 0.5;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setMu(mu + step);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setMu(mu - step);
    else if (e.key === 'PageUp') setMu(mu + big);
    else if (e.key === 'PageDown') setMu(mu - big);
    else if (e.key === 'Home') setMu(P.xr[0]);
    else if (e.key === 'End') setMu(P.xr[1]);
    else return;
    e.preventDefault();
  }
  function choose(k: string) {
    const p = GAUSS_PRESETS.find((q) => q.key === k)!;
    key = k;
    mu = p.mu0;
    sigma = p.sigma0;
  }
  const bestMu = () => setMu(xbar);
  const bestSig = () => setSigma(sigStar);
  const jump = () => { setMu(xbar); setSigma(degenerate ? SIGMA_MIN : sigHat); };

  const polyline = (s: Scales, xs: number[], ys: number[], yc: (v: number) => number) => xs.map((x, i) => `${s.sx(x)},${yc(ys[i])}`).join(' ');
  const likStr = $derived(sciFromLn(LL, 2));
</script>

<div class="widget ls" data-preset={key} data-mu={String(mu)} data-sigma={String(sigma)} data-tab={tab}>
  <p class="widget-title">Slide a Gaussian over the data</p>

  <div class="widget-row presets" role="group" aria-label="Data set">
    {#each GAUSS_PRESETS as p (p.key)}
      <button type="button" class="btn btn-small" class:active={key === p.key} aria-pressed={key === p.key} data-testid={`ls-p-${p.key}`} onclick={() => choose(p.key)}>{p.name}</button>
    {/each}
  </div>
  <p class="widget-hint" data-testid="ls-desc">{P.desc} The curve is a Gaussian with centre μ and spread σ.</p>

  <Plot x={xr} y={[0, ytop]} aspect={0.5} minHeight={170} maxHeight={250} grid={false}
    pad={{ top: 10, right: 14, bottom: 24, left: 40 }} xLabel="x"
    label={`The data points on a line and a Gaussian curve with mean ${fmt(mu, 2)} and standard deviation ${fmt(sigma, 2)}. Each point has a vertical bar up to the curve; the log-likelihood is ${fmt(LL, 2)}.`}>
    {#snippet children(s)}
      <line class="xbar" x1={s.sx(xbar)} x2={s.sx(xbar)} y1={s.box.top} y2={s.box.bottom} />
      <line class="mline" x1={s.sx(mu)} x2={s.sx(mu)} y1={s.sy(peak)} y2={s.box.bottom} />
      <polyline class="curve" points={polyline(s, gridX, curveTop, s.sy)} />
      {#each data as x, i (i)}
        <line class="dbar" x1={s.sx(x)} x2={s.sx(x)} y1={s.sy(0)} y2={s.sy(dp[i])} />
        <circle class="dtop" cx={s.sx(x)} cy={s.sy(dp[i])} r="3.5" />
        <circle class="dpt" cx={s.sx(x)} cy={s.sy(0)} r="4.5" />
      {/each}
      <rect class="grab" data-testid="ls-grab" x={s.box.left} y={s.box.top} width={s.box.right - s.box.left} height={s.box.bottom - s.box.top}
        onpointerdown={(e) => down(e, s, 'top')} onpointermove={(e) => move(e, s, 'top')} onpointerup={up} onpointercancel={up} />
      <g class="handle" role="slider" tabindex="0" data-testid="ls-handle" aria-label="Centre μ of the Gaussian"
        aria-valuemin={P.xr[0]} aria-valuemax={P.xr[1]} aria-valuenow={mu} aria-valuetext={`μ = ${fmt(mu, 2)}`} onkeydown={keys}>
        <circle class="ring" cx={s.sx(mu)} cy={s.sy(peak)} r="14" />
        <circle class="face" cx={s.sx(mu)} cy={s.sy(peak)} r="8" />
      </g>
    {/snippet}
  </Plot>
  <p class="legend">
    <span class="lg"><span class="sw sw-dot"></span>data point</span>
    <span class="lg"><span class="sw sw-bar"></span>bar: density the curve gives that point</span>
    <span class="lg"><span class="sw sw-xbar"></span>sample mean x̄</span>
  </p>

  <div class="widget-row tabs" role="group" aria-label="Lower plot">
    <button type="button" class="btn btn-small" class:active={tab === 'mu'} aria-pressed={tab === 'mu'} data-testid="ls-tab-mu" onclick={() => (tab = 'mu')}>Log-likelihood against μ</button>
    <button type="button" class="btn btn-small" class:active={tab === 'sigma'} aria-pressed={tab === 'sigma'} data-testid="ls-tab-sigma" onclick={() => (tab = 'sigma')}>Log-likelihood against σ</button>
  </div>
  <Plot x={lowerLimit} y={lowY} aspect={0.45} minHeight={150} maxHeight={230} grid={false}
    pad={{ top: 10, right: 14, bottom: 24, left: 44 }} xLabel={tab === 'mu' ? 'μ' : 'σ'}
    label={`The log-likelihood against ${tab === 'mu' ? 'μ with σ fixed at ' + fmt(sigma, 2) : 'σ with μ fixed at ' + fmt(mu, 2)}. The current value is ${fmt(LL, 2)}.`}>
    {#snippet children(s)}
      <polyline class="llcurve" points={polyline(s, lowerXs, lowerYs, (v) => s.sy(Math.max(v, lowY[0] - 50)))} />
      {#if bestShown}
        <line class="bestv" x1={s.sx(bestCoord)} x2={s.sx(bestCoord)} y1={s.sy(bestLL)} y2={s.box.bottom} />
        <circle class="best" cx={s.sx(bestCoord)} cy={s.sy(bestLL)} r="6" />
      {/if}
      <line class="curv" x1={s.sx(lowerCoord)} x2={s.sx(lowerCoord)} y1={s.sy(Math.max(LL, lowY[0]))} y2={s.box.bottom} />
      <rect class="grab" data-testid="ls-grab-low" x={s.box.left} y={s.box.top} width={s.box.right - s.box.left} height={s.box.bottom - s.box.top}
        onpointerdown={(e) => down(e, s, 'low')} onpointermove={(e) => move(e, s, 'low')} onpointerup={up} onpointercancel={up} />
      <circle class="cur" cx={s.sx(lowerCoord)} cy={s.sy(Math.max(LL, lowY[0]))} r="7" />
    {/snippet}
  </Plot>
  <p class="legend">
    <span class="lg"><span class="sw sw-cur"></span>now</span>
    {#if bestShown}<span class="lg"><span class="sw sw-best"></span>{tab === 'mu' ? 'best μ for this σ (the sample mean)' : 'best σ for this μ'}</span>{/if}
    <span class="lg">LL = log-likelihood</span>
  </p>

  <div class="widget-controls two">
    <Slider label="Centre μ" value={mu} min={P.xr[0]} max={P.xr[1]} step={0.01} digits={2} oninput={(v) => setMu(v)} />
    <Slider label="Spread σ" value={sigma} min={SIGMA_MIN} max={P.sigMax} step={0.01} digits={2} oninput={(v) => setSigma(v)} />
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="ls-best-mu" onclick={bestMu}>Best μ (keep σ)</button>
    <button type="button" class="btn btn-small" data-testid="ls-best-sigma" onclick={bestSig}>Best σ (keep μ)</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="ls-jump" onclick={jump}>{degenerate ? 'Jump to the narrowest σ' : 'Jump to the maximum'}</button>
  </div>

  <div class="readouts two" data-testid="ls-readouts">
    <div>μ = <b data-testid="ls-mu">{fmt(mu, 2)}</b></div>
    <div>σ = <b data-testid="ls-sigma">{fmt(sigma, 2)}</b></div>
    <div class="full c-value">log-likelihood LL = sum of the {N} log-bars = <b data-testid="ls-ll">{fmt(LL, 2)}</b></div>
    <div>likelihood = product of the bars = <b data-testid="ls-lik">{likStr}</b></div>
    <div>average NLL = −LL/N = <b data-testid="ls-nll">{fmt(-LL / N, 3)}</b></div>
    <div>sample mean x̄ = <b data-testid="ls-xbar">{fmt(xbar, 3)}</b></div>
    <div>σ-hat (divide by N) = <b data-testid="ls-sighat">{degenerate ? '0 (no best σ)' : fmt(sigHat, 4)}</b></div>
    <div class="full">best possible LL = <b data-testid="ls-best">{degenerate ? 'none: it grows without bound as σ → 0' : fmt(LLmax, 2)}</b>{#if !degenerate}; now it is <b data-testid="ls-gap">{fmt(gap, 2)}</b> from it{/if}</div>
  </div>
  <p class={`status ${atMLE ? 'good' : degenerate && atMuBest ? 'warn' : ''}`} data-testid="ls-status" aria-live="polite">{status}</p>

  <details class="tbl">
    <summary>Show the bar for each point</summary>
    <table>
      <thead><tr><th>point x</th><th>bar p(x)</th><th>ln p(x)</th></tr></thead>
      <tbody>
        {#each data as x, i (i)}
          <tr><td>{fmt(x, 2)}</td><td data-testid={`ls-d-${i}`}>{sciFromLn(lnp[i], 3)}</td><td data-testid={`ls-l-${i}`}>{fmt(lnp[i], 4)}</td></tr>
        {/each}
      </tbody>
      <tfoot><tr><td colspan="2">sum of the logs = LL</td><td><b>{fmt(LL, 4)}</b></td></tr></tfoot>
    </table>
  </details>
  <p class="widget-hint">Drag on either plot, or focus the dot on the curve and use the arrow keys (one step is 0.05; Page Up and Page Down move 0.5; Home and End jump to the ends). The bars are drawn to scale; the top of the vertical axis changes when the curve gets very narrow.</p>
</div>

<style>
  .presets .active, .tabs .active { border-color: var(--accent); background: var(--accent-soft); }
  .presets { margin-top: 0; }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .dbar { stroke: var(--c-value); stroke-width: 3; stroke-linecap: round; opacity: 0.75; }
  .dtop { fill: var(--c-value); }
  .dpt { fill: var(--text); stroke: var(--bg-elev); stroke-width: 1.5; }
  .xbar { stroke: var(--c-second); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .mline { stroke: var(--c-value); stroke-width: 1.25; stroke-dasharray: 2 4; }
  .grab { fill: transparent; cursor: ew-resize; }
  .handle { pointer-events: none; outline: none; }
  .handle .face { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; }
  .handle .ring { fill: none; stroke: transparent; stroke-width: 3; }
  .handle:focus-visible .ring { stroke: var(--text); }
  .llcurve { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .bestv { stroke: var(--c-second); stroke-width: 1.25; stroke-dasharray: 3 4; }
  .best { fill: var(--bg-elev); stroke: var(--c-second); stroke-width: 2.5; }
  .curv { stroke: var(--c-value); stroke-width: 1.25; stroke-dasharray: 3 4; }
  .cur { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; pointer-events: none; }
  .legend { margin: 0.2rem 0.25rem 0.5rem; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 12px; height: 12px; margin-right: 0.3rem; vertical-align: middle; border-radius: 50%; }
  .sw-dot { background: var(--text); }
  .sw-bar { width: 4px; border-radius: 2px; background: var(--c-value); }
  .sw-xbar { width: 14px; height: 0; border-radius: 0; border-top: 2px dashed var(--c-second); }
  .sw-cur { background: var(--c-value); }
  .sw-best { background: var(--bg-elev); border: 2.5px solid var(--c-second); width: 10px; height: 10px; }
  .readouts div { overflow-wrap: anywhere; }
  .readouts b { color: var(--c-value); }
  .tbl { margin-top: 0.6rem; font-size: 0.9rem; }
  .tbl summary { cursor: pointer; font-weight: 600; min-height: 36px; display: flex; align-items: center; }
  .tbl table { width: 100%; border-collapse: collapse; margin-top: 0.3rem; font-variant-numeric: tabular-nums; }
  .tbl th, .tbl td { padding: 0.2rem 0.4rem; text-align: right; border-bottom: 1px solid var(--c-grid); }
  .tbl th:first-child, .tbl td:first-child { text-align: left; }
  .tbl tfoot td { border-bottom: none; }
</style>
