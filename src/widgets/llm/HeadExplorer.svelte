<script lang="ts">
  // P10.G4: attention-head explorer. REAL data of GPT-2 small (all 144 heads), computed offline (headExplorer.json).
  // A 12 x 12 grid (layers by heads) coloured by one measure, and the attention pattern of the chosen head on one text.
  import Slider from '../kit/Slider.svelte';
  import {
    NL, NH, texts, metrics, metricValue, cellColor, topHeads, headName, headIndex, attRow, inductionTarget, compScore,
    scores, randomBaseline, meta,
  } from './headExplorerFns';

  let ti = $state(0); // text
  let mi = $state(0); // measure
  let sel = $state(headIndex(5, 5)); // chosen head
  let q = $state(17); // query position
  const text = $derived(texts[ti]);
  const T = $derived(text.tokens.length);
  const metric = $derived(metrics[mi]);
  const qq = $derived(Math.min(q, T - 1));
  const row = $derived(attRow(text, sel, qq));
  const best = $derived(row.reduce((b, v, j) => (v > row[b] ? j : b), 0));
  const target = $derived(inductionTarget(text, qq));
  const w2 = (x: number) => x.toFixed(2);
  const tokName = (i: number) => (i === 0 ? 'the start token' : `“${text.tokens[i].trim()}”`);
  const isComp = $derived(metric.values === null);
  const chosenLayer = $derived(Math.floor(sel / NH));
  const tops = $derived(topHeads(metric, sel, 5));
  const selVal = $derived(metricValue(metric, sel, sel));

  function pickText(i: number) {
    ti = i;
    q = Math.min(i === 0 ? 17 : texts[i].tokens.length - 1, texts[i].tokens.length - 1);
  }
  function choose(h: number) { sel = h; }
  let gridEl: HTMLDivElement | undefined = $state();
  function onKey(e: KeyboardEvent, l: number, h: number) {
    let nl = l, nh = h;
    if (e.key === 'ArrowRight') nh = Math.min(NH - 1, h + 1);
    else if (e.key === 'ArrowLeft') nh = Math.max(0, h - 1);
    else if (e.key === 'ArrowDown') nl = Math.min(NL - 1, l + 1);
    else if (e.key === 'ArrowUp') nl = Math.max(0, l - 1);
    else return;
    e.preventDefault();
    sel = headIndex(nl, nh);
    queueMicrotask(() => gridEl?.querySelector<HTMLButtonElement>(`[data-h="${headIndex(nl, nh)}"]`)?.focus());
  }

  // pattern map geometry
  const CELL = $derived(Math.max(8, Math.min(18, Math.floor(250 / T))));
  const LEFT = 26;
  const TOP = 6;
  const W = $derived(LEFT + T * CELL + 4);
  const H = $derived(TOP + T * CELL + 22);
  const cellFill = (v: number) => `color-mix(in srgb, var(--c-value) ${Math.round(Math.min(1, v) * 100)}%, transparent)`;
  const tickIdx = $derived(Array.from({ length: Math.floor((T - 1) / 4) + 1 }, (_, k) => k * 4));

  const patternSummary = $derived(
    `Head ${headName(sel)}, query ${tokName(qq)} at position ${qq}. Largest attention weight ${w2(row[best])} on ${tokName(best)} at position ${best}.`,
  );
  // numbers of the chosen head
  const sv = (id: string) => scores[id][sel] as number;
  const fmtSigned = (x: number | null, d = 2) => {
    if (x === null || x === undefined) return 'not computed';
    return (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d);
  };
  const cellLabel = (h: number) => {
    const v = metricValue(metric, h, sel);
    return `Layer ${Math.floor(h / NH)}, head ${h % NH}` + (Number.isFinite(v) ? `: ${metric.short} ${v.toFixed(metric.digits)}` : ': not applicable');
  };
</script>

