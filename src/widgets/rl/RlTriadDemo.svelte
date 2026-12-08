<script lang="ts">
  // P9.5: the w -> 2w example (Sutton and Barto, Section 11.2) of the deadly triad, with and without a frozen target network.
  // One weight w; two states with values w and 2w; only the transition from the first to the second is ever updated.
  import Slider from '../kit/Slider.svelte';
  import { runTriad, factorPerUpdate, factorPerCopy } from './dqnTriad';

  const C = 10;
  const UPDATES = 40;
  let gamma = $state(0.9);
  let alpha = $state(0.1);
  let target = $state(false);

  const run = $derived(runTriad({ gamma, alpha, target, C, updates: UPDATES }));
  const last = $derived(run.w[UPDATES]);
  const fUpdate = $derived(factorPerUpdate(gamma, alpha));
  const fCopy = $derived(factorPerCopy(gamma, alpha, C));
  const factor = $derived(target ? fCopy : fUpdate);
  const diverging = $derived(factor > 1.0000001);
  const flat = $derived(Math.abs(factor - 1) <= 1e-7);

  // plot geometry (the SVG is 326 wide; text stays readable on a phone)
  const W = 326, Ht = 178, L = 46, R = 10, T = 12, B = 30;
  const ymax = $derived(Math.max(10, ...run.w) * 1.06);
  const sx = (k: number) => L + ((W - L - R) * k) / UPDATES;
  const sy = (v: number) => Ht - B - ((Ht - T - B) * v) / ymax;
  const poly = (a: number[]) => a.map((v, k) => `${sx(k).toFixed(1)},${sy(v).toFixed(1)}`).join(' ');
  const stairs = (a: number[]) => {
    const pts: string[] = [];
    a.forEach((v, k) => { if (k > 0) pts.push(`${sx(k).toFixed(1)},${sy(a[k - 1]).toFixed(1)}`); pts.push(`${sx(k).toFixed(1)},${sy(v).toFixed(1)}`); });
    return pts.join(' ');
  };

  const big = (x: number) => {
    const a = Math.abs(x);
    if (a >= 1e6) return `${(x / 1e6).toFixed(1)} million`;
    if (a >= 1000) return Math.round(x).toLocaleString('en-US');
    return (Math.round(x * 100) / 100).toFixed(2);
  };
  const num2 = (x: number) => (Math.round(x * 1000) / 1000).toFixed(3).replace('-', '−');
  const axisLab = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1000 ? `${(v / 1000).toFixed(v >= 1e4 ? 0 : 1)}k` : String(Math.round(v)));
  const verdict = $derived(
    flat ? 'The weight stays at its start value.'
      : diverging ? 'Diverging: w keeps growing, and the two values grow with it.'
      : 'Converging: w shrinks towards 0, the true value of both states.',
  );
</script>

<div class="widget tri" data-testid="tri-root" data-gamma={gamma} data-alpha={alpha} data-target={target} data-last={last} data-factor={factor} data-diverging={diverging}>
  <div class="widget-row" role="group" aria-label="Target network">
    <button type="button" class="btn btn-small" class:active={!target} aria-pressed={!target} data-testid="tri-plain" onclick={() => (target = false)}>One network</button>
    <button type="button" class="btn btn-small" class:active={target} aria-pressed={target} data-testid="tri-target" onclick={() => (target = true)}>Frozen target (copy every {C})</button>
  </div>
  <div class="sl">
    <Slider label="Discount γ" bind:value={gamma} min={0.3} max={0.99} step={0.01} digits={2} />
    <Slider label="Step size α" bind:value={alpha} min={0.02} max={0.5} step={0.01} digits={2} />
  </div>
  <p class="rule" data-testid="tri-rule">
    {#if target}
      <span class="eq">w ← w + α (γ · 2w⁻ − w)</span>, and w⁻ ← w every {C} updates.
    {:else}
      <span class="eq">w ← w + α (γ · 2w − w)</span> = (1 + α (2γ − 1)) · w.
    {/if}
  </p>

  <svg class="plot" viewBox={`0 0 ${W} ${Ht}`} role="img"
    aria-label={`The weight w over ${UPDATES} updates, starting at 10. After ${UPDATES} updates w is ${big(last)}. ${verdict}`}>
    <line class="ax" x1={L} y1={Ht - B} x2={W - R} y2={Ht - B} />
    <line class="ax" x1={L} y1={T} x2={L} y2={Ht - B} />
    <text class="tk" x={L - 6} y={Ht - B + 4} text-anchor="end">0</text>
    <text class="tk" x={L - 6} y={sy(ymax / 1.06) + 4} text-anchor="end">{axisLab(ymax / 1.06)}</text>
    <text class="tk" x={L} y={Ht - 14} text-anchor="middle">0</text>
    <text class="tk" x={sx(UPDATES)} y={Ht - 14} text-anchor="middle">{UPDATES}</text>
    <text class="tk" x={(L + W - R) / 2} y={Ht - 2} text-anchor="middle">number of updates</text>
    {#if target}<polyline class="wm" points={stairs(run.wMinus)} />{/if}
    <polyline class="wl" points={poly(run.w)} />
    <circle class="pt" cx={sx(UPDATES)} cy={sy(last)} r="4" />
  </svg>
  <ul class="legend" aria-label="Legend">
    <li><span class="ln wl"></span> w (online)</li>
    {#if target}<li><span class="ln wm"></span> w⁻ (frozen copy)</li>{/if}
  </ul>

  <p class="status" data-testid="tri-status" aria-live="polite">
    After {UPDATES} updates, starting from w = 10: w = {big(last)}.
    {target ? `Factor per copy: ${num2(fCopy)}.` : `Factor per update: ${num2(fUpdate)}.`}
    {verdict}
  </p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .sl { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: 0.4rem 1rem; margin-top: 0.5rem; max-width: 30rem; }
  .rule { margin: 0.5rem 0 0.2rem; font-size: 0.9rem; }
  .eq { font-family: var(--font-mono); font-weight: 600; color: var(--c-value); }
  .plot { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.2rem auto 0; }
  .ax { stroke: var(--border); stroke-width: 1.5; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .wl { fill: none; stroke: var(--c-value); stroke-width: 2.5; stroke-linejoin: round; }
  .wm { fill: none; stroke: var(--c-second); stroke-width: 2; stroke-dasharray: 5 3; }
  .pt { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2; }
  .legend { list-style: none; margin: 0.2rem 0 0.2rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.1rem 1rem; font-size: 0.82rem; }
  .ln { display: inline-block; width: 1.6rem; height: 0; border-top: 3px solid; vertical-align: middle; margin-right: 0.3rem; }
  .ln.wl { border-color: var(--c-value); }
  .ln.wm { border-color: var(--c-second); border-top-style: dashed; }
  .status { margin: 0.4rem 0.1rem 0.2rem; font-size: 0.92rem; font-weight: 600; }
</style>
