<script lang="ts">
  // P10.B8 signature widget: a log-log roofline for a chosen device and precision. Seven operations are placed from their
  // shapes (RooflineMath.ops). On the RTX 3050 Ti Laptop the measured points (rooflineMeasured.json) can be overlaid.
  import Slider from '../kit/Slider.svelte';
  import {
    DEVICES, PRECS, ops, ridge, attainable, peakOf, bwOf, bytesOf, fmtRate, fmtI, type Prec,
  } from './RooflineMath';
  import measured from './rooflineMeasured.json';

  let devId = $state('a100');
  let prec = $state<Prec>('bf16');
  let logN = $state(10); // matrix size n = 2^logN
  let logB = $state(0); // decode batch = 2^logB
  let logT = $state(11); // attention tokens = 2^logT
  let showMeas = $state(true);

  const dev = $derived(DEVICES.find((d) => d.id === devId)!);
  const precs = $derived(PRECS.filter((p) => dev.peaks[p.id] !== undefined));
  const n = $derived(2 ** logN);
  const B = $derived(2 ** logB);
  const T = $derived(2 ** logT);
  const b = $derived(bytesOf(prec));
  const peak = $derived(peakOf(dev, prec));
  const rg = $derived(ridge(dev, prec));
  const points = $derived(ops(n, B, T, b));
  const isMeasuredDev = $derived(dev.id === 'rtx3050ti');

  function pickDev(id: string) {
    devId = id;
    const d = DEVICES.find((q) => q.id === id)!;
    if (d.peaks[prec] === undefined) prec = (d.peaks.bf16 !== undefined ? 'bf16' : 'fp32') as Prec;
  }

  // ---- plot geometry: both axes log10 ----
  let cw = $state(320);
  const H = 300;
  const P = { l: 44, r: 12, t: 14, b: 40 };
  const XR: [number, number] = [-1.5, 5];
  const YR: [number, number] = [9, 15.7];
  const px = (le: number) => P.l + ((le - XR[0]) / (XR[1] - XR[0])) * (cw - P.l - P.r);
  const py = (le: number) => P.t + ((YR[1] - le) / (YR[1] - YR[0])) * (H - P.t - P.b);
  const lg = Math.log10;
  const xTicks = [-1, 0, 1, 2, 3, 4, 5];
  const yTicks = [9, 10, 11, 12, 13, 14, 15];
  const xl = (e: number) => (e >= 3 ? `${10 ** (e - 3)}k` : `${10 ** e}`);
  const yl = (e: number) => (e >= 12 ? `${10 ** (e - 12)}T` : `${10 ** (e - 9)}G`);

  const roof = $derived.by(() => {
    const x0 = 10 ** XR[0];
    const x1 = 10 ** XR[1];
    const pts = [
      [x0, attainable(dev, prec, x0)],
      [rg, peak],
      [x1, peak],
    ];
    return pts.map(([i, f]) => `${px(lg(i)).toFixed(1)},${py(lg(f)).toFixed(1)}`).join(' ');
  });

  type Dot = { key: string; num: number; x: number; y: number; mem: boolean; I: number; att: number };
  const dots = $derived.by<Dot[]>(() => {
    const placed: Dot[] = [];
    points.forEach((p, i) => {
      const att = attainable(dev, prec, p.I);
      let x = px(lg(p.I));
      let y = py(lg(att));
      for (let tries = 0; tries < 8; tries++) {
        if (placed.some((q) => Math.hypot(q.x - x, q.y - y) < 15)) y += 15;
        else break;
      }
      placed.push({ key: p.key, num: i + 1, x, y, mem: p.I < rg, I: p.I, att });
    });
    return placed;
  });

  // measured points (RTX 3050 Ti Laptop), x = ideal-traffic intensity, y = achieved FLOP/s
  type M = { shape: 'diamond' | 'tri' | 'sq' | 'circ'; x: number; y: number; label: string };
  const meas = $derived.by<M[]>(() => {
    const out: M[] = [];
    for (const r of measured.matmul) {
      if (r.n < 128) continue;
      out.push({ shape: r.dtype === 'fp32' ? 'diamond' : 'tri', x: px(lg(r.ai)), y: py(lg(r.gflops * 1e9)), label: `${r.dtype} ${r.n}` });
    }
    for (const r of measured.ops) out.push({ shape: 'sq', x: px(lg(r.ai)), y: py(lg(r.gflops * 1e9)), label: r.op });
    const add = measured.elementwise[measured.elementwise.length - 2];
    out.push({ shape: 'sq', x: px(lg(add.ai)), y: py(lg(add.ai * add.gbs * 1e9)), label: 'add' });
    for (const r of measured.decode) out.push({ shape: 'circ', x: px(lg(r.ai)), y: py(lg(r.gflops * 1e9)), label: `decode ${r.B}` });
    return out;
  });
  const MBW = 19.5; // measured GB/s (large elementwise add)
  const MPEAK = 8.51e12; // best measured rate, FP16 product n = 512
  const mroof = $derived.by(() => {
    const ridgeI = MPEAK / (MBW * 1e9);
    const x0 = 10 ** XR[0];
    const x1 = 10 ** XR[1];
    return [[x0, MBW * 1e9 * x0], [ridgeI, MPEAK], [x1, MPEAK]].map(([i, f]) => `${px(lg(i)).toFixed(1)},${py(lg(f)).toFixed(1)}`).join(' ');
  });
  const measOnPlot = $derived(isMeasuredDev && showMeas);

  const nLabel = $derived(n >= 1024 ? `${n / 1024}k (${n})` : `${n}`);
  const statusText = (mem: boolean) => (mem ? 'memory-bound' : 'compute-bound');
  const memCount = $derived(dots.filter((d) => d.mem).length);
