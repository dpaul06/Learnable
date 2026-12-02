<script lang="ts">
  // P4.6: loss against prediction. Panel 1 (regression): MSE, MAE and Huber against the error, with the gradient,
  // and an outlier fit. Panel 2 (classification): binary cross-entropy against squared error on a sigmoid output.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt } from '../kit/math';
  import {
    regLoss, regGrad, fitLine, CLEAN_POINTS, OUTLIER_Y, sigmoid, logit, bceLoss, bceGradZ, sqLoss, sqGradZ,
    type RegKind, type Pt,
  } from './lossFunctionMath';

  let tab = $state<'reg' | 'cls'>('reg');

  // ---- regression
  const KINDS: { key: RegKind; name: string }[] = [
    { key: 'mse', name: 'MSE' },
    { key: 'mae', name: 'MAE' },
    { key: 'huber', name: 'Huber' },
  ];
  let kind = $state<RegKind>('mse');
  let delta = $state(1);
  let err = $state(-1); // ŷ − y; the P4.8 example has ŷ = 2 and y = 3
  let lastY = $state(OUTLIER_Y);

  const E_MAX = 5;
  const lossNow = $derived(regLoss(kind, err, delta));
  const gradNow = $derived(regGrad(kind, err, delta));
  const yMax = $derived(kind === 'mse' ? 25 : kind === 'mae' ? 5 : Math.max(1, regLoss('huber', E_MAX, delta) * 1.05));
  const gMax = $derived(kind === 'mse' ? 10 : kind === 'mae' ? 1.2 : delta * 1.2);

  function curve(f: (e: number) => number, from = -E_MAX, to = E_MAX, n = 200): string[][] {
    const out: string[][] = [];
    for (let i = 0; i <= n; i++) {
      const e = from + ((to - from) * i) / n;
      out.push([String(e), String(f(e))]);
    }
    return out;
  }
  const lossCurve = $derived(curve((e) => regLoss(kind, e, delta)));
  const gradCurves = $derived(
    kind === 'mae' ? [curve((e) => regGrad(kind, e), -E_MAX, -1e-9, 1), curve((e) => regGrad(kind, e), 1e-9, E_MAX, 1)] : [curve((e) => regGrad(kind, e, delta))],
  );

  function setErr(v: number) { err = +clamp(Math.round(v * 10) / 10, -E_MAX, E_MAX).toFixed(1); }
  function errKeys(ev: KeyboardEvent) {
    const step = ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' ? -0.1 : ev.key === 'ArrowRight' || ev.key === 'ArrowUp' ? 0.1 : ev.key === 'PageDown' ? -1 : ev.key === 'PageUp' ? 1 : 0;
    if (step) { ev.preventDefault(); setErr(err + step); }
  }

  const pts = $derived<Pt[]>([...CLEAN_POINTS.slice(0, 5), { x: CLEAN_POINTS[5].x, y: lastY }]);
  const fitMse = $derived(fitLine(pts, 'mse'));
  const fitMae = $derived(fitLine(pts, 'mae'));
  const fitHub = $derived(fitLine(pts, 'huber', delta));
  const FITS = $derived([
    { key: 'mse', name: 'MSE', line: fitMse, cls: 'f-mse' },
    { key: 'mae', name: 'MAE', line: fitMae, cls: 'f-mae' },
    { key: 'huber', name: `Huber (δ = ${fmt(delta)})`, line: fitHub, cls: 'f-hub' },
  ]);
  function setLastY(v: number) { lastY = +clamp(Math.round(v * 10) / 10, -1, 8).toFixed(1); }
  function lastKeys(ev: KeyboardEvent) {
    const step = ev.key === 'ArrowDown' || ev.key === 'ArrowLeft' ? -0.1 : ev.key === 'ArrowUp' || ev.key === 'ArrowRight' ? 0.1 : ev.key === 'PageDown' ? -1 : ev.key === 'PageUp' ? 1 : 0;
    if (step) { ev.preventDefault(); setLastY(lastY + step); }
  }

  // ---- classification
  let yl = $state<0 | 1>(1);
  let xmode = $state<'p' | 'z'>('p');
  let z = $state(-5);
  const Z_MAX = 6;
  const p = $derived(sigmoid(z));
  const bce = $derived(bceLoss(z, yl));
  const bceG = $derived(bceGradZ(z, yl));
  const sq = $derived(sqLoss(z, yl));
  const sqG = $derived(sqGradZ(z, yl));
  const wrongSide = $derived(yl === 1 ? p < 0.5 : p > 0.5);
  const xDomain = $derived<[number, number]>(xmode === 'p' ? [0, 1] : [-Z_MAX, Z_MAX]);
  // a little room on each side keeps the first tick label clear of the y-axis labels
  const xPlot = $derived<[number, number]>(xmode === 'p' ? [-0.03, 1.03] : [-Z_MAX - 0.3, Z_MAX + 0.3]);
  const toX = (zz: number) => (xmode === 'p' ? sigmoid(zz) : zz);

  function clsCurve(f: (zz: number) => number): string[][] {
    const out: string[][] = [];
    const n = 240;
    for (let i = 0; i <= n; i++) {
      const zz = -Z_MAX + ((2 * Z_MAX) * i) / n;
      out.push([String(toX(zz)), String(f(zz))]);
    }
    return out;
  }
  const bceCurve = $derived(clsCurve((zz) => bceLoss(zz, yl)));
  const sqCurve = $derived(clsCurve((zz) => sqLoss(zz, yl)));
  const bceGCurve = $derived(clsCurve((zz) => bceGradZ(zz, yl)));
  const sqGCurve = $derived(clsCurve((zz) => sqGradZ(zz, yl)));

  function setZ(v: number) { z = clamp(v, -Z_MAX, Z_MAX); }
  function setFromX(x: number) {
    if (xmode === 'p') setZ(logit(clamp(x, 0.0025, 0.9975)));
    else setZ(Math.round(x * 10) / 10);
  }
  function zKeys(ev: KeyboardEvent) {
    const base = xmode === 'z' ? 0.1 : 0;
    let step = 0;
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') step = -1;
    else if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') step = 1;
    else if (ev.key === 'PageDown') step = -10;
    else if (ev.key === 'PageUp') step = 10;
    if (!step) return;
    ev.preventDefault();
    if (xmode === 'z') setZ(Math.round((z + step * base) * 10) / 10);
    else setZ(logit(clamp(Math.round((p + step * 0.01) * 100) / 100, 0.01, 0.99)));
  }
  const fmtP = (v: number) => fmt(v, v < 0.01 || v > 0.99 ? 4 : 3);
  const pts2s = (c: string[][], s: { sx: (x: number) => number; sy: (y: number) => number }) =>
    c.map(([a, b]) => `${s.sx(+a)},${s.sy(+b)}`).join(' ');
  const line = (l: { w: number; b: number }, x: number) => l.w * x + l.b;
