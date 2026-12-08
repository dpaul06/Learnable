<script lang="ts">
  // P10.C6 signature widget, two panels. Panel 1: the angle of one RoPE pair at one position beyond the
  // training length under four rules, computed from the formulas (P7.14 notation, d_k = 64, L = 2048).
  // Panel 2: accuracy against the position of the answer, copied from Tables 1, 5, 6 and 7 of Liu et al. (2023).
  // No animation, no randomness.
  import Slider from '../kit/Slider.svelte';
  import {
    L_TRAIN, PAIRS, SCALES, METHODS, TWO_PI, thetaFor, theta, wavelength, seenAngle, unseenPairs, mod2pi,
    LOST, LOST_INDEX, lostModels, ntkBase, yarnLogitFactor,
  } from './LongCtxFns';

  let { show = 'both' }: { show?: 'both' | 'angles' | 'retrieval' } = $props();
  let s = $state(8);
  let m = $state(16000);
  let pair = $state(24);

  let docs = $state(20);
  let model = $state('gpt35');
  let pos = $state(2);

  const rows = $derived(
    METHODS.map((me) => {
      const th = thetaFor(me.id, pair, s);
      const ang = m * th;
      return { ...me, th, ratio: th / theta(pair), ang, turns: ang / TWO_PI, seen: seenAngle(me.id, pair, s, m) };
    }),
  );
  const unseen = $derived(Object.fromEntries(METHODS.map((me) => [me.id, unseenPairs(me.id, s, m)])) as Record<string, number[]>);
  const arc = $derived(Math.min(L_TRAIN * theta(pair), TWO_PI));
  const fullRing = $derived(L_TRAIN * theta(pair) >= TWO_PI);

  // dial geometry
  const R = 24, CY = 34;
  const cx = (k: number) => 40 + k * 80;
  const pt = (k: number, a: number, r = R) => [cx(k) + r * Math.sin(a), CY - r * Math.cos(a)];
  function arcPath(k: number, a: number) {
    const [x1, y1] = pt(k, 0);
    const [x2, y2] = pt(k, a);
    return `M ${x1} ${y1} A ${R} ${R} 0 ${a > Math.PI ? 1 : 0} 1 ${x2} ${y2}`;
  }
  const MAP_Y = 118, CW = 9;
  const turnText = (t: number) => (t >= 100 ? t.toFixed(0) : t.toFixed(2));

  // panel 2
  const models = $derived(lostModels(docs));
  const mod = $derived(models.find((x) => x.id === model) ?? models[0]);
  const idx = $derived(LOST_INDEX[docs]);
  const vals = $derived(LOST[docs][mod.id]);
  const p = $derived(Math.min(pos, idx.length - 1));
  const acc = $derived(vals[p]);
  const best = $derived(Math.max(...vals));
  const worst = $derived(Math.min(...vals));
  const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10 > 3 ? 0 : n % 10]}`;
  const Y0 = 30, Y1 = 80, PX0 = 38, PX1 = 306;
  const yy = (v: number) => 174 - ((v - Y0) / (Y1 - Y0)) * 128;
  const xx = (k: number) => (idx.length === 1 ? (PX0 + PX1) / 2 : PX0 + (k / (idx.length - 1)) * (PX1 - PX0));
  const line = $derived(vals.map((v, k) => `${k ? 'L' : 'M'} ${xx(k)} ${yy(v)}`).join(' '));
  const swidth = $derived(268 / docs);
  const summary2 = $derived(
    `${mod.name}, ${docs} documents. Accuracy by position of the answer document: ${idx.map((n, k) => `${ordinal(n + 1)} ${vals[k]}%`).join(', ')}. Closed-book ${mod.closed}%, oracle ${mod.oracle}%.`,
  );
  const summary1 = $derived(
    `Scale ${s}, position ${m}, pair ${pair}. Pairs showing an angle not seen in training: plain ${unseen.plain.length}, interpolation ${unseen.pi.length}, NTK-aware ${unseen.ntk.length}, YaRN ${unseen.yarn.length}.`,
  );
</script>

<div class="nd" data-testid={`nd-root-${show}`} data-s={s} data-m={m} data-pair={pair} data-unseen={METHODS.map((x) => unseen[x.id].length).join(',')} data-docs={docs} data-model={mod.id} data-pos={p} data-acc={acc}>
{#if show !== 'retrieval'}
  <div class="head">Rotation angles beyond the training length <span class="sub">(d<sub>k</sub> = 64, trained on {L_TRAIN} positions)</span></div>
  <div class="title">Scale s <span class="sub">(extended length = {L_TRAIN * s})</span></div>
  <div class="row">
    {#each SCALES as n}
      <button type="button" class="pill" aria-pressed={s === n} data-testid={`nd-s-${n}`} onclick={() => (s = n)}>{n}</button>
    {/each}
  </div>
  <div class="sliders">
    <Slider label="Position m" bind:value={m} min={0} max={32768} step={64} digits={0} format={(v) => v.toLocaleString('en-US')} />
    <Slider label="Pair i" bind:value={pair} min={0} max={PAIRS - 1} step={1} digits={0} format={(v) => `${v} (wavelength ${wavelength(v) < 1000 ? wavelength(v).toFixed(1) : Math.round(wavelength(v)).toLocaleString('en-US')})`} />
  </div>

  <svg class="plot" viewBox="0 0 320 {MAP_Y + 4 * 13 + 10}" role="img" aria-label={summary1} data-testid="nd-plot1">
    {#each rows as r, k}
      <circle cx={cx(k)} cy={CY} r={R} class="ring" />
      {#if fullRing}
        <circle cx={cx(k)} cy={CY} r={R} class="arc" />
      {:else}
        <path d={arcPath(k, arc)} class="arc" />
      {/if}
      {#if r.seen}
        <circle cx={pt(k, mod2pi(r.ang))[0]} cy={pt(k, mod2pi(r.ang))[1]} r="5" class="dot ok" data-testid={`nd-dot-${r.id}`} data-seen="true" />
      {:else}
        <g data-testid={`nd-dot-${r.id}`} data-seen="false">
          <circle cx={pt(k, mod2pi(r.ang))[0]} cy={pt(k, mod2pi(r.ang))[1]} r="6" class="dot bad" />
          <path d="M {pt(k, mod2pi(r.ang))[0] - 3} {pt(k, mod2pi(r.ang))[1] - 3} l 6 6 m 0 -6 l -6 6" class="x" />
        </g>
      {/if}
      <text x={cx(k)} y="72" class="t strong" text-anchor="middle">{r.name}</text>
      <text x={cx(k)} y="84" class="t dim" text-anchor="middle" data-testid={`nd-ratio-${r.id}`}>θ′/θ {r.ratio.toFixed(3)}</text>
      <text x={cx(k)} y="96" class="t dim" text-anchor="middle">{turnText(r.turns)} turns</text>
      <text x={cx(k)} y="108" class={r.seen ? 't' : 't bad'} text-anchor="middle" data-testid={`nd-status-${r.id}`}>{r.seen ? 'seen' : '× NEW angle'}</text>
    {/each}
    {#each METHODS as me, k}
      <text x="0" y={MAP_Y + k * 13 + 10} class="t dim">{['plain', 'PI', 'NTK', 'YaRN'][k]}</text>
      {#each Array(PAIRS) as _, i}
        {#if unseen[me.id].includes(i)}
          <rect x={32 + i * CW} y={MAP_Y + k * 13} width={CW - 1} height="11" class="cell bad" data-testid={`nd-cell-${me.id}-${i}`} data-seen="false" />
          <path d="M {33 + i * CW} {MAP_Y + k * 13 + 3} l 6 5 m 0 -5 l -6 5" class="x2" />
        {:else}
          <rect x={32 + i * CW} y={MAP_Y + k * 13} width={CW - 1} height="11" class="cell ok" data-testid={`nd-cell-${me.id}-${i}`} data-seen="true" />
        {/if}
      {/each}
    {/each}
    <rect x={31 + pair * CW} y={MAP_Y - 2} width={CW + 1} height="54" class="sel" />
  </svg>
  <p class="legend">Thick arc: the part of a turn seen in training. Red cross: an angle outside it. Grid: pairs 0 to 31, red = unseen angle; the outlined column is the chosen pair.</p>
  <dl class="stats">
    <div class="st"><dt>Pairs with an unseen angle</dt><dd data-testid="nd-unseen">plain {unseen.plain.length}, PI {unseen.pi.length}, NTK {unseen.ntk.length}, YaRN {unseen.yarn.length}</dd></div>
    <div class="st"><dt>NTK-aware base b′</dt><dd data-testid="nd-base">{Math.round(ntkBase(s)).toLocaleString('en-US')}</dd></div>
    <div class="st"><dt>YaRN logit factor 1/t</dt><dd data-testid="nd-temp">{yarnLogitFactor(s).toFixed(3)}</dd></div>
  </dl>
  <p class="note">Only each pair's angle is checked, as in P7.14. Whether a model works at this length has to be tested.</p>

{/if}
{#if show !== 'angles'}
  <div class="head">Where the answer sits in the input <span class="sub">(numbers from Liu et al., 2023)</span></div>
  <div class="title">Documents in the input</div>
  <div class="row">
    {#each [10, 20, 30] as n}
      <button type="button" class="pill" aria-pressed={docs === n} data-testid={`nd-docs-${n}`} onclick={() => (docs = n)}>{n}</button>
    {/each}
  </div>
  <div class="title">Model</div>
  <div class="row">
    {#each models as x}
      <button type="button" class="pill wide" aria-pressed={mod.id === x.id} data-testid={`nd-model-${x.id}`} onclick={() => (model = x.id)}>{x.name}</button>
    {/each}
  </div>
  <div class="sliders">
    <Slider label="Document with the answer" bind:value={pos} min={0} max={idx.length - 1} step={1} digits={0} format={(v) => ordinal(idx[Math.min(v, idx.length - 1)] + 1) + ` of ${docs}`} />
  </div>

  <svg class="plot" viewBox="0 0 320 228" role="img" aria-label={summary2} data-testid="nd-plot2">
    {#each Array(docs) as _, j}
      <rect x={26 + j * swidth} y="2" width={Math.max(swidth - 1.5, 1.5)} height="14" rx="1.5" class={j === idx[p] ? 'doc needle' : 'doc'} />
    {/each}
    <text x="26" y="32" class="t dim">{docs} documents; the filled one holds the answer</text>
    {#each [30, 40, 50, 60, 70, 80] as g}
      <line x1={PX0 - 6} x2={PX1 + 8} y1={yy(g)} y2={yy(g)} class="grid" />
      <text x="0" y={yy(g) + 3.5} class="t dim">{g}</text>
    {/each}
    <line x1={PX0 - 6} x2={PX1 + 8} y1={yy(mod.closed)} y2={yy(mod.closed)} class="closed" data-testid="nd-closed" />
    <path d={line} class="curve" />
    {#each vals as v, k}
      <circle cx={xx(k)} cy={yy(v)} r={k === p ? 6 : 4} class={k === p ? 'pt sel' : 'pt'} data-testid={`nd-pt-${k}`} />
      <text x={xx(k)} y={yy(v) - (k === p ? 10 : 8)} class={k === p ? 't strong' : 't'} text-anchor="middle">{v.toFixed(1)}</text>
      <text x={xx(k)} y="190" class="t dim" text-anchor="middle">{idx[k] + 1}</text>
    {/each}
    <text x={(PX0 + PX1) / 2} y="205" class="t dim" text-anchor="middle">position of the document with the answer</text>
    <text x="0" y="222" class="t dim">dashed line: closed-book, no documents ({mod.closed}%)</text>
  </svg>
  <dl class="stats">
    <div class="st"><dt>Accuracy, answer in {ordinal(idx[p] + 1)} document</dt><dd data-testid="nd-acc">{acc.toFixed(1)}%</dd></div>
    <div class="st"><dt>Best minus worst position</dt><dd data-testid="nd-spread">{(best - worst).toFixed(1)} points</dd></div>
    <div class="st"><dt>Closed-book / oracle</dt><dd data-testid="nd-ref">{mod.closed.toFixed(1)}% / {mod.oracle.toFixed(1)}%</dd></div>
    <div class="st"><dt>Below closed-book?</dt><dd data-testid="nd-below" class:bad={acc < mod.closed}>{acc < mod.closed ? `yes, by ${(mod.closed - acc).toFixed(1)} points` : 'no'}</dd></div>
  </dl>
  <p class="note">Multi-document question answering on NaturalQuestions-Open questions with Wikipedia passages, greedy decoding (Liu et al., 2023, Appendix G). Values are copied from the paper's tables, not re-run. All six models date from 2023.</p>
{/if}
</div>

<style>
  .nd { max-width: 32rem; margin-inline: auto; }
  .nd button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .head { margin: 0.2rem 0 0.2rem; font-size: 0.92rem; font-weight: 700; }
  .head:not(:first-child) { margin-top: 1.1rem; padding-top: 0.7rem; border-top: 1px solid var(--border); }
  .head:first-child { margin-top: 0; }
  .title { margin: 0.5rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .sliders { display: grid; gap: 0.4rem; margin-top: 0.5rem; }
  .pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.9rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .pill.wide { font-size: 0.8rem; padding-inline: 0.45rem; }
  .pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .plot { display: block; width: 100%; height: auto; margin-top: 0.5rem; }
  .t { font: 10px var(--font-mono, monospace); fill: var(--text); font-variant-numeric: tabular-nums; }
  .t.dim { fill: var(--text-muted); }
  .t.strong { font-weight: 700; }
  .t.bad { fill: var(--c-bad); font-weight: 700; }
  .ring { fill: none; stroke: var(--c-axis); stroke-width: 1; stroke-dasharray: 2 2; }
  .arc { fill: none; stroke: var(--c-value); stroke-width: 5; opacity: 0.55; }
  .dot.ok { fill: var(--text); stroke: var(--bg); stroke-width: 1.5; }
  .dot.bad { fill: var(--c-bad); stroke: var(--bg); stroke-width: 1; }
  .x { stroke: var(--bg); stroke-width: 1.6; fill: none; }
  .x2 { stroke: var(--bg); stroke-width: 1.4; fill: none; }
  .cell.ok { fill: color-mix(in srgb, var(--c-value) 45%, var(--bg)); }
  .cell.bad { fill: var(--c-bad); }
  .sel { fill: none; stroke: var(--text); stroke-width: 1.6; }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .closed { stroke: var(--text); stroke-width: 1.4; stroke-dasharray: 5 3; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .pt { fill: var(--c-value); stroke: var(--bg); stroke-width: 1.5; }
  .pt.sel { fill: var(--c-second); }
  .doc { fill: none; stroke: var(--c-axis); stroke-width: 1; }
  .doc.needle { fill: var(--c-second); stroke: var(--c-second); }
  .legend { margin: 0.3rem 0; font-size: 0.78rem; color: var(--text-muted); }
  .stats { display: grid; grid-template-columns: 1fr; gap: 0.1rem; margin: 0.3rem 0; }
  .st { display: flex; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--border); padding: 0.15rem 0; }
  dt { font-size: 0.82rem; }
  dd { margin: 0; font: 0.82rem var(--font-mono); font-variant-numeric: tabular-nums; text-align: right; }
  dd.bad { color: var(--c-bad); font-weight: 700; }
  .note { margin: 0.3rem 0 0; font-size: 0.8rem; color: var(--text-muted); overflow-wrap: anywhere; }
  :global(html[data-lite='true']) .nd * { transition: none; animation: none; }
</style>
