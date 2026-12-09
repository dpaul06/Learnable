<script lang="ts">
  // P10.E2: REAL attention patterns of six GPT-2 small heads on a repeated list of 12 random words, and the loss
  // per word. All numbers were computed offline (src/widgets/llm/inductionGpt2.json); nothing runs in the browser.
  import data from './inductionGpt2.json';
  import Slider from '../kit/Slider.svelte';

  const L = data.meta.L as number; // 12
  const tokens = data.tokens as string[]; // 25 tokens: BOS, copy 1, copy 2
  const T = tokens.length;
  const heads = data.heads as { id: string; ind: number; prev: number; att: number[][] }[];
  const nll = data.nll as number[]; // nll[k] = loss of predicting token k+1 from the tokens up to k
  const meanNll = data.meanNll as number[];

  let hi = $state(1); // start on head 5.5
  let q = $state(17); // query position: the 5th word of the second copy
  const head = $derived(heads[hi]);
  const row = $derived(head.att[q]);
  const best = $derived(row.reduce((b, v, j) => (v > row[b] ? j : b), 0));
  const inSecond = $derived(q >= L + 1);
  const target1 = $derived(inSecond ? q - L + 1 : -1); // position of the token after the earlier copy of the query token
  const nextTok = $derived(q + 1 < T ? tokens[q + 1] : null);
  const w = (x: number) => x.toFixed(2);
  const name = (i: number) => (i === 0 ? 'the start token' : `“${tokens[i].trim()}”`);

  // heat map geometry
  const CELL = 10;
  const LEFT = 26;
  const TOP = 6;
  const W = LEFT + T * CELL + 4;
  const H = TOP + T * CELL + 22;
  const cellFill = (v: number) => `color-mix(in srgb, var(--c-value) ${Math.round(Math.min(1, v) * 100)}%, transparent)`;

  // loss bars: mean over 200 lists, words 1 to 12, first copy vs second copy
  const BW = 7;
  const BH = 70;
  const CW = 36 + L * 22;
  const maxLoss = 18;
  const bh = (v: number) => (Math.min(v, maxLoss) / maxLoss) * BH;
  const d2 = $derived(q >= 1 ? nll[q] : 0);
  const summary = $derived(
    `Head ${head.id}, query ${name(q)} at position ${q}. Largest attention weight ${w(row[best])} on ${name(best)} at position ${best}.` +
      (inSecond ? ` The word after the first copy of the query word is ${name(target1)}, at position ${target1}, with weight ${w(row[target1])}.` : ''),
  );
</script>