<div class="widget he" data-testid="he-root" data-head={headName(sel)} data-text={text.id} data-q={qq} data-best={best} data-metric={metric.id}>
  <p class="widget-title">Attention-head explorer: all 144 heads of GPT-2 small</p>
  <p class="sim" data-testid="he-note"><b>Real model, pre-computed.</b> GPT-2 small (124M parameters) was run once on each text, and every number below was computed on a CPU before this page was built. Nothing runs in your browser.</p>

  <p class="lab">1. Colour the grid by a measure</p>
  <div class="widget-row" role="group" aria-label="Measure">
    {#each metrics as m, i (m.id)}
      <button type="button" class="btn btn-small" class:active={mi === i} aria-pressed={mi === i} data-testid={`he-metric-${m.id}`} onclick={() => (mi = i)}>{m.short}</button>
    {/each}
  </div>
  <p class="facts" data-testid="he-metric-note"><b>{metric.label}.</b> {metric.note}</p>

  <div class="gridwrap" bind:this={gridEl} role="group" aria-label="Heads: rows are layers, columns are heads. Arrow keys move the chosen head.">
    <div class="axis top" aria-hidden="true">
      <span class="corner">layer</span>
      {#each Array.from({ length: NH }, (_, k) => k) as k (k)}<span>{k}</span>{/each}
    </div>
    {#each Array.from({ length: NL }, (_, k) => k) as l (l)}
      <div class="grow">
        <span class="lay" aria-hidden="true">{l}</span>
        {#each Array.from({ length: NH }, (_, k) => k) as h (h)}
          {@const hi = headIndex(l, h)}
          {@const v = metricValue(metric, hi, sel)}
          <button
            type="button"
            class="cell"
            class:chosen={sel === hi}
            class:na={!Number.isFinite(v)}
            style={`background:${cellColor(metric, v)}`}
            data-h={hi}
            data-testid={`he-cell-${l}-${h}`}
            tabindex={sel === hi ? 0 : -1}
            aria-label={cellLabel(hi)}
            aria-pressed={sel === hi}
            onclick={() => choose(hi)}
            onkeydown={(e) => onKey(e, l, h)}
          ></button>
        {/each}
      </div>
    {/each}
    <p class="axislab" aria-hidden="true">head →</p>
  </div>
  <p class="legend" data-testid="he-legend">
    {#if metric.diverging}
      Scale: {metric.lo.toFixed(1)} to {metric.hi.toFixed(1)}.
      {#if metric.id === 'copy'}Blue: attending to a token raises its own score; pink: lowers it.
      {:else if metric.id === 'rep'}Pink: the loss rises when the head is removed; blue: it falls.
      {:else if metric.id === 'patch'}Blue: patching this head in restores part of the clean logit difference; pink: it lowers it.
      {:else}Blue: the score of the right name rises when the head is removed; pink: it falls.{/if}
    {:else if isComp}
      Scale: {metric.lo} to {metric.hi}. A random pair of heads scores about {randomBaseline.toFixed(3)}. Grey cells are heads in the same or a later layer, which cannot feed head {headName(sel)}.
    {:else}
      Scale: {metric.lo} to {metric.hi}.
    {/if}
  </p>

  <div class="readout" aria-live="polite" data-testid="he-readout-head">
    <p>Chosen head <b data-testid="he-head">{headName(sel)}</b> (layer {chosenLayer}, head {sel % NH}).{#if !isComp}{' '}<span class="hidden-v" data-testid="he-value-wrap">{metric.short}: <b data-testid="he-value">{selVal.toFixed(metric.digits)}</b></span>{/if}</p>
    <p class="small">Induction <b data-testid="he-ind">{w2(sv('ind'))}</b>, duplicate token <b data-testid="he-dup">{w2(sv('dup'))}</b>, previous token <b data-testid="he-prev">{w2(sv('prev'))}</b>, copying <b data-testid="he-copy">{fmtSigned(sv('copy'))}</b>. Removing it (mean-ablated): loss on the second copy <b data-testid="he-rep">{fmtSigned(sv('ablRepMean'))}</b> nats, logit difference <b data-testid="he-ioi">{fmtSigned(sv('ablIoiMean'))}</b>; zero-ablated: <b>{fmtSigned(sv('ablRepZero'))}</b> nats, <b>{fmtSigned(sv('ablIoiZero'))}</b>. Patched in: <b data-testid="he-patch">{fmtSigned(sv('patchIoi'))}</b> of the clean logit difference returns.</p>
  </div>
  <p class="lab2">{isComp ? `Earlier heads that feed head ${headName(sel)} most (${metric.short})` : `Top 5 heads by ${metric.short.toLowerCase()}`}</p>
  <div class="widget-row tops" data-testid="he-tops">
    {#each tops as t (t.h)}
      {#if isComp}
        <span class="chip" data-testid={`he-top-${headName(t.h)}`}>{headName(t.h)} <b>{t.v.toFixed(metric.digits)}</b></span>
      {:else}
        <button type="button" class="btn btn-small" data-testid={`he-top-${headName(t.h)}`} onclick={() => choose(t.h)}>{headName(t.h)} <b>{t.v.toFixed(metric.digits)}</b></button>
      {/if}
    {/each}
  </div>

  <p class="lab">2. Look at the pattern of the chosen head</p>
  <div class="widget-row" role="group" aria-label="Text">
    {#each texts as tx, i (tx.id)}
      <button type="button" class="btn btn-small" class:active={ti === i} aria-pressed={ti === i} data-testid={`he-text-${tx.id}`} onclick={() => pickText(i)}>{tx.id === 'random' ? 'Random words, twice' : tx.id === 'ioi' ? 'Names' : 'Red fox'}</button>
    {/each}
  </div>
  <p class="facts" data-testid="he-text-label">{text.label}. {T} tokens including the start token (position 0).</p>
  <div class="svgbox">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Attention map of head ${headName(sel)} on the text “${text.label}”: ${T} rows and ${T} columns. ${patternSummary}`} data-testid="he-map">
      {#each Array.from({ length: T }, (_, i) => i) as i (i)}
        {#each attRow(text, sel, i) as v, j (j)}
          {#if v >= 0.02}<rect x={LEFT + j * CELL} y={TOP + i * CELL} width={CELL} height={CELL} fill={cellFill(v)} />{/if}
        {/each}
      {/each}
      <rect x={LEFT} y={TOP} width={T * CELL} height={T * CELL} fill="none" stroke="var(--border)" />
      <rect x={LEFT - 1} y={TOP + qq * CELL - 1} width={T * CELL + 2} height={CELL + 2} fill="none" stroke="var(--text)" stroke-width="1.5" />
      {#if target >= 0}
        <rect x={LEFT + target * CELL - 1} y={TOP + qq * CELL - 1} width={CELL + 2} height={CELL + 2} fill="none" stroke="var(--c-second)" stroke-width="2.2" data-testid="he-target" />
      {/if}
      {#each tickIdx as k (k)}
        <text x={LEFT - 4} y={TOP + k * CELL + CELL * 0.75} text-anchor="end" font-size="8" fill="var(--text-muted)">{k}</text>
        <text x={LEFT + k * CELL + CELL / 2} y={TOP + T * CELL + 10} text-anchor="middle" font-size="8" fill="var(--text-muted)">{k}</text>
      {/each}
      <text x={LEFT + (T * CELL) / 2} y={H - 2} text-anchor="middle" font-size="9" fill="var(--text-muted)">position read from (key)</text>
    </svg>
  </div>
  <p class="legend">Rows: the token that reads (query). Columns: the tokens it reads from (key); a token cannot read later ones. Blue: attention weight, darker is larger. Black frame: the chosen query. Pink frame: the token after the latest earlier copy of the query token, where an induction head would look.</p>
  <Slider label="Query position" value={q} min={1} max={T - 1} step={1} digits={0} format={(x) => `${x}`} oninput={(x) => (q = x)} />
  <div class="readout" aria-live="polite" data-testid="he-readout">
    <p>Query {tokName(qq)}, position <b>{qq}</b>. Largest weight: <b data-testid="he-best-w">{w2(row[best])}</b> on {tokName(best)} (position <b data-testid="he-best">{best}</b>).</p>
    {#if target >= 0}
      <p>The token after the latest earlier copy of this one is {tokName(target)} (position {target}), with weight <b data-testid="he-target-w">{w2(row[target])}</b>.</p>
    {:else}
      <p>This token has no earlier copy, so there is no induction target.</p>
    {/if}
  </div>
  <details class="keys"><summary>Token positions</summary>
    <p data-testid="he-tokens">{#each text.tokens as tk, i (i)}<span class="tk"><i>{i}</i> {i === 0 ? 'start' : tk.trim() || '␣'}</span>{' '}{/each}</p>
  </details>
  <p class="widget-hint">Attention weights show where a head reads. They do not show what it writes, or whether the output matters (see the lesson). Values are rounded to 1/63. The sentence “{texts[1].label}” is the example of Wang et al. (2022); the other texts were written for this lesson. Model: {meta.model}, MIT licence.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .lab { font-size: 0.9rem; margin: 0.8rem 0.1rem 0.3rem; font-weight: 700; }
  .lab2 { font-size: 0.85rem; margin: 0.6rem 0.1rem 0.25rem; font-weight: 600; }
  .facts { font-size: 0.85rem; margin: 0.4rem 0.1rem 0; }
  .gridwrap { margin-top: 0.4rem; max-width: 100%; }
  .axis, .grow { display: flex; align-items: center; gap: 2px; margin-bottom: 2px; }
  .axis span, .lay { width: 21px; text-align: center; font-size: 0.68rem; color: var(--text-muted); flex: 0 0 21px; }
  .axis .corner { width: 26px; flex: 0 0 26px; font-size: 0.6rem; text-align: left; }
  .lay { width: 26px; flex: 0 0 26px; text-align: left; }
  .cell { width: 21px; height: 21px; flex: 0 0 21px; padding: 0; border: 1px solid var(--border); border-radius: 3px; background: transparent; cursor: pointer; box-sizing: border-box; }
  .cell.na { background: var(--c-grid); opacity: 0.6; }
  .cell.chosen { outline: 2px solid var(--text); outline-offset: 0; z-index: 1; }
  .cell:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  .axislab { margin: 0.1rem 0 0 26px; font-size: 0.68rem; color: var(--text-muted); }
  .svgbox { margin-top: 0.4rem; max-width: min(100%, 440px); }
  svg { display: block; width: 100%; height: auto; }
  .legend { font-size: 0.78rem; color: var(--text-muted); margin: 0.2rem 0.1rem 0.6rem; }
  .readout { margin-top: 0.4rem; font-size: 0.88rem; }
  .readout p { margin: 0.2rem 0.1rem; }
  .readout .small { font-size: 0.82rem; }
  .tops { gap: 0.3rem; }
  .chip { display: inline-block; padding: 0.15rem 0.5rem; border: 1px solid var(--border); border-radius: 999px; font-size: 0.85rem; }
  .keys { font-size: 0.8rem; margin: 0.3rem 0.1rem; }
  .keys summary { cursor: pointer; }
  .tk { display: inline-block; white-space: nowrap; margin-right: 0.3rem; }
  .tk i { color: var(--text-muted); font-style: normal; font-size: 0.7rem; }
</style>
