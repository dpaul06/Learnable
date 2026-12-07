<script lang="ts">
  // P8.1: the same 120 two-class points seen two ways. Left: a discriminative model (logistic regression) gives p(class 1 | x),
  // shown as shading and a 0.5 line. Right: a generative model (one Gaussian per class, fitted by maximum likelihood) gives
  // p(x | class), shown as 1-sigma and 2-sigma contours; it can also draw new points. A probe point reads off both models.
  // Blue circles: class 1. Pink squares: class 0. Hollow markers are points drawn from the generative model.
  import { onMount } from 'svelte';
  import { clamp, fmt } from '../kit/math';
  import {
    RANGE_X, RANGE_Y, G0, G1, POINTS, LRFIT, lrPost1, genPost1, logMarginal, genLogOdds, accuracy, sampleModel, ellipse, zeroContour, maha2,
  } from './generativeFns';

  type Samp = { x: number; y: number; c: 0 | 1 };
  let probe = $state<{ x: number; y: number }>({ x: 4.7, y: 4.5 });
  let samples = $state<Samp[]>([]);
  let presses = $state(0);
  let themeTick = $state(0);
  let root: HTMLDivElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let W = $state(300);
  const MAX_SAMPLES = 100;

  const side = $derived(Math.min(W > 60 ? W : 300, 440));
  const padL = 28, padR = 8, padT = 8, padB = 24;
  const bw = $derived(side - padL - padR);
  const bh = $derived(bw);
  const H = $derived(bh + padT + padB);
  const kx = $derived(bw / (RANGE_X[1] - RANGE_X[0]));
  const ky = $derived(bh / (RANGE_Y[1] - RANGE_Y[0]));
  const sx = (x: number) => padL + (x - RANGE_X[0]) * kx;
  const sy = (y: number) => padT + bh - (y - RANGE_Y[0]) * ky;

  const accLR = accuracy(lrPost1), accGen = accuracy(genPost1);
  const e1 = [ellipse(G0, 1), ellipse(G1, 1)], e2 = [ellipse(G0, 2), ellipse(G1, 2)];
  const genBoundary = zeroContour(genLogOdds);
  const path = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join(' ');

  // the line w1 x1 + w2 x2 + b = 0 across the plot
  const lrLine = $derived.by(() => {
    const { w1, w2, b } = LRFIT, out: [number, number][] = [];
    for (const x of RANGE_X) { const y = -(w1 * x + b) / w2; if (y >= RANGE_Y[0] && y <= RANGE_Y[1]) out.push([x, y]); }
    for (const y of RANGE_Y) { const x = -(w2 * y + b) / w1; if (x >= RANGE_X[0] && x <= RANGE_X[1]) out.push([x, y]); }
    return out.length >= 2 ? out : null;
  });

  // probe readouts
  const pLR = $derived(lrPost1(probe.x, probe.y));
  const pGen = $derived(genPost1(probe.x, probe.y));
  const logPx = $derived(logMarginal(probe.x, probe.y));
  const farAway = $derived(Math.min(maha2(G0, probe.x, probe.y), maha2(G1, probe.x, probe.y)) > 9);
  const fmtP = (p: number) => (p < 0.0001 ? '< 0.0001' : p > 0.9999 ? '> 0.9999' : p.toFixed(3));
  const nS1 = $derived(samples.filter((s) => s.c === 1).length);

  function colorOf(name: string, fallback: string) {
    const v = root ? getComputedStyle(root).getPropertyValue(name).trim() : '';
    return v || fallback;
  }
  $effect(() => {
    void themeTick; void side;
    if (!canvas) return;
    const cell = 6, nx = Math.ceil(bw / cell), ny = Math.ceil(bh / cell);
    canvas.width = nx; canvas.height = ny;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const c1 = colorOf('--c-value', '#2563eb'), c0 = colorOf('--c-second', '#db2777');
    ctx.clearRect(0, 0, nx, ny);
    for (let j = 0; j < ny; j++) {
      const y = RANGE_Y[1] - ((j + 0.5) / ny) * (RANGE_Y[1] - RANGE_Y[0]);
      for (let i = 0; i < nx; i++) {
        const x = RANGE_X[0] + ((i + 0.5) / nx) * (RANGE_X[1] - RANGE_X[0]);
        const p = lrPost1(x, y);
        ctx.globalAlpha = 0.5 * Math.abs(2 * p - 1);
        ctx.fillStyle = p > 0.5 ? c1 : c0;
        ctx.fillRect(i, j, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  });

  function setProbe(x: number, y: number) {
    probe = { x: clamp(Math.round(x * 100) / 100, RANGE_X[0], RANGE_X[1]), y: clamp(Math.round(y * 100) / 100, RANGE_Y[0], RANGE_Y[1]) };
  }
  function bgClick(e: MouseEvent) {
    const r = (e.currentTarget as SVGElement).ownerSVGElement!.getBoundingClientRect();
    const u = ((e.clientX - r.left) / r.width) * side, v = ((e.clientY - r.top) / r.height) * H;
    setProbe(RANGE_X[0] + (u - padL) / kx, RANGE_Y[1] - (v - padT) / ky);
  }
  function probeKey(e: KeyboardEvent) {
    const s = e.shiftKey ? 1 : 0.25;
    if (e.key === 'ArrowLeft') setProbe(probe.x - s, probe.y);
    else if (e.key === 'ArrowRight') setProbe(probe.x + s, probe.y);
    else if (e.key === 'ArrowUp') setProbe(probe.x, probe.y + s);
    else if (e.key === 'ArrowDown') setProbe(probe.x, probe.y - s);
    else return;
    e.preventDefault();
  }
  function drawSamples() {
    if (samples.length >= MAX_SAMPLES) return;
    presses += 1;
    samples = [...samples, ...sampleModel(20, 1000 + presses)];
  }
  function clearSamples() { samples = []; presses = 0; }

  onMount(() => {
    const mo = new MutationObserver(() => { themeTick++; });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
    const onMq = () => { themeTick++; };
    mq?.addEventListener('change', onMq);
    return () => { mo.disconnect(); mq?.removeEventListener('change', onMq); };
  });

  const xt = [0, 2, 4, 6, 8, 10, 12], yt = [0, 2, 4, 6, 8, 10];
</script>

{#snippet marks(kind: 'disc' | 'gen')}
  {#each POINTS.c0 as p, i (i)}<rect x={sx(p[0]) - 3.5} y={sy(p[1]) - 3.5} width="7" height="7" class="p0" />{/each}
  {#each POINTS.c1 as p, i (i)}<circle cx={sx(p[0])} cy={sy(p[1])} r="4" class="p1" />{/each}
  {#if kind === 'gen'}
    {#each samples as s, i (i)}
      {#if s.c === 1}<circle cx={sx(s.x)} cy={sy(s.y)} r="5.5" class="s1" data-testid="gv-sample" />{:else}<rect x={sx(s.x) - 5} y={sy(s.y) - 5} width="10" height="10" class="s0" data-testid="gv-sample" />{/if}
    {/each}
  {/if}
  <g class="probe" tabindex="0" role="button" data-testid={`gv-probe-${kind}`} onkeydown={probeKey}
    aria-label={`Probe point at x1 = ${fmt(probe.x, 2)}, x2 = ${fmt(probe.y, 2)}. Arrow keys move it; Shift moves it further.`}>
    <circle cx={sx(probe.x)} cy={sy(probe.y)} r="16" fill="transparent" />
    <path d={`M${sx(probe.x) - 8} ${sy(probe.y)}H${sx(probe.x) + 8}M${sx(probe.x)} ${sy(probe.y) - 8}V${sy(probe.y) + 8}`} class="cross" />
  </g>
{/snippet}

{#snippet axes()}
  <g class="axes" aria-hidden="true">
    {#each xt as t (t)}<text x={sx(t)} y={padT + bh + 15} text-anchor="middle">{t}</text>{/each}
    {#each yt as t (t)}<text x={padL - 5} y={sy(t) + 4} text-anchor="end">{t}</text>{/each}
    <text class="axis-label" x={padL + bw} y={padT + bh + 22} text-anchor="end">x₁</text>
    <text class="axis-label" x={3} y={padT + 10}>x₂</text>
  </g>
{/snippet}

<div class="widget gv" bind:this={root} data-testid="gv-widget">
  <p class="widget-title">The same data, two kinds of model</p>
  <div class="panels">
    <div class="panel" bind:clientWidth={W}>
      <p class="ptitle"><b>Discriminative</b>: p(class 1 | <b>x</b>)</p>
      <div class="stack" style={`width:${side}px;height:${H}px`}>
        <canvas bind:this={canvas} class="shade" style={`left:${padL}px;top:${padT}px;width:${bw}px;height:${bh}px`} aria-hidden="true"></canvas>
        <svg viewBox={`0 0 ${side} ${H}`} width={side} height={H} role="group" aria-label={`Logistic regression on 60 class 0 points (pink squares) and 60 class 1 points (blue circles). The shading shows p of class 1 given x, and the line is where it equals 0.5. Accuracy on these points: ${Math.round(accLR * 1000) / 10} percent.`} data-testid="gv-svg-disc">
          <rect class="frame" x={padL} y={padT} width={bw} height={bh} onclick={bgClick} role="presentation" />
          {@render axes()}
          {#if lrLine}<line class="boundary" x1={sx(lrLine[0][0])} y1={sy(lrLine[0][1])} x2={sx(lrLine[1][0])} y2={sy(lrLine[1][1])} />{/if}
          {@render marks('disc')}
        </svg>
      </div>
    </div>
    <div class="panel">
      <p class="ptitle"><b>Generative</b>: p(<b>x</b> | class)</p>
      <div class="stack" style={`width:${side}px;height:${H}px`}>
        <svg viewBox={`0 0 ${side} ${H}`} width={side} height={H} role="group" aria-label={`Two fitted Gaussians, one per class, drawn as contours at 1 and 2 standard deviations. ${samples.length} new points drawn from the model are shown as hollow markers. Accuracy of the classifier built from them with Bayes' rule on the 120 data points: ${Math.round(accGen * 1000) / 10} percent.`} data-testid="gv-svg-gen">
          <rect class="frame" x={padL} y={padT} width={bw} height={bh} onclick={bgClick} role="presentation" />
          {@render axes()}
          {#each [0, 1] as k (k)}
            <path d={path(e2[k])} class={`ell e2 k${k}`} />
            <path d={path(e1[k])} class={`ell e1 k${k}`} />
          {/each}
          {#if lrLine}<line class="lrline" x1={sx(lrLine[0][0])} y1={sy(lrLine[0][1])} x2={sx(lrLine[1][0])} y2={sy(lrLine[1][1])} />{/if}
          {#each genBoundary as s, i (i)}<line class="gboundary" x1={sx(s[0])} y1={sy(s[1])} x2={sx(s[2])} y2={sy(s[3])} />{/each}
          {@render marks('gen')}
        </svg>
      </div>
    </div>
  </div>

  <p class="pnote">Blue circles: class 1. Pink squares: class 0. Hollow markers: drawn from the generative model. Black lines: where each model gives 0.5. Dashed grey: the logistic line.</p>
  <div class="widget-row" role="group" aria-label="Draw new points from the generative model">
    <button type="button" class="btn btn-primary btn-small" data-testid="gv-sample-btn" disabled={samples.length >= MAX_SAMPLES} onclick={drawSamples}>Sample 20 points</button>
    <button type="button" class="btn btn-small" data-testid="gv-clear" disabled={samples.length === 0} onclick={clearSamples}>Clear samples</button>
    <span class="count" aria-live="polite" data-testid="gv-count">{samples.length} drawn ({nS1} class 1, {samples.length - nS1} class 0){#if samples.length >= MAX_SAMPLES}; limit reached{/if}</span>
  </div>

  <div class="widget-row" role="group" aria-label="Move the probe">
    <button type="button" class="btn btn-small" data-testid="gv-p-between" onclick={() => setProbe(4.7, 4.5)}>Probe between the clouds</button>
    <button type="button" class="btn btn-small" data-testid="gv-p-inside" onclick={() => setProbe(5.5, 5)}>Probe inside class 1</button>
    <button type="button" class="btn btn-small" data-testid="gv-p-far" onclick={() => setProbe(10, 0)}>Probe far away</button>
  </div>

  <div class="readouts two" data-testid="gv-readouts">
    <div class="full">Probe (tap a plot, or Tab to the cross and use the arrow keys): x₁ = <b data-testid="gv-x1">{fmt(probe.x, 2)}</b>, x₂ = <b data-testid="gv-x2">{fmt(probe.y, 2)}</b></div>
    <div>Discriminative p(class 1 | x) = <b data-testid="gv-plr">{fmtP(pLR)}</b></div>
    <div>Generative, by Bayes' rule: <b data-testid="gv-pgen">{fmtP(pGen)}</b></div>
    <div class="full">Generative log p(x) = <b data-testid="gv-logpx">{fmt(logPx, 1)}</b>{#if farAway}. <span class="warn" data-testid="gv-far">Far from both clouds: p(x) is tiny here, yet a classifier still has to answer.</span>{/if}</div>
    <div class="full">Accuracy on the 120 points: discriminative <b data-testid="gv-acc-lr">{(accLR * 100).toFixed(1)}%</b>, generative <b data-testid="gv-acc-gen">{(accGen * 100).toFixed(1)}%</b></div>
  </div>
  <p class="widget-hint">Both models are fitted to the same 120 invented points (60 per class). The generative model estimates two means, two covariance matrices and the class shares; logistic regression estimates two weights and a bias. Samples are drawn with a fixed seed per press, so the same presses give the same points.</p>
</div>

<style>
  .panels { display: grid; grid-template-columns: 1fr; gap: 0.75rem; margin-top: 0.4rem; }
  @media (min-width: 760px) { .panels { grid-template-columns: 1fr 1fr; } }
  .panel { min-width: 0; }
  .ptitle { margin: 0 0 0.2rem; font-size: 0.92rem; }
  .pnote { margin: 0.3rem 0.1rem; font-size: 0.82rem; color: var(--text-muted); }
  .stack { position: relative; margin: 0 auto; max-width: 100%; }
  .shade { position: absolute; pointer-events: none; }
  .stack > svg { position: absolute; left: 0; top: 0; display: block; }
  .frame { fill: transparent; stroke: var(--border); cursor: crosshair; }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 12px; }
  .boundary { stroke: var(--text); stroke-width: 2.6; stroke-linecap: round; pointer-events: none; }
  .gboundary { stroke: var(--text); stroke-width: 2.6; stroke-linecap: round; pointer-events: none; }
  .lrline { stroke: var(--text-muted); stroke-width: 1.6; stroke-dasharray: 5 4; pointer-events: none; }
  .ell { fill: none; pointer-events: none; }
  .ell.k1 { stroke: var(--c-value); } .ell.k0 { stroke: var(--c-second); }
  .ell.e1 { stroke-width: 2; } .ell.e2 { stroke-width: 1.2; stroke-dasharray: 2 3; }
  .p1 { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1; pointer-events: none; }
  .p0 { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1; pointer-events: none; }
  .s1 { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 2.2; pointer-events: none; }
  .s0 { fill: var(--bg-elev); stroke: var(--c-second); stroke-width: 2.2; pointer-events: none; }
  .probe { outline: none; cursor: pointer; }
  .cross { stroke: var(--text); stroke-width: 3; stroke-linecap: round; }
  .probe:focus-visible .cross { stroke: var(--accent); stroke-width: 4; }
  .count { font-size: 0.85rem; color: var(--text-muted); align-self: center; }
  .warn { color: var(--c-bad); }
  .readouts div { overflow-wrap: anywhere; }
</style>