<div class="widget ig" data-testid="ig-root" data-head={head.id} data-q={q} data-best={best}>
  <p class="widget-title">Real attention heads of GPT-2 small on a repeated list</p>
  <p class="sim" data-testid="ig-note"><b>Real model, pre-computed.</b> GPT-2 small (124M parameters), run once on <i>start token, 12 random words, the same 12 words again</i>. Rows are the tokens that read (queries), columns the tokens they read from (keys). Nothing runs in your browser.</p>

  <div class="widget-row" role="group" aria-label="Attention head">
    {#each heads as h, i (h.id)}
      <button type="button" class="btn btn-small" class:active={hi === i} aria-pressed={hi === i} data-testid={`ig-head-${h.id}`} onclick={() => (hi = i)}>{h.id}</button>
    {/each}
  </div>
  <p class="facts" data-testid="ig-scores">
    Layer {head.id.split('.')[0]}, head {head.id.split('.')[1]}. Over 200 lists: induction score <b data-testid="ig-ind">{w(head.ind)}</b>, previous-token score <b data-testid="ig-prev">{w(head.prev)}</b>.
  </p>

  <div class="svgbox">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Attention map of head ${head.id}: 25 rows, 25 columns. ${summary}`} data-testid="ig-map">
      {#each head.att as r, i (i)}
        {#each r as v, j (j)}
          {#if v >= 0.01}<rect x={LEFT + j * CELL} y={TOP + i * CELL} width={CELL} height={CELL} fill={cellFill(v)} />{/if}
        {/each}
      {/each}
      <rect x={LEFT} y={TOP} width={T * CELL} height={T * CELL} fill="none" stroke="var(--border)" />
      <line x1={LEFT} x2={LEFT + T * CELL} y1={TOP + (L + 1) * CELL} y2={TOP + (L + 1) * CELL} stroke="var(--text-muted)" stroke-dasharray="3 3" />
      <line y1={TOP} y2={TOP + T * CELL} x1={LEFT + (L + 1) * CELL} x2={LEFT + (L + 1) * CELL} stroke="var(--text-muted)" stroke-dasharray="3 3" />
      <!-- the selected query row -->
      <rect x={LEFT - 1} y={TOP + q * CELL - 1} width={T * CELL + 2} height={CELL + 2} fill="none" stroke="var(--text)" stroke-width="1.5" />
      <!-- the induction target for this query -->
      {#if target1 >= 0}
        <rect x={LEFT + target1 * CELL - 1} y={TOP + q * CELL - 1} width={CELL + 2} height={CELL + 2} fill="none" stroke="var(--c-second)" stroke-width="2.2" data-testid="ig-target" />
      {/if}
      {#each [1, 6, 12, 18, 24] as k (k)}
        <text x={LEFT - 4} y={TOP + k * CELL + 8} text-anchor="end" font-size="8" fill="var(--text-muted)">{k}</text>
        <text x={LEFT + k * CELL + 5} y={TOP + T * CELL + 10} text-anchor="middle" font-size="8" fill="var(--text-muted)">{k}</text>
      {/each}
      <text x={LEFT + (T * CELL) / 2} y={H - 2} text-anchor="middle" font-size="9" fill="var(--text-muted)">position read from (key)</text>
    </svg>
  </div>
  <p class="legend">Blue: attention weight (darker is larger). Dashed lines: copy 2 starts after position 12. Black frame: the selected query. Pink frame: the token after the first copy of the query word, which an induction head should read.</p>

  <Slider label="Query position" value={q} min={1} max={T - 1} step={1} digits={0} format={(x) => `${x}${x >= L + 1 ? ' (copy 2)' : ' (copy 1)'}`} oninput={(x) => (q = x)} />
  <div class="readout" data-testid="ig-readout" aria-live="polite">
    <p>Query {name(q)}, position <b>{q}</b>. Largest weight: <b data-testid="ig-best-w">{w(row[best])}</b> on {name(best)} (position <b data-testid="ig-best">{best}</b>).</p>
    {#if inSecond}
      <p>The word after the first copy of the query word is {name(target1)} (position {target1}), with weight <b data-testid="ig-target-w">{w(row[target1])}</b>.</p>
      {#if nextTok && q < 2 * L}<p>The word that really comes next is {name(q + 1)}.</p>{/if}
    {:else}
      <p>Copy 1: no earlier copy of this word exists, so an induction head has nothing to find.</p>
    {/if}
    <p>Loss when GPT-2 predicts the word at position {q + 1 <= 2 * L ? q + 1 : '–'}: <b data-testid="ig-loss">{q + 1 <= 2 * L ? `${nll[q].toFixed(2)} nats` : 'not defined (end of text)'}</b>.</p>
  </div>

  <p class="lab2">Loss per word, average over 200 random lists (nats; lower is better)</p>
  <div class="svgbox">
    <svg viewBox={`0 -8 ${CW} ${BH + 38}`} role="img" aria-label="Bar chart of the mean loss per word. In copy 1 every word has a loss of 12 to 17 nats. In copy 2 the loss falls from 10 nats at the first word to 2.8 nats at the second and below 1.1 from the fourth." data-testid="ig-loss-chart">
      {#each Array.from({ length: L }, (_, j) => j) as j (j)}
        <rect x={34 + j * 22} y={BH - bh(meanNll[j])} width={BW} height={bh(meanNll[j])} fill="var(--c-neutral)" />
        <rect x={34 + j * 22 + BW + 1} y={BH - bh(meanNll[L + j])} width={BW} height={bh(meanNll[L + j])} fill="var(--c-value)" />
        <text x={34 + j * 22 + BW} y={BH + 11} text-anchor="middle" font-size="8" fill="var(--text-muted)">{j + 1}</text>
      {/each}
      <line x1="30" x2={CW} y1={BH} y2={BH} stroke="var(--border)" />
      {#each [0, 9, 18] as v (v)}
        <text x="28" y={BH - bh(v) + 3} text-anchor="end" font-size="8" fill="var(--text-muted)">{v}</text>
      {/each}
      <text x={34 + (L * 22) / 2} y={BH + 24} text-anchor="middle" font-size="9" fill="var(--text-muted)">word number in the list</text>
    </svg>
  </div>
  <p class="legend"><span class="key g"></span> first copy <span class="key b"></span> second copy. Bars above 18 nats are cut at 18. The first copy has no earlier copy to find; the second does.</p>
  <p class="widget-hint">Words are random, so nothing but copying can predict them. This shows the behaviour that defines an induction head; it does not show how large models use it.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .lab2 { font-size: 0.85rem; margin: 0.8rem 0.1rem 0.25rem; font-weight: 600; }
  .facts { font-size: 0.85rem; margin: 0.5rem 0.1rem 0; }
  .svgbox { margin-top: 0.4rem; max-width: 100%; }
  svg { display: block; width: 100%; height: auto; }
  .legend { font-size: 0.78rem; color: var(--text-muted); margin: 0.2rem 0.1rem 0.6rem; }
  .readout { margin-top: 0.4rem; font-size: 0.88rem; }
  .readout p { margin: 0.2rem 0.1rem; }
  .key { display: inline-block; width: 0.8rem; height: 0.8rem; vertical-align: -1px; border: 1px solid var(--border); }
  .key.g { background: var(--c-neutral); }
  .key.b { background: var(--c-value); }
</style>
