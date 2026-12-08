<script lang="ts">
  // P10.C5 signature widget: 16 tokens routed to 8 experts. Live load bars (stacked squares), capacity line,
  // dropped assignments, the Switch balance loss and total versus active parameters (Mixtral 8x7B sizes).
  // The router logits are a fixed constructed table, not a trained router. No animation.
  import Slider from '../kit/Slider.svelte';
  import { T, E, KS, SKEW_MAX, logits, route, mixtralParams, fmtB, fmtInt } from './MoeFns';

  let k = $state(2);
  let cf = $state(1.25);
  let skew = $state(0);
  let alpha = $state(0.01);
  let tok = $state(0);

  const r = $derived(route(skew, k, cf));
  const L = $derived(logits(skew));
  const par = $derived(mixtralParams(k));
  const slots = $derived(E * r.cap);

  // chart geometry
  const X0 = 34, PITCH = 35, SQW = 31, SQH = 15, ROW = 17, TOP = 20;
  // the chart is as tall as the fullest expert (at least 6 squares, at most 16)
  const ROWS = $derived(Math.max(6, Math.min(16, Math.max(...r.load, Math.min(r.cap, 16)) + 1)));
  const BASE = $derived(TOP + ROWS * ROW); // y of the bottom of the chart
  const xc = (e: number) => X0 + e * PITCH;
  const yRow = (i: number) => BASE - (i + 1) * ROW; // top of square number i (0 = bottom)
  const capLine = $derived(r.cap < 16 ? BASE - r.cap * ROW - 1 : null);

  const tableY = $derived(BASE + 14);
  const rows = ['load', 'kept', 'P %'];
  const lgY = $derived(tableY + rows.length * 15 + 12);
  const sel = $derived(r.order[tok]);
  const selGate = $derived(r.gates[tok]);

  const skewLabel = (v: number) => (v === 0 ? '0 (balanced)' : v === SKEW_MAX ? `${v} (collapsing)` : `${v}`);
  const aux = $derived(r.aux);
  const summary = $derived(
    `Top-${k}, capacity factor ${cf} (capacity ${r.cap} per expert), router skew ${skew}. Loads: ${r.load.join(', ')}. ` +
      `${r.dropped} of ${T * k} assignments dropped; ${r.droppedTokens} tokens left with no expert. Balance loss ${aux.toFixed(2)} times alpha.`,
  );
  const squareLabel = (s: { t: number; j: number; kept: boolean }) =>
    `token ${s.t + 1}, choice ${s.j + 1}${s.kept ? '' : ', dropped'}`;
</script>

