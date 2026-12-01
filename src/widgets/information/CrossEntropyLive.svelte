<script lang="ts">
  // P1.E3: the true distribution p and the model's q, with the cross-entropy H(p, q) updating live.
  // q can be reshaped by dragging its bars (the other bars rescale so the total stays 1) or through logits and a softmax.
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { fmtS } from './surpriseMath';
  import { setBar, resizeTo, fmtProb } from './entropyMath';
  import {
    KMIN, KMAX, LETTERS, LOGIT_MIN, LOGIT_MAX, TARGETS, MODELS, target, model, ceTermBits, crossEntropyBits, entropyOf,
    softmax, logitsOf, sameP, argmax, type TargetKey, type ModelKey,
  } from './crossEntropyLiveMath';

  const EPS = 1e-9;
  let k = $state(3);
  let tkey = $state<TargetKey | 'custom'>('soft');
  let p = $state<number[]>(target('soft', 3));
  let q = $state<number[]>([0.5, 0.25, 0.25]);
  let z = $state<number[]>(logitsOf([0.5, 0.25, 0.25]));
  let mode = $state<'bars' | 'logits'>('bars');

  const Hp = $derived(entropyOf(p));
  const Hpq = $derived(crossEntropyBits(p, q));
  const Hqp = $derived(crossEntropyBits(q, p));
  const infinite = $derived(!Number.isFinite(Hpq));
  const KL = $derived(infinite ? Infinity : Math.max(0, Hpq - Hp));
  const terms = $derived(p.map((pi, i) => ceTermBits(pi, q[i])));
  const grad = $derived(q.map((qi, i) => qi - p[i]));
  const same = $derived(sameP(p, q));
  const oneHot = $derived(p.some((x) => x >= 1 - EPS));
  const hot = $derived(argmax(p));
  const NAT = Math.LN2;
  const bitsStr = (x: number) => (Number.isFinite(x) ? fmtS(x) : '∞');
  const natsStr = (x: number) => (Number.isFinite(x) ? fmtS(x * NAT) : '∞');

  function setQ(next: number[]) { q = next; z = logitsOf(next); }
  function setK(v: number) {
    const kk = Math.round(v);
    k = kk;
    p = tkey === 'custom' ? resizeTo(p, kk) : target(tkey, kk);
    setQ(resizeTo(q, kk));
  }
  function pickTarget(key: TargetKey) { tkey = key; p = target(key, k); }
  function pickModel(key: ModelKey) { setQ(model(key, p)); }
  function lesson() { k = 3; tkey = 'soft'; p = target('soft', 3); setQ(model('lesson', p)); }
  function swap() { const a = [...p]; p = [...q]; tkey = 'custom'; setQ(a); }
  function setMode(m: 'bars' | 'logits') { if (m === 'logits') z = logitsOf(q); mode = m; }
  function setLogit(i: number, v: number) { z = z.map((x, j) => (j === i ? v : x)); q = softmax(z); }

  // ---- charts ----
  const PAD = { left: 34, right: 8, top: 20, bottom: 22 };
  const CHP = 112;
  const CHQ = 150;
  let W = $state(320);
  let svgQ: SVGSVGElement | undefined = $state();
  const plotW = $derived(Math.max(60, W - PAD.left - PAD.right));
  const cw = $derived(plotW / k);
  const cx = (i: number) => PAD.left + (i + 0.5) * cw;
  const sy = (v: number, ch: number) => ch - PAD.bottom - v * (ch - PAD.bottom - PAD.top);
  const barH = (v: number, ch: number) => v * (ch - PAD.bottom - PAD.top);
  const lab = (v: number) => (k > 4 ? (v <= 1e-12 ? '0' : (() => { const t = String(+v.toFixed(2)); return t === '0' ? '<0.01' : t; })()) : fmtProb(v));
  const snap01 = (v: number) => Math.round(v * 100) / 100;

  let dragIdx = $state(-1);
  function at(e: PointerEvent) {
    const r = svgQ!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const py = ((e.clientY - r.top) / r.height) * CHQ;
    return { i: Math.min(k - 1, Math.max(0, Math.floor((px - PAD.left) / cw))), h: (CHQ - PAD.bottom - py) / (CHQ - PAD.bottom - PAD.top) };
  }
  const setBarQ = (i: number, h: number) => setQ(setBar(q, i, h));
  function down(e: PointerEvent) {
    if (mode !== 'bars') return;
    const a = at(e);
    dragIdx = a.i;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setBarQ(a.i, snap01(a.h));
    e.preventDefault();
  }
  const move = (e: PointerEvent) => { if (dragIdx >= 0) setBarQ(dragIdx, snap01(at(e).h)); };
  function up(e: PointerEvent) { dragIdx = -1; (e.currentTarget as Element).releasePointerCapture?.(e.pointerId); }
  function keys(e: KeyboardEvent, i: number) {
    const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 0.01 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -0.01 : e.key === 'PageUp' ? 0.1 : e.key === 'PageDown' ? -0.1 : 0;
    if (d) setBarQ(i, q[i] + d);
    else if (e.key === 'Home') setBarQ(i, 0);
    else if (e.key === 'End') setBarQ(i, 1);
    else return;
    e.preventDefault();
  }

  const status = $derived.by((): { text: string; cls: string } => {
    const L = (i: number) => LETTERS[i];
    const bad = p.findIndex((pi, i) => pi > EPS && q[i] <= EPS);
    if (bad >= 0)
      return { cls: 'bad', text: `The model gives class ${L(bad)} probability q = 0, but the true distribution gives it p = ${fmtProb(p[bad])}. The model finds an event that really happens impossible, so its surprise is infinite and H(p, q) = ∞. A softmax never outputs exactly 0, but a tiny q gives a huge loss.` };
    if (same)
      return { cls: 'good', text: `q equals p, so H(p, q) = H(p) = ${fmtS(Hp)} bits and the extra is 0. This is the lowest value any q can reach${oneHot ? '.' : `. It is above 0 because the target itself is not certain (its entropy is ${fmtS(Hp)} bits).`}` };
    if (oneHot) {
      const qa = q[hot];
      return { cls: qa < 0.02 ? 'bad' : '', text: `The true distribution is one-hot on class ${L(hot)}, so only q for class ${L(hot)} matters: the loss is −log₂ ${fmtProb(qa)} = ${bitsStr(Hpq)} bits (${natsStr(Hpq)} nats), the surprise of the true class. The other bars change the loss only through ${L(hot)}: they share what ${L(hot)} leaves.${qa < 0.02 ? ' The model was confident and wrong, and the loss is huge.' : ''}` };
    }
    return { cls: '', text: `H(p, q) = ${bitsStr(Hpq)} bits is above the entropy H(p) = ${fmtS(Hp)} bits by ${bitsStr(KL)} bits. That extra is the KL divergence (P1.E4). Moving q toward p lowers the cross-entropy; no q goes below H(p).` };
  });
