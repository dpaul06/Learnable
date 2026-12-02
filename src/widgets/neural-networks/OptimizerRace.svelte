<script lang="ts">
  // P4.13: seven optimizers race from one start on a made-up 2-D loss surface. Each trail has its own colour, marker and dash.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, niceTicks, clamp } from '../kit/math';
  import {
    ORDER, NAMES, SURFACES, SURFACE_ORDER, WD_DEFAULT, NEAR, runAll, contours, type OptKey, type SurfaceKey, type Vec,
  } from './optimizerRaceFns';

  let { initialSurface = 'ravine' }: { initialSurface?: SurfaceKey } = $props();

  let surfKey = $state<SurfaceKey>(initialSurface);
  const S = $derived(SURFACES[surfKey]);
  let lrs = $state<Record<OptKey, number>>({ ...SURFACES[initialSurface].lr });
  let show = $state<Record<OptKey, boolean>>({ sgd: true, momentum: true, nesterov: true, adagrad: true, rmsprop: true, adam: true, adamw: true });
  let noiseOn = $state(false);
  let wd = $state(WD_DEFAULT);
  let sel = $state<OptKey>('sgd');
  let selLog = $state(Math.log10(SURFACES[initialSurface].lr.sgd));
  let t = $state(SURFACES[initialSurface].steps);
  let lite = $state(false);
  let reduced = $state(false);
  let W = $state(360);
  let timer: ReturnType<typeof setInterval> | undefined;
  const animOK = $derived(!lite && !reduced);
  const N = $derived(S.steps);

  const trails = $derived(runAll(S, lrs, noiseOn, wd));
  const maps = $derived(contours(S));
  const tAt = (k: OptKey) => Math.min(t, trails[k].path.length - 1);

  function chooseSurface(k: SurfaceKey) {
    clearInterval(timer);
    surfKey = k;
    lrs = { ...SURFACES[k].lr };
    selLog = Math.log10(lrs[sel]);
    t = SURFACES[k].steps;
  }
  function resetRates() { lrs = { ...S.lr }; selLog = Math.log10(lrs[sel]); showAll(); }
  function pickSel(k: OptKey) { sel = k; selLog = Math.log10(lrs[k]); }
  function setLr(v: number) { lrs[sel] = 10 ** v; showAll(); }

  function showAll() { clearInterval(timer); t = N; }
  function play() {
    clearInterval(timer);
    if (!animOK) { t = N; return; }
    t = 0;
    let frac = 0;
    timer = setInterval(() => {
      frac += 1 / 80;
      if (frac >= 1) { t = N; clearInterval(timer); } else t = Math.round(frac * N);
    }, 30);
  }
  function stepOnce() { clearInterval(timer); t = Math.min(N, t + 1); }
  function reset() { clearInterval(timer); t = 0; }
  const running = $derived(t < N);

  // ------------------------------------------------------------ text
  const lossTxt = (v: number) => (!Number.isFinite(v) ? '—' : v > 1e4 ? 'over 10,000' : v === 0 ? '0' : Math.abs(v) < 0.001 ? v.toExponential(1).replace('-', '−') : fmt(v, 3));
  const lrTxt = (v: number) => (v >= 0.1 ? fmt(v, 2) : v >= 0.01 ? fmt(v, 3) : fmt(v, 4));
  const nearTxt = (k: OptKey) => {
    const tr = trails[k];
    if (tr.near !== null && tr.near <= t) return `step ${tr.near}`;
    if (tr.left && tAt(k) >= tr.path.length - 1) return 'left the map';
    return 'not yet';
  };
  const status = $derived.by(() => {
    const vis = ORDER.filter((k) => show[k]);
    if (vis.length === 0) return { cls: 'warn', text: 'No optimizer is shown. Press a name in the list to bring its trail back.' };
    let best: OptKey = vis[0];
    for (const k of vis) if (trails[k].loss[tAt(k)] < trails[best].loss[tAt(best)]) best = k;
    const l = trails[best].loss[tAt(best)];
    const done = vis.filter((k) => trails[k].near !== null && trails[k].near! <= t).length;
    const gone = vis.filter((k) => trails[k].left).map((k) => NAMES[k]);
    const parts = [`At step ${t} the lowest loss among the shown optimizers is ${NAMES[best]}’s, ${lossTxt(l)}. ${done} of ${vis.length} are within ${NEAR} of the lowest possible loss (${lossTxt(S.fmin)}).`];
    if (gone.length) parts.push(`${gone.join(' and ')} left the map: the step size is too big for this surface, so the trail stopped.`);
    if (noiseOn) parts.push('Noise is on: each step’s gradient has seeded random noise added, the same noise for every optimizer, to mimic mini-batches. Trails wobble and hover instead of settling.');
    return { cls: gone.length ? 'bad' : 'ok', text: parts.join(' ') };
  });

  // ------------------------------------------------------------ map
  const padL = 30, padR = 10, padT = 10, padB = 36;
  const Wp = $derived(Math.min(W > 60 ? W : 360, 480));
  const wData = $derived(S.xr[1] - S.xr[0]);
  const hData = $derived(S.yr[1] - S.yr[0]);
  const wPix = $derived(Wp - padL - padR);
  const hPix = $derived(wPix * (hData / wData));
  const H2 = $derived(hPix + padT + padB);
  const px = (x: number) => padL + ((x - S.xr[0]) / wData) * wPix;
  const py = (y: number) => padT + ((S.yr[1] - y) / hData) * hPix;
  const xTicks = $derived(niceTicks(S.xr[0], S.xr[1], 5));
  const yTicks = $derived(niceTicks(S.yr[0], S.yr[1], 4));
  const contourPath = (segs: number[][]) => segs.map((s) => `M${px(s[0]).toFixed(1)} ${py(s[1]).toFixed(1)}L${px(s[2]).toFixed(1)} ${py(s[3]).toFixed(1)}`).join('');
  const pts = (path: Vec[], n: number) => {
    const out: string[] = [];
    for (let i = 0; i <= n; i++) out.push(`${px(path[i][0]).toFixed(1)},${py(path[i][1]).toFixed(1)}`);
    return out.join(' ');
  };
  const every = $derived(Math.max(1, Math.ceil(N / 12)));
  const markIdx = (n: number) => { const r: number[] = []; for (let i = every; i < n; i += every) r.push(i); return r; };

  const MARK: Record<OptKey, string> = { sgd: 'circle', momentum: 'square', nesterov: 'tri-up', adagrad: 'diamond', rmsprop: 'tri-down', adam: 'plus', adamw: 'cross' };
  const DASH: Record<OptKey, string> = { sgd: '', momentum: '8 3', nesterov: '1.5 3.5', adagrad: '10 3 2 3', rmsprop: '15 4', adam: '12 2 2 2 2 2', adamw: '4 3' };
  const GLYPH: Record<OptKey, string> = { sgd: '●', momentum: '■', nesterov: '▲', adagrad: '◆', rmsprop: '▼', adam: '+', adamw: '×' };
  function mark(kind: string, x: number, y: number, r: number): string {
    switch (kind) {
      case 'circle': return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
      case 'square': return `M${x - r} ${y - r}h${2 * r}v${2 * r}h${-2 * r}Z`;
      case 'tri-up': return `M${x} ${y - r * 1.2}L${x + r * 1.1} ${y + r * 0.8}L${x - r * 1.1} ${y + r * 0.8}Z`;
      case 'tri-down': return `M${x} ${y + r * 1.2}L${x + r * 1.1} ${y - r * 0.8}L${x - r * 1.1} ${y - r * 0.8}Z`;
      case 'diamond': return `M${x} ${y - r * 1.3}L${x + r * 1.3} ${y}L${x} ${y + r * 1.3}L${x - r * 1.3} ${y}Z`;
      case 'plus': return `M${x - r * 1.3} ${y}h${r * 2.6}M${x} ${y - r * 1.3}v${r * 2.6}`;
      default: return `M${x - r} ${y - r}l${2 * r} ${2 * r}M${x + r} ${y - r}l${-2 * r} ${2 * r}`;
    }
  }
  const star = (x: number, y: number) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 === 0 ? 8.5 : 3.6; return `${i === 0 ? 'M' : 'L'}${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`; }).join('') + 'Z';
  const lineMark = (k: OptKey) => k === 'plus' || k === 'adam' || k === 'adamw';

  // ------------------------------------------------------------ chart: loss above the lowest value, log scale
  const ch = 190, cl = 52, cr = 12, ct = 10, cb = 44;
  const cbw = $derived(Wp - cl - cr);
  const LO = -4, HI = 3;
  const cx = (i: number) => cl + (i / Math.max(N, 1)) * cbw;
  const cy = (l: number) => ct + (1 - (clamp(Math.log10(Math.max(l - S.fmin, 1e-12)), LO, HI) - LO) / (HI - LO)) * (ch - ct - cb);
  const curve = (loss: number[], n: number) => {
    const out: string[] = [];
    for (let i = 0; i <= n; i++) out.push(`${cx(i).toFixed(1)},${cy(loss[i]).toFixed(1)}`);
    return out.join(' ');
  };
  const cxTicks = $derived(niceTicks(0, N, 5).filter((v) => v <= N));
  const cyTicks = [-4, -3, -2, -1, 0, 1, 2, 3];

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => { window.removeEventListener('lml-lite-change', readLite); clearInterval(timer); };
  });

  const ariaMap = $derived(`Contour map of the ${S.label} loss surface with up to seven optimizer trails. After ${t} of ${N} steps: ${ORDER.filter((k) => show[k]).map((k) => `${NAMES[k]} loss ${lossTxt(trails[k].loss[tAt(k)])}`).join(', ')}.`);
