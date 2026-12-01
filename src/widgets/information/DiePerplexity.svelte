<script lang="ts">
  // P1.E5: the perplexity of a die. Panel one: reshape a six-faced die and read its entropy H and its perplexity 2^H, the
  // number of equally likely faces that would be just as uncertain. Panel two: a model q of that die, scored against the
  // true die p; the perplexity of the model is 2^H(p, q), which is at least 2^H(p).
  import {
    FACES, EPS, DIE_PRESETS, MODEL_PRESETS, entropyBits, perplexity, crossBits, setFace, sameDist, uniform, fmtN,
  } from './diePerplexityMath';

  let panel = $state<'die' | 'model'>('die');
  let p = $state<number[]>(uniform());
  let q = $state<number[]>(uniform());

  const H = $derived(entropyBits(p));
  const PP = $derived(perplexity(p));
  const nz = $derived(p.filter((v) => v > EPS).length);
  const certain = $derived(p.some((v) => v >= 1 - EPS));
  const flat = $derived(p.filter((v) => v > EPS).every((v) => Math.abs(v - 1 / nz) < 1e-6));

  const Hpq = $derived(crossBits(p, q));
  const PPq = $derived(Math.pow(2, Hpq)); // Infinity when q rules out a face that happens
  const kl = $derived(Hpq - H);
  const qHole = $derived(!Number.isFinite(Hpq));

  const status = $derived.by(() => {
    if (certain) return 'One face has probability 1, so H = 0 bits and the perplexity is 1: no uncertainty at all, one effective choice.';
    if (flat && nz === FACES) return 'All 6 faces are equally likely, so H = log₂ 6 = 2.585 bits and the perplexity is exactly 6, the largest possible for six faces.';
    if (flat) return `${FACES - nz} face${FACES - nz === 1 ? ' has' : 's have'} probability 0 and add${FACES - nz === 1 ? 's' : ''} nothing (0 × log 0 is taken as 0). The other ${nz} are equally likely, so the perplexity is exactly ${nz}, as for a fair ${nz}-sided die.`;
    const z = nz < FACES ? `${FACES - nz} face${FACES - nz === 1 ? ' has' : 's have'} probability 0. ` : '';
    return `${z}This die is about as unpredictable as a fair die with ${fmtN(PP, 2)} faces. A perplexity below ${nz} means some faces are much more likely than others.`;
  });
  const mstatus = $derived.by(() => {
    if (qHole) return 'The model gives probability 0 to a face that can happen, so its cross-entropy and its perplexity are infinite: one such token makes the average infinite.';
    if (sameDist(p, q)) return `The model equals the truth, so its perplexity ${fmtN(PPq, 2)} equals the perplexity of the die itself. No model can score lower on data from this die.`;
    return `The model's perplexity is ${fmtN(PPq, 2)} against ${fmtN(PP, 2)} for the truth. The extra factor 2 to the power KL = ${fmtN(Math.pow(2, Math.max(0, kl)), 3)} is the price of the wrong probabilities (KL = ${fmtN(Math.max(0, kl))} bits).`;
  });

  // ---- bar chart (own SVG; drag a bar or use the arrow keys) ----
  const PAD = { left: 30, right: 6, top: 22, bottom: 24 };
  const CH = 210;
  let W = $state(320);
  const bottom = CH - PAD.bottom;
  const plotW = $derived(Math.max(60, W - PAD.left - PAD.right));
  const cw = $derived(plotW / FACES);
  const sy = (v: number) => bottom - v * (bottom - PAD.top);
  const cx = (i: number) => PAD.left + (i + 0.5) * cw;
  const snap01 = (v: number) => Math.round(v * 100) / 100;
  const fmtP = (v: number) => (v <= EPS ? '0' : String(+v.toFixed(2)) === '0' ? '<0.01' : String(+v.toFixed(2)));

  let dragIdx = $state(-1);
  const setP = (i: number, h: number) => { p = setFace(p, i, h); };
  const setQ = (i: number, h: number) => { q = setFace(q, i, h); };
  function at(e: PointerEvent) {
    const svg = (e.currentTarget as SVGElement).ownerSVGElement!;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const py = ((e.clientY - r.top) / r.height) * CH;
    return { i: Math.min(FACES - 1, Math.max(0, Math.floor((px - PAD.left) / cw))), h: (bottom - py) / (bottom - PAD.top) };
  }
  function down(e: PointerEvent, set: (i: number, h: number) => void) {
    const a = at(e);
    dragIdx = a.i;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    set(a.i, snap01(a.h));
    e.preventDefault();
  }
  function move(e: PointerEvent, set: (i: number, h: number) => void) {
    if (dragIdx >= 0) set(dragIdx, snap01(at(e).h));
  }
  function up(e: PointerEvent) {
    dragIdx = -1;
    (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
  }
  function keys(e: KeyboardEvent, i: number, arr: number[], set: (i: number, h: number) => void) {
    const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 0.01 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -0.01 : e.key === 'PageUp' ? 0.1 : e.key === 'PageDown' ? -0.1 : 0;
    if (d) set(i, arr[i] + d);
    else if (e.key === 'Home') set(i, 0);
    else if (e.key === 'End') set(i, 1);
    else return;
    e.preventDefault();
  }

  // ---- the perplexity meter: 1 to 6 effective faces ----
  const mpos = (v: number) => `${((Math.min(6, Math.max(1, v)) - 1) / 5) * 100}%`;
</script>

{#snippet bars(arr: number[], ghost: number[] | null, set: (i: number, h: number) => void, which: string, name: string)}
  <div class="chart" bind:clientWidth={W}>
    <svg viewBox={`0 0 ${W} ${CH}`} width="100%" height={CH} role="group"
      aria-label={`Bar chart of the six face probabilities of the ${name}, adding up to 1. Drag a bar, or focus it and use the arrow keys.`}>
      {#each [0, 0.5, 1] as t (t)}
        <line class="grid" x1={PAD.left} x2={W - PAD.right} y1={sy(t)} y2={sy(t)} />
        <text class="yt" x={PAD.left - 5} y={sy(t) + 4} text-anchor="end">{t}</text>
      {/each}
      {#each arr as v, i (i)}
        <rect class="bar" class:alt={which === 'q'} class:zero={v <= EPS} x={cx(i) - cw * 0.3} y={v <= EPS ? bottom - 2 : sy(v)} width={cw * 0.6} height={v <= EPS ? 2 : v * (bottom - PAD.top)} />
        {#if ghost}
          <line class="ghost" x1={cx(i) - cw * 0.4} x2={cx(i) + cw * 0.4} y1={sy(ghost[i])} y2={sy(ghost[i])} />
        {/if}
        <text class="pl" x={cx(i)} y={sy(Math.max(v, ghost ? ghost[i] : 0)) - 5} text-anchor="middle">{fmtP(v)}</text>
        <text class="let" x={cx(i)} y={CH - 6} text-anchor="middle">{i + 1}</text>
      {/each}
      <rect class="grab" data-testid={`dp-grab-${which}`} x={PAD.left} y={PAD.top - 12} width={plotW} height={bottom - PAD.top + 12}
        onpointerdown={(e) => down(e, set)} onpointermove={(e) => move(e, set)} onpointerup={up} onpointercancel={up} />
      {#each arr as v, i (i)}
        <g class="hand" role="slider" tabindex="0" data-testid={`dp-${which}-${i}`} aria-label={`Probability of face ${i + 1} in the ${name}`}
          aria-orientation="vertical" aria-valuemin="0" aria-valuemax="1" aria-valuenow={v} aria-valuetext={`face ${i + 1}: ${fmtP(v)}`}
          onkeydown={(e) => keys(e, i, arr, set)}>
          <rect class="ring" x={cx(i) - cw / 2 + 1} y={PAD.top - 12} width={cw - 2} height={bottom - PAD.top + 12} rx="3" />
        </g>
      {/each}
    </svg>
  </div>
{/snippet}

<div class="widget dperp" data-panel={panel} data-h={String(H)} data-pp={String(PP)}>
  <p class="widget-title">The perplexity of a die: how many equally likely faces?</p>
  <div class="widget-row" role="group" aria-label="Panel">
    <button type="button" class="btn btn-small" class:active={panel === 'die'} aria-pressed={panel === 'die'} data-testid="dp-panel-die" onclick={() => (panel = 'die')}>The die</button>
    <button type="button" class="btn btn-small" class:active={panel === 'model'} aria-pressed={panel === 'model'} data-testid="dp-panel-model" onclick={() => (panel = 'model')}>A model of the die</button>
  </div>

  {#if panel === 'die'}
    <div class="widget-row chips" role="group" aria-label="Dice">
      {#each DIE_PRESETS as pr (pr.key)}
        <button type="button" class="btn btn-small" class:active={sameDist(p, pr.p)} aria-pressed={sameDist(p, pr.p)} data-testid={`dp-pre-${pr.key}`} onclick={() => (p = [...pr.p])}>{pr.name}</button>
      {/each}
    </div>
    {@render bars(p, null, setP, 'p', 'die')}
    <p class="legend">Horizontal: the six faces. Vertical: probability. Dragging one bar rescales the others so that the total stays 1.</p>
    <div class="rowcap">Perplexity on a scale from 1 to 6 effective faces</div>
    <div class="meter" role="img" aria-label={`Perplexity ${fmtN(PP, 2)} on a scale from 1 to 6`}>
      <div class="track"><span class="mark" style:left={mpos(PP)}></span></div>
      <div class="ticks" aria-hidden="true">{#each [1, 2, 3, 4, 5, 6] as t (t)}<span style:left={mpos(t)}>{t}</span>{/each}</div>
    </div>
    <div class="readouts two" data-testid="dp-readouts">
      <div>entropy H = <b data-testid="dp-bits">{fmtN(H)} {fmtN(H) === '1' ? 'bit' : 'bits'}</b></div>
      <div>in nats: <b data-testid="dp-nats">{fmtN(H * Math.LN2)}</b></div>
      <div class="full">perplexity 2<sup>H</sup> = e<sup>H in nats</sup> = <b data-testid="dp-pp">{fmtN(PP, 2)}</b></div>
    </div>
    <p class="status" data-testid="dp-status" aria-live="polite">{status}</p>
    <p class="widget-hint">Drag on the chart (it snaps to 0.01), or Tab to a bar and use the arrow keys (0.01), Page Up and Page Down (0.1), Home (0) and End (1). Values are rounded for display.</p>
  {:else}
    <p class="widget-hint tight">The true die is the one from the first panel. The short line on each bar marks its true probability. Edit the model's probabilities.</p>
    <div class="widget-row chips" role="group" aria-label="Models">
      {#each MODEL_PRESETS as pr (pr.key)}
        <button type="button" class="btn btn-small" class:active={sameDist(q, pr.make(p))} aria-pressed={sameDist(q, pr.make(p))} data-testid={`dp-mpre-${pr.key}`} onclick={() => (q = pr.make(p))}>{pr.name}</button>
      {/each}
    </div>
    {@render bars(q, p, setQ, 'q', 'model')}
    <p class="legend">Bars: the model's probabilities q. Lines: the true probabilities p.</p>
    <div class="readouts two" data-testid="dp-mreadouts">
      <div>perplexity of the truth 2<sup>H(p)</sup> = <b data-testid="dp-mtruth">{fmtN(PP, 2)}</b></div>
      <div>perplexity of the model 2<sup>H(p, q)</sup> = <b data-testid="dp-mmodel">{fmtN(PPq, 2)}</b></div>
      <div>cross-entropy H(p, q) = <b data-testid="dp-mce">{fmtN(Hpq)} {fmtN(Hpq) === '1' ? 'bit' : 'bits'}</b></div>
      <div>KL(p ‖ q) = <b data-testid="dp-mkl">{qHole ? '∞' : fmtN(Math.max(0, kl))}</b>{qHole || fmtN(Math.max(0, kl)) !== '1' ? ' bits' : ' bit'}</div>
    </div>
    <p class="status" data-testid="dp-mstatus" aria-live="polite">{mstatus}</p>
  {/if}
</div>

<style>
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .chips { margin-top: 0.5rem; }
  .chart { width: 100%; }
  svg { display: block; overflow: visible; touch-action: none; user-select: none; -webkit-user-select: none; font-family: var(--font-sans); }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .yt { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .bar { fill: var(--c-value); }
  .bar.alt { fill: var(--c-second); }
  .bar.zero { fill: var(--c-neutral); }
  .ghost { stroke: var(--text); stroke-width: 2.5; }
  .pl { fill: var(--text); font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .let { fill: var(--text-muted); font-size: 13px; font-weight: 700; }
  .grab { fill: transparent; cursor: ns-resize; }
  .hand { pointer-events: none; outline: none; }
  .hand .ring { fill: none; stroke: transparent; stroke-width: 2.5; }
  .hand:focus-visible .ring { stroke: var(--text); }
  .legend { margin: 0.2rem 0.25rem 0.4rem; font-size: 0.82rem; color: var(--text-muted); }
  .tight { margin-top: 0.5rem; }
  .rowcap { margin: 0.55rem 0.25rem 0.15rem; font-size: 0.82rem; color: var(--text-muted); }
  .meter { margin: 0.2rem 0.9rem 0.2rem; }
  .track { position: relative; height: 14px; background: var(--bg-sunken); border-radius: 4px; }
  .mark { position: absolute; top: -4px; width: 0; height: 22px; border-left: 4px solid var(--c-value); transform: translateX(-2px); border-radius: 2px; }
  .ticks { position: relative; height: 1.2rem; margin-top: 0.3rem; font-size: 0.75rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .ticks span { position: absolute; transform: translateX(-50%); }
  .readouts div { overflow-wrap: anywhere; }
  .readouts b { color: var(--c-value); }
</style>