</script>

<div class="widget lp" data-tab={tab}>
  <div class="widget-row tabs" role="group" aria-label="Which panel">
    <button type="button" class="btn btn-small" class:active={tab === 'reg'} aria-pressed={tab === 'reg'} data-testid="lp-tab-reg" onclick={() => (tab = 'reg')}>Regression losses</button>
    <button type="button" class="btn btn-small" class:active={tab === 'cls'} aria-pressed={tab === 'cls'} data-testid="lp-tab-cls" onclick={() => (tab = 'cls')}>Classification losses</button>
  </div>

  {#if tab === 'reg'}
    <div class="widget-row" role="group" aria-label="Regression loss">
      {#each KINDS as k (k.key)}
        <button type="button" class="btn btn-small" class:active={kind === k.key} aria-pressed={kind === k.key} data-testid={`lp-kind-${k.key}`} onclick={() => (kind = k.key)}>{k.name}</button>
      {/each}
    </div>
    <div class="widget-controls two">
      <Slider label="Error ŷ − y" value={err} min={-E_MAX} max={E_MAX} step={0.1} oninput={setErr} digits={1} />
      <Slider label="Huber δ (used by Huber)" value={delta} min={0.25} max={3} step={0.25} oninput={(v) => (delta = v)} />
    </div>

    <p class="widget-title cap">Loss against the error</p>
    <Plot x={[-E_MAX - 0.3, E_MAX + 0.3]} y={[0, yMax]} aspect={0.5} minHeight={170} maxHeight={260} xLabel="error ŷ − y"
      label={`${KINDS.find((k) => k.key === kind)!.name} loss against the error. At an error of ${fmt(err, 1)} the loss is ${fmt(lossNow, 3)}.`}>
      {#snippet children(s)}
        <polyline class="l-loss" points={pts2s(lossCurve, s)} />
        <line class="guide" x1={s.sx(err)} x2={s.sx(err)} y1={s.sy(0)} y2={s.sy(Math.min(lossNow, yMax))} />
        <g class="handle" tabindex="0" role="slider" aria-label="Error ŷ minus y. Drag, or use the arrow keys."
          aria-valuemin={-E_MAX} aria-valuemax={E_MAX} aria-valuenow={err} aria-valuetext={`error ${fmt(err, 1)}`}
          onkeydown={errKeys} {@attach draggable(() => s, (x) => setErr(x))}>
          <circle cx={s.sx(err)} cy={s.sy(Math.min(lossNow, yMax))} r="22" fill="transparent" />
          <circle class="handle-ring pt-loss" cx={s.sx(err)} cy={s.sy(Math.min(lossNow, yMax))} r="8" />
        </g>
      {/snippet}
    </Plot>

    <p class="widget-title cap">Gradient: the slope of the loss, the push on ŷ</p>
    <Plot x={[-E_MAX - 0.3, E_MAX + 0.3]} y={[-gMax, gMax]} aspect={0.4} minHeight={140} maxHeight={220} axesAtZero xLabel="error ŷ − y"
      label={`Gradient of the ${KINDS.find((k) => k.key === kind)!.name} loss. At an error of ${fmt(err, 1)} it is ${fmt(gradNow, 3)}.`}>
      {#snippet children(s)}
        {#each gradCurves as c, i (i)}<polyline class="l-grad" points={pts2s(c, s)} />{/each}
        <rect class="pt-grad" x={s.sx(err) - 6} y={s.sy(gradNow) - 6} width="12" height="12" />
      {/snippet}
    </Plot>

    <div class="readouts two" data-testid="lp-reg-readouts" data-kind={kind} data-delta={delta} data-err={err}>
      <div>error ŷ − y = <b data-testid="lp-err">{fmt(err, 1)}</b></div>
      <div>loss = <b class="val" data-testid="lp-loss">{fmt(lossNow, 4)}</b></div>
      <div class="full">gradient with respect to ŷ = <b class="grad" data-testid="lp-grad">{fmt(gradNow, 4)}</b>{#if kind === 'mae' && err === 0} (not defined at 0; PyTorch uses 0){/if}</div>
    </div>

    <p class="widget-title cap">Outlier fit: one line, three losses</p>
    <p class="widget-hint tight">Six points; the last one (square) starts as an outlier. Drag it, use the slider, or use its arrow keys.</p>
    <div class="widget-controls">
      <Slider label="Height of the last point" value={lastY} min={-1} max={8} step={0.1} oninput={setLastY} digits={1} />
    </div>
    <Plot x={[0, 6.5]} y={[-1.5, 8.5]} aspect={0.75} minHeight={200} maxHeight={320} xLabel="x" yLabel="y"
      label={`Six points and three fitted lines. The MSE line has slope ${fmt(fitMse.w, 3)}, the MAE line ${fmt(fitMae.w, 3)} and the Huber line ${fmt(fitHub.w, 3)}.`}>
      {#snippet children(s)}
        {#each FITS as f (f.key)}
          <line class={`fit ${f.cls}`} x1={s.sx(0)} y1={s.sy(line(f.line, 0))} x2={s.sx(6.5)} y2={s.sy(line(f.line, 6.5))} />
        {/each}
        {#each pts.slice(0, 5) as q, i (i)}<circle class="dot" cx={s.sx(q.x)} cy={s.sy(q.y)} r="5" />{/each}
        <g class="handle" tabindex="0" role="slider" aria-label="Height of the last point. Drag, or use the arrow keys."
          aria-valuemin={-1} aria-valuemax={8} aria-valuenow={lastY} aria-valuetext={`y = ${fmt(lastY, 1)}`}
          onkeydown={lastKeys} {@attach draggable(() => s, (_x, y) => setLastY(y))}>
          <circle cx={s.sx(pts[5].x)} cy={s.sy(pts[5].y)} r="22" fill="transparent" />
          <rect class="handle-ring dot-last" x={s.sx(pts[5].x) - 7} y={s.sy(pts[5].y) - 7} width="14" height="14" />
        </g>
      {/snippet}
    </Plot>
    <ul class="legend" data-testid="lp-fits">
      {#each FITS as f (f.key)}
        <li data-fit={f.key} data-w={f.line.w} data-b={f.line.b}>
          <svg width="34" height="10" aria-hidden="true"><line class={`fit ${f.cls}`} x1="1" y1="5" x2="33" y2="5" /></svg>
          <span>{f.name}: w = <b data-testid={`lp-fit-${f.key}-w`}>{fmt(f.line.w, 3)}</b>, b = <b data-testid={`lp-fit-${f.key}-b`}>{fmt(f.line.b, 3)}</b></span>
        </li>
      {/each}
    </ul>
  {:else}
    <div class="widget-row" role="group" aria-label="True label">
      <button type="button" class="btn btn-small" class:active={yl === 1} aria-pressed={yl === 1} data-testid="lp-y1" onclick={() => (yl = 1)}>True label y = 1</button>
      <button type="button" class="btn btn-small" class:active={yl === 0} aria-pressed={yl === 0} data-testid="lp-y0" onclick={() => (yl = 0)}>True label y = 0</button>
    </div>
    <div class="widget-row" role="group" aria-label="Horizontal axis">
      <button type="button" class="btn btn-small" class:active={xmode === 'p'} aria-pressed={xmode === 'p'} data-testid="lp-x-p" onclick={() => (xmode = 'p')}>Axis: probability p</button>
      <button type="button" class="btn btn-small" class:active={xmode === 'z'} aria-pressed={xmode === 'z'} data-testid="lp-x-z" onclick={() => (xmode = 'z')}>Axis: logit z</button>
    </div>
    <div class="widget-controls">
      {#if xmode === 'p'}
        <Slider label="Predicted probability p" value={+p.toFixed(2)} min={0.01} max={0.99} step={0.01} oninput={(v) => setZ(logit(v))} digits={2} />
      {:else}
        <Slider label="Logit z (the score)" value={+z.toFixed(1)} min={-Z_MAX} max={Z_MAX} step={0.1} oninput={setZ} digits={1} />
      {/if}
    </div>

    <p class="widget-title cap">Loss</p>
    <ul class="legend inline">
      <li><svg width="34" height="10" aria-hidden="true"><line class="l-bce" x1="1" y1="5" x2="33" y2="5" /></svg><span>cross-entropy (circle)</span></li>
      <li><svg width="34" height="10" aria-hidden="true"><line class="l-sq" x1="1" y1="5" x2="33" y2="5" /></svg><span>squared error (square)</span></li>
    </ul>
    <Plot x={xPlot} y={[0, 6]} aspect={0.5} minHeight={170} maxHeight={260} xLabel={xmode === 'p' ? 'p' : 'z'}
      label={`Loss against the ${xmode === 'p' ? 'probability' : 'logit'} for true label ${yl}. At p = ${fmtP(p)} the cross-entropy is ${fmt(bce, 3)} and the squared error is ${fmt(sq, 3)}.`}>
      {#snippet children(s)}
        <polyline class="l-bce" points={pts2s(bceCurve, s)} />
        <polyline class="l-sq" points={pts2s(sqCurve, s)} />
        <g class="handle" tabindex="0" role="slider" aria-label={xmode === 'p' ? 'Predicted probability. Drag, or use the arrow keys.' : 'Logit. Drag, or use the arrow keys.'}
          aria-valuemin={xmode === 'p' ? 0 : -Z_MAX} aria-valuemax={xmode === 'p' ? 1 : Z_MAX} aria-valuenow={toX(z)} aria-valuetext={`p = ${fmtP(p)}, z = ${fmt(z, 2)}`}
          onkeydown={zKeys} {@attach draggable(() => s, (x) => setFromX(x))}>
          <circle cx={s.sx(toX(z))} cy={s.sy(Math.min(bce, 6))} r="22" fill="transparent" />
          <circle class="handle-ring pt-loss" cx={s.sx(toX(z))} cy={s.sy(Math.min(bce, 6))} r="8" />
        </g>
        <rect class="pt-sq" x={s.sx(toX(z)) - 6} y={s.sy(sq) - 6} width="12" height="12" />
      {/snippet}
    </Plot>

    <p class="widget-title cap">Gradient with respect to the logit z</p>
    <ul class="legend inline">
      <li><svg width="34" height="10" aria-hidden="true"><line class="g-bce" x1="1" y1="5" x2="33" y2="5" /></svg><span>cross-entropy: p − y</span></li>
      <li><svg width="34" height="10" aria-hidden="true"><line class="g-sq" x1="1" y1="5" x2="33" y2="5" /></svg><span>squared error</span></li>
    </ul>
    <Plot x={xPlot} y={[-1.1, 1.1]} aspect={0.4} minHeight={140} maxHeight={220} axesAtZero={xmode === 'z'} xLabel={xmode === 'p' ? 'p' : 'z'}
      label={`Gradient with respect to the logit. At p = ${fmtP(p)} the cross-entropy gradient is ${fmt(bceG, 3)} and the squared-error gradient is ${fmt(sqG, 3)}.`}>
      {#snippet children(s)}
        <polyline class="g-bce" points={pts2s(bceGCurve, s)} />
        <polyline class="g-sq" points={pts2s(sqGCurve, s)} />
        <circle class="pt-gbce" cx={s.sx(toX(z))} cy={s.sy(bceG)} r="6" />
        <rect class="pt-gsq" x={s.sx(toX(z)) - 6} y={s.sy(sqG) - 6} width="12" height="12" />
      {/snippet}
    </Plot>

    <div class="readouts two" data-testid="lp-cls-readouts" data-y={yl} data-z={z}>
      <div>logit z = <b data-testid="lp-z">{fmt(z, 2)}</b></div>
      <div>probability p = <b data-testid="lp-p">{fmtP(p)}</b></div>
      <div>cross-entropy = <b class="val" data-testid="lp-bce">{fmt(bce, 4)}</b></div>
      <div>its gradient p − y = <b class="grad" data-testid="lp-bceg">{fmt(bceG, 4)}</b></div>
      <div>squared error = <b class="val" data-testid="lp-sq">{fmt(sq, 4)}</b></div>
      <div>its gradient = <b class="grad" data-testid="lp-sqg">{fmt(sqG, 4)}</b></div>
    </div>
    <p class="status" class:warn={wrongSide} aria-live="polite" data-testid="lp-status">
      {#if wrongSide}
        The model is on the wrong side. Cross-entropy pushes the logit with {fmt(Math.abs(bceG), 3)}; squared error pushes with only {fmt(Math.abs(sqG), 3)}.
      {:else}
        The model is on the right side (p {yl === 1 ? 'above' : 'below'} 0.5), so both losses are small. Drag toward the wrong side to compare.
      {/if}
    </p>
  {/if}
  <p class="widget-hint">Blue and pink are losses; orange is always a gradient. Line style also tells them apart: solid, dashed or dotted.</p>
</div>

<style>
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .tabs { margin-top: 0; }
  .cap { margin: 0.9rem 0.25rem 0.3rem; }
  .tight { margin: 0 0.25rem 0.3rem; }
  .l-loss, .l-bce { fill: none; stroke: var(--c-value); stroke-width: 2.75; }
  .l-sq { fill: none; stroke: var(--c-second); stroke-width: 2.75; stroke-dasharray: 8 5; }
  .l-grad, .g-bce { fill: none; stroke: var(--c-grad); stroke-width: 2.75; }
  .g-sq { fill: none; stroke: var(--c-grad); stroke-width: 2.75; stroke-dasharray: 8 5; }
  .guide { stroke: var(--c-neutral); stroke-width: 1.25; stroke-dasharray: 3 4; }
  .pt-loss { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 3; }
  .pt-grad, .pt-gsq { fill: var(--c-grad); stroke: var(--bg-elev); stroke-width: 2; }
  .pt-gbce { fill: var(--c-grad); stroke: var(--bg-elev); stroke-width: 2; }
  .pt-sq { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  .fit { fill: none; stroke-width: 3; stroke-linecap: round; }
  .f-mse { stroke: var(--c-value); }
  .f-mae { stroke: var(--c-second); stroke-dasharray: 9 5; }
  .f-hub { stroke: var(--text); stroke-dasharray: 2 6; stroke-width: 3.5; }
  .dot { fill: var(--c-neutral); stroke: var(--bg-elev); stroke-width: 1.5; }
  .dot-last { fill: var(--c-bad); stroke: var(--bg-elev); stroke-width: 3; }
  .legend { list-style: none; margin: 0.4rem 0.25rem 0; padding: 0; display: grid; gap: 0.3rem; font-size: 0.88rem; }
  .legend li { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
  .legend.inline { display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; margin: 0 0.25rem 0.2rem; }
  .legend svg { flex: none; overflow: visible; }
  .legend span { overflow-wrap: anywhere; }
  .readouts div { overflow-wrap: anywhere; }
  .readouts b.val { color: var(--c-value); }
  .readouts b.grad { color: var(--c-grad); }
</style>