</script>

<div class="widget rfl" data-testid="rfl-root" data-ridge={rg.toFixed(3)} data-dev={devId} data-prec={prec}>
  <p class="widget-title">Roofline: which operations wait for memory?</p>
  <div class="widget-row" role="group" aria-label="Device">
    {#each DEVICES as d (d.id)}
      <button type="button" class="btn btn-small" class:active={devId === d.id} aria-pressed={devId === d.id} data-testid={`rfl-dev-${d.id}`} onclick={() => pickDev(d.id)}>{d.id === 'a100' ? 'A100' : d.id === 'h100' ? 'H100' : d.id === 'tpu' ? 'TPU v5p' : d.id === 'rtx4090' ? 'RTX 4090' : '3050 Ti (this machine)'}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Number format">
    {#each precs as p (p.id)}
      <button type="button" class="btn btn-small" class:active={prec === p.id} aria-pressed={prec === p.id} data-testid={`rfl-prec-${p.id}`} onclick={() => (prec = p.id)}>{p.label}</button>
    {/each}
  </div>
  <div class="widget-controls">
    <Slider label="Matrix size n" value={logN} min={6} max={14} step={1} format={() => nLabel} oninput={(v) => (logN = v)} />
    <Slider label="Decode batch B" value={logB} min={0} max={9} step={1} format={() => String(B)} oninput={(v) => (logB = v)} />
    <Slider label="Attention tokens T" value={logT} min={7} max={15} step={1} format={() => String(T)} oninput={(v) => (logT = v)} />
  </div>

  <p class="ridge" data-testid="rfl-ridge-text">Peak <b>{fmtRate(peak)}</b>, memory bandwidth <b>{dev.bw.toLocaleString('en-US')} GB/s</b>, ridge point <b>{fmtI(rg)}</b> FLOPs per byte. Below the ridge an operation is memory-bound.</p>

  <div class="chart" bind:clientWidth={cw}>
    <svg viewBox={`0 0 ${cw} ${H}`} width="100%" height={H} role="img"
      aria-label={`Roofline of ${dev.name} in ${prec}, both axes logarithmic: arithmetic intensity in FLOPs per byte against attainable FLOP per second. The slanted line is the memory-bandwidth limit and the flat line is the compute peak of ${fmtRate(peak)}, meeting at ${fmtI(rg)} FLOPs per byte. ${memCount} of 7 operations sit under the slanted part (memory-bound).`}>
      <defs><clipPath id="rfl-clip"><rect x={P.l} y={P.t} width={Math.max(0, cw - P.l - P.r)} height={H - P.t - P.b} /></clipPath></defs>
      <g class="grid">
        {#each xTicks as e (e)}<line x1={px(e)} x2={px(e)} y1={P.t} y2={H - P.b} />{/each}
        {#each yTicks as e (e)}<line x1={P.l} x2={cw - P.r} y1={py(e)} y2={py(e)} />{/each}
      </g>
      <g class="axes">
        {#each xTicks as e (e)}<text x={px(e)} y={H - P.b + 15} text-anchor="middle">{xl(e)}</text>{/each}
        {#each yTicks as e (e)}<text x={P.l - 5} y={py(e) + 4} text-anchor="end">{yl(e)}</text>{/each}
        <text class="axis-label" x={(cw + P.l - P.r) / 2} y={H - 4} text-anchor="middle">FLOPs per byte moved</text>
        <text class="axis-label" x={P.l} y={P.t - 3}>FLOP/s</text>
      </g>
      <g clip-path="url(#rfl-clip)">
        <line class="ridge-line" x1={px(lg(rg))} x2={px(lg(rg))} y1={P.t} y2={H - P.b} />
        <polyline class="roof" points={roof} data-testid="rfl-roof" />
        {#if measOnPlot}
          <polyline class="mroof" points={mroof} data-testid="rfl-mroof" />
          {#each meas as m, i (i)}
            {#if m.shape === 'diamond'}
              <path class="meas" d={`M ${m.x} ${m.y - 5} l 5 5 l -5 5 l -5 -5 z`} />
            {:else if m.shape === 'circ'}
              <circle class="meas" cx={m.x} cy={m.y} r="4.5" />
            {:else if m.shape === 'tri'}
              <path class="meas" d={`M ${m.x} ${m.y - 5.5} l 5.5 10 l -11 0 z`} />
            {:else}
              <rect class="meas" x={m.x - 4} y={m.y - 4} width="8" height="8" />
            {/if}
          {/each}
        {/if}
        {#each dots as d (d.key)}
          {#if d.mem}
            <rect class="dot mem" x={d.x - 8} y={d.y - 8} width="16" height="16" rx="3" />
          {:else}
            <circle class="dot cmp" cx={d.x} cy={d.y} r="8.5" />
          {/if}
          <text class="dnum" x={d.x} y={d.y + 4} text-anchor="middle">{d.num}</text>
        {/each}
      </g>
    </svg>
  </div>
  <p class="widget-hint"><span class="k-cmp" aria-hidden="true">●</span> compute-bound, <span class="k-mem" aria-hidden="true">■</span> memory-bound. Numbers match the table. Overlapping dots are nudged down a little.
    {#if measOnPlot}<span class="k-meas" aria-hidden="true">◇ △ □ ○</span> hollow shapes are <b>measured</b> on this machine (◇ FP32 product, △ FP16 product, □ memory-bound operations, ○ decode step in FP16). The dashed line is a roof drawn from the measured numbers: 19.5 GB/s and 8.5 TFLOP/s.{/if}</p>

  <table class="ops" data-testid="rfl-table">
    <thead><tr><th>#</th><th>operation</th><th>FLOPs/byte</th><th>of peak</th><th>limit</th></tr></thead>
    <tbody>
      {#each points as p, i (p.key)}
        <tr data-testid={`rfl-row-${p.key}`} data-i={p.I} data-bound={dots[i].mem ? 'memory' : 'compute'}>
          <td>{i + 1}</td>
          <th scope="row">{p.short}</th>
          <td class="num">{fmtI(p.I)}</td>
          <td class="num">{((dots[i].att / peak) * 100).toFixed(dots[i].att / peak < 0.1 ? 1 : 0)}%</td>
          <td class={dots[i].mem ? 'k-mem' : 'k-cmp'}>{dots[i].mem ? '■ memory' : '● compute'}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  {#if isMeasuredDev}
    <label class="chk"><input type="checkbox" bind:checked={showMeas} data-testid="rfl-meas" /> Show measured points</label>
  {/if}
  <p class="widget-hint"><b>Specs</b> ({dev.source}): {dev.note}</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .ridge { font-size: 0.88rem; margin: 0.7rem 0.25rem 0.3rem; }
  .ridge b { font-family: var(--font-mono); color: var(--c-value); }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axes text { fill: var(--text-muted); font-size: 11px; font-variant-numeric: tabular-nums; }
  .axes .axis-label { font-style: italic; font-weight: 600; font-size: 12px; }
  .roof { fill: none; stroke: var(--c-value); stroke-width: 2.5; }
  .ridge-line { stroke: var(--c-value); stroke-width: 1; stroke-dasharray: 4 4; opacity: 0.6; }
  .dot { stroke: var(--bg-elev); stroke-width: 1.5; }
  .dot.mem { fill: var(--c-second); }
  .dot.cmp { fill: var(--c-good); }
  .dnum { fill: #fff; font-size: 11px; font-weight: 700; pointer-events: none; }
  .meas { fill: none; stroke: var(--text); stroke-width: 1.8; }
  .mroof { fill: none; stroke: var(--text); stroke-width: 1.4; stroke-dasharray: 5 4; opacity: 0.7; }
  .k-mem { color: var(--c-second); font-weight: 600; }
  .k-cmp { color: var(--c-good); font-weight: 600; }
  .k-meas { font-weight: 700; color: var(--text); }
  .ops { width: 100%; border-collapse: collapse; margin: 0.6rem 0 0; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
  .ops th, .ops td { padding: 0.25rem 0.3rem; text-align: left; border-bottom: 1px solid var(--border); }
  .ops thead th { font-size: 0.78rem; }
  .ops th[scope='row'] { font-weight: 600; background: transparent; }
  .ops td.num { text-align: right; font-family: var(--font-mono); }
  .chk { display: flex; align-items: center; gap: 0.5rem; margin: 0.5rem 0.25rem 0; font-size: 0.9rem; min-height: 36px; }
</style>
