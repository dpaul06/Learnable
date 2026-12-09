<script lang="ts">
  // P10.C3 signature widget: which query heads share which key-value head (MHA, GQA, MQA), the latent of MLA,
  // and the KV-cache size per token computed from the formula for a published model shape. No animation.
  import {
    MODELS, CTXS, BYTES, groupOptions, mlaDims, elementsPerToken, bytesPerToken, drawnGroups, describe, fmtInt, fmtSize,
    type Scheme,
  } from './KvSharingFns';

  let mi = $state(2); // Mistral-7B v0.3
  let scheme = $state<Scheme>('gqa');
  let g = $state(8);
  let ctx = $state(32768);

  const m = $derived(MODELS[mi]);
  const gopts = $derived(groupOptions(m.heads));
  const perTok = $derived(bytesPerToken(m, scheme, g));
  const mhaTok = $derived(bytesPerToken(m, 'mha', m.heads));
  const total = $derived(perTok * ctx);
  const ratio = $derived(mhaTok / perTok);
  const share = $derived(Math.max(0.012, perTok / mhaTok));
  const published = $derived(scheme === m.published && (scheme !== 'gqa' || g === m.kvHeads));

  function pickModel(i: number) {
    mi = i;
    scheme = MODELS[i].published;
    g = MODELS[i].published === 'gqa' ? MODELS[i].kvHeads : (groupOptions(MODELS[i].heads)[0] ?? 2);
  }
  function pickScheme(s: Scheme) {
    if (s === 'gqa') {
      if (!gopts.length) return;
      if (!gopts.includes(g)) g = gopts.includes(m.kvHeads) ? m.kvHeads : gopts[0];
    }
    scheme = s;
  }

  // drawing: 8 query heads, rows 26 px apart
  const ROW = 26, Y0 = 26;
  const yc = (i: number) => Y0 + i * ROW + 10;
  const nd = $derived(drawnGroups(m, scheme, g));
  const per = $derived(8 / nd);
  const groups = $derived(Array.from({ length: nd }, (_, j) => {
    const top = Y0 + j * per * ROW;
    const h = per * ROW - 6;
    return { j, top, h, cy: top + h / 2 };
  }));

  const formula = $derived.by(() => {
    if (scheme === 'mla') {
      const { dc, dr } = mlaDims(m);
      return `(${dc} + ${dr}) × ${m.layers} layers × ${BYTES} bytes`;
    }
    const n = scheme === 'mha' ? m.heads : scheme === 'mqa' ? 1 : g;
    return `2 × ${n} KV head${n === 1 ? '' : 's'} × ${m.dk} × ${m.layers} layers × ${BYTES} bytes`;
  });
  const label = $derived(scheme === 'gqa' ? `GQA with ${g} groups` : scheme.toUpperCase());
  const over = $derived(m.ctxMax !== null && ctx > m.ctxMax);
  const aria = $derived(`${describe(m, scheme, g)} The drawing shows 8 query heads. KV cache: ${fmtInt(perTok)} bytes per token.`);
</script>