<div class="moe" data-testid="moe-root" data-k={k} data-cf={cf} data-skew={skew} data-cap={r.cap} data-loads={r.load.join(',')} data-kept={r.keptLoad.join(',')} data-aux={aux.toFixed(4)} data-dropped={r.dropped} data-dropped-tokens={r.droppedTokens}>
  <div class="title">Experts per token <span class="sub">(k, top-k)</span></div>
  <div class="row">
    {#each KS as n}
      <button type="button" class="pill" aria-pressed={k === n} data-testid={`moe-k-${n}`} onclick={() => (k = n)}>{n}</button>
    {/each}
  </div>
  <div class="sliders">
    <Slider label="Capacity factor" bind:value={cf} min={0.5} max={4} step={0.25} format={(v) => v.toFixed(2)} />
    <Slider label="Router skew (constructed)" bind:value={skew} min={0} max={SKEW_MAX} step={1} digits={0} format={skewLabel} />
  </div>

  <svg class="plot" viewBox="0 0 320 {lgY + 38}" role="img" aria-label={summary} data-testid="moe-plot">
    <text x="0" y="12" class="t dim">expert</text>
    {#each Array(E) as _, e}
      <text x={xc(e) + SQW / 2} y="12" class="t" text-anchor="middle">{e + 1}</text>
    {/each}
    <line x1={X0} y1={BASE + 0.5} x2={X0 + E * PITCH - 4} y2={BASE + 0.5} class="axis" />
    {#each r.cols as col, e}
      {#each col as s, i}
        <g data-testid={`moe-sq-${e}-${i}`} data-kept={s.kept} role="img" aria-label={squareLabel(s)}>
          <rect
            x={xc(e)} y={yRow(i)} width={SQW} height={SQH} rx="3"
            class={s.kept ? (s.j === 0 ? 'sq first' : 'sq later') : 'sq drop'}
            class:selected={s.t === tok}
          />
          <text x={xc(e) + SQW / 2} y={yRow(i) + 11.5} text-anchor="middle" class={s.kept ? (s.j === 0 ? 't onfill' : 't') : 't bad'}>{s.t + 1}{s.kept ? '' : '×'}</text>
        </g>
      {/each}
    {/each}
    {#if capLine !== null}
      <line x1={X0 - 4} y1={capLine} x2={X0 + E * PITCH - 4} y2={capLine} class="cap" data-testid="moe-capline" />
      <text x="0" y={capLine + 3.5} class="t cap-t">C={r.cap}</text>
    {/if}
    {#each rows as name, i}
      <text x="0" y={tableY + i * 15 + 10} class="t dim">{name}</text>
    {/each}
    {#each Array(E) as _, e}
      <text x={xc(e) + SQW / 2} y={tableY + 10} class="t" text-anchor="middle" data-testid={`moe-load-${e}`}>{r.load[e]}</text>
      <text x={xc(e) + SQW / 2} y={tableY + 25} class="t" text-anchor="middle" data-testid={`moe-kept-${e}`}>{r.keptLoad[e]}</text>
      <text x={xc(e) + SQW / 2} y={tableY + 40} class="t" text-anchor="middle" data-testid={`moe-p-${e}`}>{Math.round(r.P[e] * 100)}</text>
    {/each}
    <text x="0" y={lgY} class="t dim">token {tok + 1}</text>
    <text x="0" y={lgY + 15} class="t dim">logit</text>
    <text x="0" y={lgY + 30} class="t dim">gate</text>
    {#each Array(E) as _, e}
      <text x={xc(e) + SQW / 2} y={lgY + 15} class={sel.includes(e) ? 't strong' : 't dim'} text-anchor="middle" data-testid={`moe-logit-${e}`}>{L[tok][e].toFixed(2).replace('-', '−')}</text>
      <text x={xc(e) + SQW / 2} y={lgY + 30} class="t strong" text-anchor="middle" data-testid={`moe-gate-${e}`}>{sel.includes(e) ? selGate[sel.indexOf(e)].toFixed(2) : '·'}</text>
    {/each}
  </svg>
  <p class="legend">
    <span class="key first">1st</span> first choice kept,
    <span class="key later">2nd</span> later choice kept,
    <span class="key drop">3×</span> dropped (over the capacity C, the dashed line). Squares show token numbers. Under the chart: assignments received, assignments kept, and mean router probability in percent.
  </p>
  <div class="nav">
    <button type="button" class="pill" aria-label="Previous token" data-testid="moe-prev" onclick={() => (tok = (tok + T - 1) % T)}>‹</button>
    <span class="navlabel" data-testid="moe-tok" aria-live="polite">Token {tok + 1} of {T}: chosen experts {sel.map((e) => e + 1).join(', ')}</span>
    <button type="button" class="pill" aria-label="Next token" data-testid="moe-next" onclick={() => (tok = (tok + 1) % T)}>›</button>
  </div>

  <dl class="stats">
    <div class="st"><dt>Assignments (T × k)</dt><dd data-testid="moe-assign">{T * k}</dd></div>
    <div class="st"><dt>Capacity C per expert</dt><dd data-testid="moe-cap">{r.cap} ({slots} slots)</dd></div>
    <div class="st"><dt>Dropped assignments</dt><dd data-testid="moe-dropped" class:bad={r.dropped > 0}>{r.dropped} of {T * k}</dd></div>
    <div class="st"><dt>Tokens with no expert</dt><dd data-testid="moe-droptok" class:bad={r.droppedTokens > 0}>{r.droppedTokens}</dd></div>
    <div class="st"><dt>N · Σ f<sub>i</sub> P<sub>i</sub></dt><dd data-testid="moe-aux">{aux.toFixed(3)}</dd></div>
  </dl>
  <div class="title">Balance-loss weight α <span class="sub">(Switch used 0.01)</span></div>
  <div class="row">
    {#each [0.01, 0.1] as a}
      <button type="button" class="pill" aria-pressed={alpha === a} data-testid={`moe-alpha-${a}`} onclick={() => (alpha = a)}>{a}</button>
    {/each}
  </div>
  <p class="note" data-testid="moe-auxadd">Added to the training loss: α · {aux.toFixed(3)} = <b>{(alpha * aux).toFixed(4)}</b>. Perfectly uniform loads give exactly 1.</p>

  <div class="title">Parameters <span class="sub">(Mixtral 8x7B sizes, from its config)</span></div>
  <dl class="stats">
    <div class="st"><dt>Total, all 8 experts</dt><dd data-testid="moe-total">{fmtB(par.total)}</dd></div>
    <div class="st"><dt>Active per token, k = {k}</dt><dd data-testid="moe-active">{fmtB(par.active)}</dd></div>
    <div class="st"><dt>FLOPs per token (2N)</dt><dd data-testid="moe-flops">{(2 * par.active / 1e9).toFixed(1)} G</dd></div>
  </dl>
  <p class="note" data-testid="moe-parnote">{k === 2 ? 'Mixtral uses k = 2 and has 32 layers.' : `Mixtral was trained with k = 2. This is a what-if: the same sizes with k = ${k}, not a model that exists.`} Active = non-expert parameters ({fmtInt(1605636096)}) + 32 layers × k experts × {fmtInt(176160768)}. The router logits above are a fixed table built for this page, not a trained router.</p>
</div>

<style>
  .moe { max-width: 32rem; margin-inline: auto; }
  .moe button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .title { margin: 0.6rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .sliders { display: grid; gap: 0.4rem; margin-top: 0.5rem; }
  .pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.9rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .plot { display: block; width: 100%; height: auto; margin-top: 0.5rem; }
  .t { font: 10.5px var(--font-mono, monospace); fill: var(--text); font-variant-numeric: tabular-nums; }
  .t.dim { fill: var(--text-muted); }
  .t.strong { font-weight: 700; }
  .t.onfill { fill: var(--bg); font-weight: 700; }
  .t.bad { fill: var(--c-bad); font-weight: 700; }
  .t.cap-t { fill: var(--text); font-weight: 700; }
  .axis { stroke: var(--c-axis); stroke-width: 1; }
  .sq.first { fill: var(--c-value); stroke: var(--c-value); }
  .sq.later { fill: color-mix(in srgb, var(--c-value) 22%, var(--bg)); stroke: var(--c-value); stroke-width: 1.2; }
  .sq.drop { fill: color-mix(in srgb, var(--c-bad) 12%, var(--bg)); stroke: var(--c-bad); stroke-width: 1.4; stroke-dasharray: 3 2; }
  .sq.selected { stroke: var(--text); stroke-width: 2.6; stroke-dasharray: none; }
  .cap { stroke: var(--text); stroke-width: 1.4; stroke-dasharray: 5 3; }
  .legend { margin: 0.3rem 0; font-size: 0.78rem; color: var(--text-muted); }
  .key { display: inline-block; min-width: 2rem; padding: 0 0.25rem; border-radius: 3px; text-align: center; font: 700 0.72rem var(--font-mono, monospace); }
  .key.first { background: var(--c-value); color: var(--bg); }
  .key.later { background: color-mix(in srgb, var(--c-value) 22%, var(--bg)); border: 1.2px solid var(--c-value); color: var(--text); }
  .key.drop { border: 1.4px dashed var(--c-bad); color: var(--c-bad); }
  .nav { display: flex; align-items: center; gap: 0.5rem; margin: 0.3rem 0; }
  .navlabel { flex: 1; text-align: center; font-size: 0.85rem; }
  .stats { display: grid; grid-template-columns: 1fr; gap: 0.1rem; margin: 0.3rem 0; }
  .st { display: flex; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--border); padding: 0.15rem 0; }
  dt { font-size: 0.82rem; }
  dd { margin: 0; font: 0.85rem var(--font-mono); font-variant-numeric: tabular-nums; }
  dd.bad { color: var(--c-bad); font-weight: 700; }
  .note { margin: 0.3rem 0 0; font-size: 0.8rem; color: var(--text-muted); overflow-wrap: anywhere; }
  :global(html[data-lite='true']) .moe * { transition: none; animation: none; }
</style>
