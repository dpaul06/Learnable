<script lang="ts">
  // P10.C7 second widget: the weight table of a scalar state space model over 8 tokens. Row t lists how much
  // each input x_s contributes to the output y_t. With one fixed step Delta the table is constant along each
  // diagonal, so it is a convolution with one kernel. With a step that depends on the input it is not, and
  // one kernel no longer reproduces the output. Computed in SsmFns.ts from the formulas of the lesson.
  import Slider from '../kit/Slider.svelte';
  import { TOKENS, deltas, table } from './SsmFns';

  let selective = $state(false);
  let base = $state(0.5);
  let row = $state(6); // 1-based output step shown

  const tb = $derived(table(base, selective));
  const dts = $derived(deltas(base, selective));
  const T = TOKENS.length;

  const X0 = 46, PITCH = 34, CW = 31, CH = 21, Y0 = 40, RP = 24;
  const cx = (s: number) => X0 + s * PITCH;
  const cy = (t: number) => Y0 + t * RP;
  const f2 = (v: number) => v.toFixed(2);
  const f4 = (v: number) => v.toFixed(4);
  const tint = (v: number) => Math.round(8 + 52 * Math.min(1, v));
  const selRow = $derived(row - 1);
  const yRow = $derived(tb.M[selRow].reduce((s, m, i) => s + m * TOKENS[i], 0));
  const summary = $derived(
    `${selective ? 'Selective' : 'Fixed'} step, base step ${base.toFixed(2)}. Weight table of ${T} by ${T}; ` +
      `${tb.toeplitz ? 'every diagonal holds one number' : 'the diagonals are not constant'}. ` +
      `Recurrence and table agree to ${f4(tb.diffTable)}; one kernel agrees to ${f4(tb.diffConv)}.`,
  );
</script>

<div class="wt" data-testid="wt-root" data-mode={selective ? 'selective' : 'fixed'} data-delta={base} data-row={row} data-diff-table={tb.diffTable.toExponential(2)} data-diff-conv={tb.diffConv.toFixed(4)} data-toeplitz={tb.toeplitz}>
  <div class="title">Step size Δ <span class="sub">decides how fast the state forgets</span></div>
  <div class="row" role="group" aria-label="Step size rule">
    <button type="button" class="pill" aria-pressed={!selective} data-testid="wt-fixed" onclick={() => (selective = false)}>Fixed Δ</button>
    <button type="button" class="pill" aria-pressed={selective} data-testid="wt-selective" onclick={() => (selective = true)}>Selective Δ</button>
  </div>
  <div class="sliders">
    <Slider label="Base step Δ" bind:value={base} min={0.1} max={2} step={0.05} format={(v) => v.toFixed(2)} />
    <Slider label="Output step t shown" bind:value={row} min={1} max={T} step={1} digits={0} />
  </div>

  <svg class="plot" viewBox="0 0 320 {Y0 + T * RP + 28}" role="img" aria-label={summary} data-testid="wt-plot">
    <text x="0" y="12" class="t dim">x</text>
    <text x="0" y="27" class="t dim">Δ</text>
    {#each TOKENS as x, s}
      <text x={cx(s) + CW / 2} y="12" class={x !== 0 ? 't strong mark' : 't dim'} text-anchor="middle" data-testid={`wt-x-${s}`}>{x}</text>
      <text x={cx(s) + CW / 2} y="27" class="t" text-anchor="middle" data-testid={`wt-d-${s}`}>{dts[s].toFixed(2)}</text>
    {/each}
    {#each tb.M as r, t}
      <text x="0" y={cy(t) + 15} class={t === selRow ? 't strong' : 't dim'}>y{t + 1}</text>
      {#each r as v, s}
        {#if s <= t}
          <rect x={cx(s)} y={cy(t)} width={CW} height={CH} rx="3" class="cell" class:selrow={t === selRow} style={`fill: color-mix(in srgb, var(--c-value) ${tint(v)}%, var(--bg));`} />
          <text x={cx(s) + CW / 2} y={cy(t) + 14.5} class="t" text-anchor="middle" data-testid={`wt-m-${t}-${s}`}>{f2(v)}</text>
        {/if}
      {/each}
    {/each}
    <text x="0" y={Y0 + T * RP + 14} class="t dim">Row y{selRow + 1} = Σ weight · x:</text>
    <text x="320" y={Y0 + T * RP + 14} class="t strong" text-anchor="end" data-testid="wt-yrow">{f4(yRow)}</text>
  </svg>

  <dl class="stats">
    <div class="st"><dt>Recurrence output y<sub>{row}</sub></dt><dd data-testid="wt-yrec">{f4(tb.yRec[selRow])}</dd></div>
    <div class="st"><dt>Largest gap, recurrence vs table</dt><dd data-testid="wt-difftable">{f4(tb.diffTable)}</dd></div>
    <div class="st"><dt>Largest gap, recurrence vs one kernel</dt><dd data-testid="wt-diffconv" class:bad={tb.diffConv > 1e-9}>{f4(tb.diffConv)}</dd></div>
    <div class="st"><dt>Same number along every diagonal?</dt><dd data-testid="wt-toeplitz">{tb.toeplitz ? 'yes' : 'no'}</dd></div>
  </dl>
  <p class="note" data-testid="wt-note">
    {#if !selective}
      With one fixed Δ the table depends only on the lag t − s, so one kernel (the first column) gives every row.
    {:else}
      A token with x ≠ 0 gets the step 4Δ, a filler 0 gets Δ/10. A large step wipes the old state; a small one keeps it. The diagonals are no longer constant, so no single kernel reproduces the table.
    {/if}
    The rule is chosen by hand; a trained model learns its own.
  </p>
</div>

<style>
  .wt { max-width: 32rem; margin-inline: auto; }
  .wt button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .title { margin: 0.6rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .sliders { display: grid; gap: 0.4rem; margin-top: 0.5rem; }
  .pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.9rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .plot { display: block; width: 100%; height: auto; margin-top: 0.5rem; }
  .t { font: 10px var(--font-mono, monospace); fill: var(--text); font-variant-numeric: tabular-nums; }
  .t.dim { fill: var(--text-muted); }
  .t.strong { font-weight: 700; }
  .t.mark { fill: var(--c-value); }
  .cell { stroke: var(--border); stroke-width: 1; }
  .cell.selrow { stroke: var(--text); stroke-width: 1.8; }
  .stats { display: grid; gap: 0.1rem; margin: 0.4rem 0; }
  .st { display: flex; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--border); padding: 0.15rem 0; }
  dt { font-size: 0.82rem; }
  dd { margin: 0; font: 0.85rem var(--font-mono); font-variant-numeric: tabular-nums; }
  dd.bad { color: var(--c-bad); font-weight: 700; }
  .note { margin: 0.3rem 0 0; font-size: 0.8rem; color: var(--text-muted); overflow-wrap: anywhere; }
  :global(html[data-lite='true']) .wt * { transition: none; animation: none; }
</style>