</script>

<div class="widget ce" data-hp={String(Hp)} data-hpq={String(Hpq)} data-k={String(k)}>
  <p class="widget-title">True distribution p, predicted distribution q, and the loss</p>
  <div class="widget-row chips" role="group" aria-label="True distribution presets">
    <span class="lbl">True p:</span>
    {#each TARGETS as t (t.key)}
      <button type="button" class="btn btn-small" class:active={tkey === t.key} aria-pressed={tkey === t.key} data-testid={`ce-p-${t.key}`} onclick={() => pickTarget(t.key)}>{t.name}</button>
    {/each}
  </div>
  <div class="widget-row chips" role="group" aria-label="Model presets">
    <span class="lbl">Model q:</span>
    {#each MODELS as m (m.key)}
      <button type="button" class="btn btn-small" data-testid={`ce-q-${m.key}`} onclick={() => pickModel(m.key)}>{m.name}</button>
    {/each}
  </div>
  <div class="widget-row chips">
    <button type="button" class="btn btn-small" data-testid="ce-lesson" onclick={lesson}>Lesson example</button>
    <button type="button" class="btn btn-small" data-testid="ce-swap" onclick={swap}>Swap p and q</button>
    <button type="button" class="btn btn-small" class:active={mode === 'bars'} aria-pressed={mode === 'bars'} data-testid="ce-mode-bars" onclick={() => setMode('bars')}>Drag q bars</button>
    <button type="button" class="btn btn-small" class:active={mode === 'logits'} aria-pressed={mode === 'logits'} data-testid="ce-mode-logits" onclick={() => setMode('logits')}>Edit logits</button>
  </div>
  <div class="widget-controls">
    <Slider label="Number of classes K" value={k} min={KMIN} max={KMAX} step={1} oninput={setK} format={(v) => String(Math.round(v))} />
  </div>

  <div class="rowcap">True distribution p (fixed; “Swap” exchanges it with q)</div>
  <div class="chart" bind:clientWidth={W}>
    <svg viewBox={`0 0 ${W} ${CHP}`} width="100%" height={CHP} role="img" aria-label={`True distribution p: ${p.map((v, i) => `${LETTERS[i]} ${fmtProb(v)}`).join(', ')}`}>
      {#each [0, 0.5, 1] as t (t)}
        <line class="grid" x1={PAD.left} x2={W - PAD.right} y1={sy(t, CHP)} y2={sy(t, CHP)} />
        <text class="yt" x={PAD.left - 6} y={sy(t, CHP) + 4} text-anchor="end">{t}</text>
      {/each}
      {#each p as v, i (i)}
        <rect class="bar pbar" class:zero={v <= EPS} x={cx(i) - cw * 0.35} y={v <= EPS ? CHP - PAD.bottom - 2 : sy(v, CHP)} width={cw * 0.7} height={v <= EPS ? 2 : barH(v, CHP)} />
        <text class="pl" x={cx(i)} y={sy(v, CHP) - 5} text-anchor="middle">{lab(v)}</text>
        <text class="let" x={cx(i)} y={CHP - 6} text-anchor="middle">{LETTERS[i]}</text>
      {/each}
    </svg>
  </div>

  <div class="rowcap">Model q (probabilities; they always add up to 1)</div>
  <div class="chart">
    <svg bind:this={svgQ} viewBox={`0 0 ${W} ${CHQ}`} width="100%" height={CHQ} role="group"
      aria-label={`Predicted distribution q over ${k} classes. ${mode === 'bars' ? 'Drag a bar, or focus it and use the arrow keys.' : 'Use the logit sliders below.'}`}>
      {#each [0, 0.5, 1] as t (t)}
        <line class="grid" x1={PAD.left} x2={W - PAD.right} y1={sy(t, CHQ)} y2={sy(t, CHQ)} />
        <text class="yt" x={PAD.left - 6} y={sy(t, CHQ) + 4} text-anchor="end">{t}</text>
      {/each}
      {#each q as v, i (i)}
        <rect class="bar qbar" class:drag={dragIdx === i} class:zero={v <= EPS} x={cx(i) - cw * 0.35} y={v <= EPS ? CHQ - PAD.bottom - 2 : sy(v, CHQ)} width={cw * 0.7} height={v <= EPS ? 2 : barH(v, CHQ)} />
        <text class="pl" x={cx(i)} y={sy(v, CHQ) - 5} text-anchor="middle">{lab(v)}</text>
        <text class="let" x={cx(i)} y={CHQ - 6} text-anchor="middle">{LETTERS[i]}</text>
      {/each}
      {#if mode === 'bars'}
        <rect class="grab" data-testid="ce-grab" x={PAD.left} y={PAD.top - 12} width={plotW} height={CHQ - PAD.bottom - PAD.top + 12}
          onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} />
        {#each q as v, i (i)}
          <g class="hand" role="slider" tabindex="0" data-testid={`ce-bar-${i}`} aria-label={`Predicted probability q of class ${LETTERS[i]}`}
            aria-orientation="vertical" aria-valuemin="0" aria-valuemax="1" aria-valuenow={v}
            aria-valuetext={`${LETTERS[i]}: q = ${fmtProb(v)}`} onkeydown={(e) => keys(e, i)}>
            <rect class="ring" x={cx(i) - cw / 2 + 1} y={PAD.top - 12} width={cw - 2} height={CHQ - PAD.bottom - PAD.top + 12} rx="3" />
          </g>
        {/each}
      {/if}
    </svg>
  </div>

  {#if mode === 'logits'}
    <div class="widget-controls logits" data-testid="ce-logits">
      {#each z as v, i (i)}
        <Slider label={`Logit z for class ${LETTERS[i]}`} value={v} min={LOGIT_MIN} max={LOGIT_MAX} step={0.1} oninput={(x) => setLogit(i, x)} format={(x) => fmt(x, 1)} />
      {/each}
      <p class="widget-hint">q = softmax(z). Adding the same number to every logit changes nothing.</p>
    </div>
  {/if}

  <div class="rowcap">Each class’s share of the cross-entropy, −p log₂ q, in bits (they add up to H(p, q); ∞ means p is above 0 and q is 0)</div>
  <div class="cells" style:margin-left={`${PAD.left}px`} style:margin-right={`${PAD.right}px`} style:grid-template-columns={`repeat(${k}, 1fr)`} data-testid="ce-terms">
    {#each terms as t, i (i)}<span>{Number.isFinite(t) ? fmt(t, k > 4 ? 2 : 3) : '∞'}</span>{/each}
  </div>
  <div class="rowcap">Gradient of the loss with respect to the logits, q − p (the model is pushed to lower the classes with a positive entry)</div>
  <div class="cells grad" style:margin-left={`${PAD.left}px`} style:margin-right={`${PAD.right}px`} style:grid-template-columns={`repeat(${k}, 1fr)`} data-testid="ce-grad">
    {#each grad as g, i (i)}<span>{fmt(g, k > 4 ? 2 : 3)}</span>{/each}
  </div>

  <div class="readouts two" data-testid="ce-readouts">
    <div>entropy H(p) = <b data-testid="ce-hp">{fmtS(Hp)}</b> bits (<span data-testid="ce-hp-nats">{fmtS(Hp * NAT)}</span> nats)</div>
    <div class="loss">cross-entropy H(p, q) = <b data-testid="ce-hpq">{bitsStr(Hpq)}</b> bits (<span data-testid="ce-hpq-nats">{natsStr(Hpq)}</span> nats)</div>
    <div>extra H(p, q) − H(p) = <b data-testid="ce-kl">{bitsStr(KL)}</b> bits (<span data-testid="ce-kl-nats">{natsStr(KL)}</span> nats)</div>
    <div>swapped roles, H(q, p) = <b data-testid="ce-hqp">{bitsStr(Hqp)}</b> bits</div>
  </div>
  <p class="status {status.cls}" data-testid="ce-status" aria-live="polite">{status.text}</p>
  <p class="widget-hint">Drag on the q chart (it snaps to 0.01), or Tab to a bar and use the arrow keys (0.01), Page Up and Page Down (0.1), Home (0) and End (1). “Edit logits” changes q through a softmax instead. Values are rounded for display.</p>
</div>

<style>
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .chips { margin-top: 0.5rem; }
  .lbl { font-size: 0.85rem; font-weight: 700; min-width: 4.6rem; }
  .chart { width: 100%; }
  svg { display: block; overflow: visible; touch-action: none; user-select: none; -webkit-user-select: none; font-family: var(--font-sans); }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .yt { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .bar { fill: var(--c-value); }
  .pbar { fill: var(--c-second); }
  .bar.drag { fill: color-mix(in srgb, var(--c-value) 75%, var(--text)); }
  .bar.zero { fill: var(--c-neutral); }
  .pl { fill: var(--text); font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .let { fill: var(--text-muted); font-size: 13px; font-weight: 700; }
  .grab { fill: transparent; cursor: ns-resize; }
  .hand { pointer-events: none; outline: none; }
  .hand .ring { fill: none; stroke: transparent; stroke-width: 2.5; }
  .hand:focus-visible .ring { stroke: var(--text); }
  .rowcap { margin: 0.55rem 0.25rem 0.15rem; font-size: 0.82rem; color: var(--text-muted); }
  .cells { display: grid; font-size: 0.74rem; font-variant-numeric: tabular-nums; text-align: center; }
  .cells span { white-space: nowrap; }
  .cells.grad { color: var(--c-grad); font-weight: 600; }
  .logits { display: grid; gap: 0.2rem; margin-top: 0.4rem; }
  .readouts div { overflow-wrap: anywhere; }
  .readouts b { color: var(--c-value); }
  .readouts .loss { font-weight: 600; }
</style>