<div class="ks" data-testid="ks-root" data-model={m.id} data-scheme={scheme} data-g={g} data-ctx={ctx} data-bytes={perTok}>
  <div class="title">Model shape <span class="sub">(from its published config)</span></div>
  <div class="row">
    {#each MODELS as mo, i}
      <button type="button" class="pill" aria-pressed={mi === i} data-testid={`ks-model-${mo.id}`} onclick={() => pickModel(i)}>{mo.name}</button>
    {/each}
  </div>

  <div class="title">Attention type <span class="sub">(published: {m.published === 'gqa' ? `GQA, ${m.kvHeads} groups` : m.published.toUpperCase()})</span></div>
  <div class="row">
    <button type="button" class="pill" aria-pressed={scheme === 'mha'} data-testid="ks-s-mha" onclick={() => pickScheme('mha')}>MHA</button>
    <button type="button" class="pill" aria-pressed={scheme === 'gqa'} aria-disabled={!gopts.length} data-testid="ks-s-gqa" onclick={() => pickScheme('gqa')}>GQA</button>
    <button type="button" class="pill" aria-pressed={scheme === 'mqa'} data-testid="ks-s-mqa" onclick={() => pickScheme('mqa')}>MQA</button>
    <button type="button" class="pill" aria-pressed={scheme === 'mla'} data-testid="ks-s-mla" onclick={() => pickScheme('mla')}>MLA</button>
  </div>
  {#if scheme === 'gqa'}
    <div class="title">Groups <span class="sub">(key-value heads; must divide {m.heads})</span></div>
    <div class="row">
      {#each gopts as o}
        <button type="button" class="pill small" aria-pressed={g === o} data-testid={`ks-g-${o}`} onclick={() => (g = o)}>{o}</button>
      {/each}
    </div>
  {:else if !gopts.length}
    <p class="note" data-testid="ks-prime">GQA is off for this model: {m.heads} is a prime number, so only 1 group (MQA) or {m.heads} groups (MHA) divide the heads evenly.</p>
  {/if}

  <svg class="plot" viewBox="0 0 320 250" role="img" aria-label={aria} data-testid="ks-plot">
    <text x="8" y="14" class="t dim">query heads (8 drawn)</text>
    <text x="312" y="14" class="t dim" text-anchor="end">{scheme === 'mla' ? 'stored: the latent' : 'stored: keys and values'}</text>
    {#if scheme !== 'mla'}
      {#each Array(8) as _, i}
        <rect x="8" y={Y0 + i * ROW} width="54" height="20" rx="4" class="q" />
        <text x="35" y={yc(i) + 4} class="t" text-anchor="middle">query {i + 1}</text>
      {/each}
      {#each groups as gr}
        {#each Array(per) as _, k}
          <line x1="62" y1={yc(gr.j * per + k)} x2="216" y2={gr.cy} class="ln" />
        {/each}
        <rect x="216" y={gr.top} width="96" height={gr.h} rx="5" class="kv" data-testid={`ks-kv-${gr.j}`} />
        <text x="264" y={gr.cy + 4} class="t" text-anchor="middle">K,V head {gr.j + 1}</text>
      {/each}
    {:else}
      {#each Array(8) as _, i}
        <rect x="8" y={Y0 + i * ROW} width="54" height="20" rx="4" class="q" />
        <text x="35" y={yc(i) + 4} class="t" text-anchor="middle">query {i + 1}</text>
        <line x1="62" y1={yc(i)} x2="112" y2={yc(i)} class="ln" />
        <rect x="112" y={Y0 + i * ROW} width="62" height="20" rx="4" class="calc" />
        <text x="143" y={yc(i) + 4} class="t dim" text-anchor="middle">k,v {i + 1}</text>
        <line x1="174" y1={yc(i)} x2="216" y2="112" class="ln dash" />
      {/each}
      <rect x="216" y="82" width="96" height="60" rx="5" class="kv" data-testid="ks-latent" />
      <text x="264" y="108" class="t" text-anchor="middle">latent c</text>
      <text x="264" y="124" class="t dim" text-anchor="middle">{mlaDims(m).dc} numbers</text>
      <rect x="216" y="158" width="96" height="34" rx="5" class="kv" />
      <text x="264" y="172" class="t" text-anchor="middle">RoPE key</text>
      <text x="264" y="186" class="t dim" text-anchor="middle">{mlaDims(m).dr} numbers</text>
      <text x="143" y="246" class="t dim" text-anchor="middle">dashed: rebuilt, not stored</text>
    {/if}
  </svg>
  <p class="desc" data-testid="ks-desc" aria-live="polite">{describe(m, scheme, g)} <span class="sub" data-testid="ks-draw">{scheme === 'gqa' ? `In the drawing each box is used by ${per} of the 8 drawn query heads; in the real model, by ${m.heads / g}.` : 'The drawing shows 8 query heads.'}</span></p>

  <div class="title">Context length <span class="sub">(tokens, one sequence)</span></div>
  <div class="row">
    {#each CTXS as c}
      <button type="button" class="pill small" aria-pressed={ctx === c} data-testid={`ks-ctx-${c}`} onclick={() => (ctx = c)}>{fmtInt(c)}</button>
    {/each}
  </div>

  <div class="meter" data-testid="ks-meter">
    <p class="verdict">KV cache: <b data-testid="ks-pertok">{fmtInt(perTok)} bytes per token</b> ({label}{published ? ', as published' : ', what-if'})</p>
    <p class="formula" data-testid="ks-formula">{formula}</p>
    <svg viewBox="0 0 320 62" class="bars" role="img" aria-label={`Bar chart: ${label} uses ${(share * 100).toFixed(1)} percent of the cache of full multi-head attention for this shape`}>
      <text x="0" y="12" class="t dim">full MHA, same shape</text>
      <rect x="0" y="17" width="312" height="12" class="bmha" />
      <text x="0" y="46" class="t dim">{label}</text>
      <rect x="0" y="51" width={312 * share} height="10" class="bthis" />
    </svg>
    <dl class="stats">
      <div class="st"><dt>Per token</dt><dd data-testid="ks-kib">{fmtSize(perTok)}</dd></div>
      <div class="st"><dt>At {fmtInt(ctx)} tokens</dt><dd data-testid="ks-total">{fmtSize(total)}</dd></div>
      <div class="st"><dt>MHA of this shape</dt><dd data-testid="ks-mha">{fmtInt(mhaTok)} B</dd></div>
      <div class="st"><dt>Smaller than MHA by</dt><dd data-testid="ks-ratio">{ratio === 1 ? '1×' : `${ratio >= 10 ? ratio.toFixed(1) : ratio.toFixed(2)}×`}</dd></div>
    </dl>
    {#if m.ctxMax === null}<p class="note" data-testid="ks-noctx">This config states no maximum context length.</p>{/if}
    {#if over}<p class="note warn" data-testid="ks-over">Longer than the {fmtInt(m.ctxMax ?? 0)} tokens this model is documented to handle: shown only for comparison.</p>{/if}
    {#if !published}<p class="note" data-testid="ks-whatif">What-if: {m.name} was trained with {m.published === 'gqa' ? `GQA, ${m.kvHeads} groups` : m.published.toUpperCase()}. This line is the formula for another design on the same shape{scheme === 'mla' ? ', using DeepSeek-V2’s ratios (a latent 4 times the head size and a RoPE key half the head size)' : ''}, not a measurement.</p>{/if}
    {#if m.note && scheme === m.published}<p class="note">{m.note}</p>{/if}
    <p class="note" data-testid="ks-source">Shape: {m.source}. Licence: {m.licence}. Numbers are 2 bytes each (16 bits); 1 GiB = 1,073,741,824 bytes.</p>
  </div>
</div>

<style>
  .ks { max-width: 32rem; margin-inline: auto; }
  .ks button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .title { margin: 0.6rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .pill.small { min-width: 44px; padding-inline: 0.5rem; }
  .pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .pill[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; }
  .plot { display: block; width: 100%; height: auto; margin-top: 0.5rem; }
  .t { font: 10.5px var(--font-mono, monospace); fill: var(--text); }
  .t.dim { fill: var(--text-muted); }
  .q { fill: var(--bg-elev); stroke: var(--c-neutral); }
  .kv { fill: color-mix(in srgb, var(--c-value) 22%, transparent); stroke: var(--c-value); stroke-width: 1.5; }
  .calc { fill: none; stroke: var(--c-neutral); stroke-dasharray: 3 3; }
  .ln { stroke: var(--c-neutral); stroke-width: 1; }
  .ln.dash { stroke-dasharray: 3 3; }
  .desc { margin: 0.3rem 0; font-size: 0.9rem; }
  .meter { margin-top: 0.4rem; }
  .verdict { margin: 0.4rem 0 0.1rem; font-size: 0.9rem; }
  .formula { margin: 0 0 0.3rem; font: 0.8rem var(--font-mono, monospace); color: var(--text-muted); overflow-wrap: anywhere; }
  .bars { display: block; width: 100%; height: auto; }
  .bmha { fill: none; stroke: var(--c-neutral); }
  .bthis { fill: var(--c-value); }
  .stats { display: grid; grid-template-columns: 1fr; gap: 0.1rem; margin: 0.3rem 0; }
  .st { display: flex; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--border); padding: 0.15rem 0; }
  dt { font-size: 0.82rem; }
  dd { margin: 0; font: 0.85rem var(--font-mono); font-variant-numeric: tabular-nums; }
  .note { margin: 0.3rem 0 0; font-size: 0.78rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .note.warn { color: var(--c-bad); }
  :global(html[data-lite='true']) .ks * { transition: none; animation: none; }
</style>