</script>

<div class="widget or-widget" data-testid="or-root" data-surface={surfKey} data-noise={noiseOn} data-lite={lite} data-anim={running ? 'running' : 'done'}>
  <div class="widget-row" role="group" aria-label="Loss surface">
    <span class="lab">Surface:</span>
    {#each SURFACE_ORDER as k (k)}
      <button type="button" class="btn btn-small" aria-pressed={surfKey === k} class:active={surfKey === k} data-testid={`or-surface-${k}`} onclick={() => chooseSurface(k)}>{SURFACES[k].label}</button>
    {/each}
  </div>
  <p class="blurb" data-testid="or-blurb">{S.blurb}</p>

  <div class="stage" bind:clientWidth={W}>
    <svg viewBox={`0 0 ${Wp} ${H2}`} width={Wp} height={H2} role="img" data-testid="or-map" aria-label={ariaMap}>
      <defs><clipPath id="or-clip"><rect x={padL} y={padT} width={wPix} height={hPix} /></clipPath></defs>
      <rect class="frame" x={padL} y={padT} width={wPix} height={hPix} />
      <g class="axes">
        {#each xTicks as q (q)}<text x={px(q)} y={padT + hPix + 16} text-anchor="middle">{fmt(q)}</text>{/each}
        {#each yTicks as q (q)}<text x={padL - 5} y={py(q) + 4} text-anchor="end">{fmt(q)}</text>{/each}
        <text class="axis-label" x={padL + wPix} y={padT + hPix + 31} text-anchor="end">x</text>
        <text class="axis-label" x={4} y={padT + 10}>y</text>
      </g>
      <g clip-path="url(#or-clip)">
        {#each maps as c (c.level)}<path class="levels" d={contourPath(c.segs)} />{/each}
        {#each ORDER as k (k)}
          {#if show[k]}
            {@const n = tAt(k)}
            {@const tr = trails[k]}
            <g class={`tr tr-${k}`} data-testid={`or-trail-${k}`}>
              <polyline class="line" fill="none" stroke-dasharray={DASH[k]} points={pts(tr.path, n)} />
              {#each markIdx(n) as i (i)}
                <path class={lineMark(k) ? 'mk-line' : 'mk'} d={mark(MARK[k], px(tr.path[i][0]), py(tr.path[i][1]), 3.4)} />
              {/each}
              <path class={`${lineMark(k) ? 'mk-line' : 'mk'} head`} d={mark(MARK[k], px(tr.path[n][0]), py(tr.path[n][1]), 5.2)} />
            </g>
          {/if}
        {/each}
      </g>
      {#each S.minima as m, i (i)}
        <path class="star" d={star(px(m[0]), py(m[1]))} />
      {/each}
      <circle class="start" data-testid="or-start" cx={px(S.start[0])} cy={py(S.start[1])} r="7.5" fill="none" />
    </svg>
  </div>
  <p class="legend-note">Ring: the shared start. Star: a lowest point. Big marker: where each optimizer is now.</p>

  <p class={`status ${status.cls}`} aria-live="polite" data-testid="or-status">{status.text}</p>

  <div class="rows" role="group" aria-label="Optimizers: press a name to show or hide its trail" data-testid="or-rows">
    <div class="row head"><span>Optimizer (press to show or hide)</span><span>loss now</span><span>within {NEAR} of lowest</span></div>
    {#each ORDER as k (k)}
      <div class={`row tr-${k}`} class:hidden={!show[k]}>
        <button type="button" class="chip" aria-pressed={show[k]} data-testid={`or-chip-${k}`} onclick={() => { show[k] = !show[k]; }}>
          <svg width="32" height="16" aria-hidden="true"><line x1="1" y1="8" x2="31" y2="8" class="sw-line" stroke-dasharray={DASH[k]} /><path class={lineMark(k) ? 'mk-line' : 'mk'} d={mark(MARK[k], 16, 8, 4)} /></svg>
          <span class="nm">{NAMES[k]}</span><span class="sr">{GLYPH[k]}</span>
        </button>
        <span class="num" data-testid={`or-loss-${k}`}>{show[k] ? lossTxt(trails[k].loss[tAt(k)]) : '—'}</span>
        <span class="num" data-testid={`or-near-${k}`}>{show[k] ? nearTxt(k) : '—'}</span>
      </div>
    {/each}
  </div>

  <div class="widget-row opts" role="group" aria-label="Options">
    <label class="chk"><input type="checkbox" bind:checked={noiseOn} data-testid="or-noise" onchange={showAll} /> Add gradient noise (like mini-batches)</label>
  </div>

  <div class="widget-controls two">
    <div class="sel" role="group" aria-label="Optimizer whose learning rate the slider changes">
      <span class="lab">Learning rate of:</span>
      <div class="sel-row">
        {#each ORDER as k (k)}
          <button type="button" class={`btn btn-small tr-${k}`} aria-pressed={sel === k} class:active={sel === k} data-testid={`or-sel-${k}`} onclick={() => pickSel(k)}>{NAMES[k]}</button>
        {/each}
      </div>
    </div>
    <Slider label={`Learning rate η of ${NAMES[sel]}`} bind:value={selLog} min={-4} max={1} step={0.01} digits={2} format={(v) => lrTxt(10 ** v)} oninput={setLr} />
    {#if show.adamw}
      <Slider label="AdamW weight decay λ" bind:value={wd} min={0} max={0.5} step={0.01} digits={2} oninput={showAll} />
    {/if}
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="or-rates" onclick={resetRates}>Reset learning rates</button>
    <span class="rate-now" data-testid="or-rate-now">Now: {ORDER.map((k) => `${NAMES[k]} ${lrTxt(lrs[k])}`).join(', ')}</span>
  </div>

  <div class="widget-row" aria-label="Playback">
    <button type="button" class="btn btn-small" data-testid="or-play" onclick={play} disabled={!animOK}>Play</button>
    <button type="button" class="btn btn-small" data-testid="or-step" onclick={stepOnce}>Step +1</button>
    <button type="button" class="btn btn-small" data-testid="or-reset" onclick={reset}>Back to start</button>
    <button type="button" class="btn btn-small" data-testid="or-all" onclick={showAll}>Show all</button>
  </div>
  <div class="widget-controls">
    <Slider label="Step shown" bind:value={t} min={0} max={N} step={1} digits={0} oninput={() => clearInterval(timer)} />
  </div>

  <div class="chart-box">
    <p class="chart-title">Loss above the lowest possible value, log scale (lower is better)</p>
    <svg viewBox={`0 0 ${Wp} ${ch}`} width={Wp} height={ch} role="img" aria-label={`Chart of each shown optimizer’s loss above the lowest possible value against the step number, up to step ${t}.`} data-testid="or-chart">
      <defs><clipPath id="or-clip-chart"><rect x={cl} y={ct} width={cbw} height={ch - ct - cb} /></clipPath></defs>
      <rect class="frame" x={cl} y={ct} width={cbw} height={ch - ct - cb} />
      <g class="axes">
        {#each cyTicks as p (p)}
          <line class="grid" x1={cl} x2={cl + cbw} y1={cy(S.fmin + 10 ** p)} y2={cy(S.fmin + 10 ** p)} />
          <text x={cl - 5} y={cy(S.fmin + 10 ** p) + 4} text-anchor="end">{10 ** p}</text>
        {/each}
        {#each cxTicks as v (v)}<text x={cx(v)} y={ch - cb + 16} text-anchor="middle">{fmt(v, 0)}</text>{/each}
        <text class="axis-label" x={cl + cbw} y={ch - 4} text-anchor="end">step</text>
      </g>
      <g clip-path="url(#or-clip-chart)">
        {#each ORDER as k (k)}
          {#if show[k]}<g class={`tr tr-${k}`}><polyline class="line" fill="none" stroke-dasharray={DASH[k]} points={curve(trails[k].loss, tAt(k))} /></g>{/if}
        {/each}
      </g>
    </svg>
    <p class="floor-note">Values below 0.0001 are drawn on the bottom line.</p>
  </div>

  <p class="widget-hint">Fixed settings: momentum β = 0.9, RMSProp averaging 0.9, Adam β₁ = 0.9, β₂ = 0.999, ε = 10⁻⁸. The default learning rates were picked by hand for each surface so that every optimizer stays on the map; the race is a picture of how the rules behave, not a ranking of the optimizers. “Within {NEAR}” means the loss was at most {NEAR} above its lowest possible value at some step up to the step shown.{#if !animOK} Lite Mode or reduced motion is on, so the whole trails appear at once.{/if}</p>
</div>

<style>
  .lab { font-size: 0.9rem; font-weight: 600; }
  .blurb { margin: 0.3rem 0.25rem 0; font-size: 0.88rem; color: var(--text-muted); }
  .stage { max-width: 480px; margin: 0.4rem auto 0; }
  svg { font-family: var(--font-sans); }
  .stage svg, .chart-box svg { display: block; margin: 0 auto; max-width: 100%; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 12.5px; }
  .axes .grid { stroke: var(--border); stroke-width: 1; }
  .levels { fill: none; stroke: var(--text); stroke-width: 1; opacity: 0.4; }
  .star { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2; }
  .start { stroke: var(--text); stroke-width: 2; }
  .legend-note { margin: 0.2rem 0.25rem 0; font-size: 0.8rem; color: var(--text-muted); text-align: center; }

  /* one colour per optimizer: blue, pink, purple, green, amber, vermillion, and the text colour (colour-blind-safe set) */
  .or-widget { --o-sgd: #0072b2; --o-momentum: #c2307a; --o-nesterov: #7b4fbf; --o-adagrad: #00875f; --o-rmsprop: #b57a00; --o-adam: #d55e00; --o-adamw: var(--text); }
  :global([data-theme='dark']) .or-widget { --o-sgd: #56a8f0; --o-momentum: #f06fae; --o-nesterov: #b79cf2; --o-adagrad: #3fcf9d; --o-rmsprop: #f0b429; --o-adam: #ff8a47; }
  .or-widget :global(.tr-sgd) { --c: var(--o-sgd); } .or-widget :global(.tr-momentum) { --c: var(--o-momentum); } .or-widget :global(.tr-nesterov) { --c: var(--o-nesterov); }
  .or-widget :global(.tr-adagrad) { --c: var(--o-adagrad); } .or-widget :global(.tr-rmsprop) { --c: var(--o-rmsprop); } .or-widget :global(.tr-adam) { --c: var(--o-adam); } .or-widget :global(.tr-adamw) { --c: var(--o-adamw); }
  .line, .sw-line { stroke: var(--c); stroke-width: 2.1; fill: none; stroke-linejoin: round; }
  .mk { fill: var(--c); stroke: var(--bg-elev); stroke-width: 0.8; }
  .mk-line { fill: none; stroke: var(--c); stroke-width: 2.2; stroke-linecap: round; }
  .head { stroke-width: 2.6; }
  .mk.head { stroke: var(--bg-elev); stroke-width: 1.4; }

  .rows { display: grid; gap: 0.15rem; margin: 0.5rem 0 0.2rem; }
  .row { display: grid; grid-template-columns: minmax(0, 2.2fr) minmax(0, 0.8fr) minmax(0, 0.85fr); gap: 0.4rem; align-items: center; font-size: 0.88rem; }
  .row.head { font-size: 0.74rem; color: var(--text-muted); line-height: 1.2; align-items: end; }
  .row.hidden .num { color: var(--text-muted); }
  .num { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-size: 0.82rem; overflow-wrap: anywhere; }
  .chip { display: inline-flex; align-items: center; gap: 0.3rem; min-height: 44px; padding: 0 0.4rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); color: var(--text); font: inherit; font-weight: 600; cursor: pointer; text-align: left; }
  .chip[aria-pressed='false'] { opacity: 0.55; text-decoration: line-through; }
  .chip svg { flex: none; }
  .chip:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .nm { white-space: nowrap; font-size: 0.85rem; }

  .sel { display: grid; gap: 0.3rem; }
  .sel-row { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .sel-row .btn { border-left: 4px solid var(--c); }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .rate-now { font-size: 0.78rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .opts { gap: 0.4rem 1.2rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.9rem; min-height: 44px; }
  .chk input { width: 20px; height: 20px; accent-color: var(--accent); }
  .chart-box { margin-top: 0.8rem; }
  .floor-note { margin: 0.2rem 0.25rem 0; font-size: 0.8rem; color: var(--text-muted); font-style: italic; }
  .chart-title { margin: 0.4rem 0.25rem 0.2rem; font-size: 0.85rem; color: var(--text-muted); }
</style>
