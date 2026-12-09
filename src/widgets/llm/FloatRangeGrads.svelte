<script lang="ts">
  // P10.B5 signature widget: where real gradient values fall on the number line of each float format,
  // and how a loss-scale factor 2^k slides them into the range of fp16 (or bf16, or fp8).
  // The gradients are the real fp32 gradients of a small character-level GPT of this lesson, at four points in training.
  import { onMount, onDestroy } from 'svelte';
  import data from './floatRangeData.json';
  import {
    FORMATS, fmtById, classify, shares, firstOverflowK, fmtPct, scaleText,
    type FormatId, type RangeData, type Kind,
  } from './floatRangeFns';

  const D = data as RangeData;
  const BINS = D.bins;
  const K_MAX = 24;
  const X0 = 50, X1 = 316; // plot area in the 320-wide view box
  const LO10 = -14, HI10 = 8; // visible window: log10 of the magnitude
  const PX = (X1 - X0) / (HI10 - LO10);
  const L2 = Math.log10(2);
  const xOf = (log2v: number) => X0 + (log2v * L2 - LO10) * PX;
  const clampX = (x: number) => Math.max(X0, Math.min(X1, x));
  const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  const sup = (n: number) => '10' + String(n).split('').map((c) => SUP[c]).join('');

  let snapIdx = $state(1);
  let fid = $state<FormatId>('fp16');
  let k = $state(0);
  let playing = $state(false);
  let calm = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const snap = $derived(D.snapshots[snapIdx]);
  const f = $derived(fmtById(fid));
  const s = $derived(shares(snap, f, k, BINS));
  const firstOver = $derived(firstOverflowK(snap, f, BINS, K_MAX));
  const maxScaled = $derived(snap.max * 2 ** k);

  // display bins: 8 fine bins together, so a bar is about one pixel wide
  const GROUP = 8;
  type Col = { x: number; w: number; n: Record<Kind, number>; tot: number };
  const cols = $derived.by(() => {
    const out: Col[] = [];
    const counts = snap.counts;
    for (let g = 0; g * GROUP < counts.length; g++) {
      const n: Record<Kind, number> = { lost: 0, sub: 0, norm: 0, over: 0 };
      let tot = 0;
      for (let j = 0; j < GROUP; j++) {
        const i = g * GROUP + j;
        const c = counts[i] ?? 0;
        if (!c) continue;
        const e = (snap.lo + i) / BINS;
        n[classify(f, e, k)] += c;
        tot += c;
      }
      if (!tot) continue;
      const e0 = (snap.lo + g * GROUP) / BINS + k;
      const e1 = e0 + GROUP / BINS;
      if (xOf(e1) < X0 || xOf(e0) > X1) continue;
      const x = clampX(xOf(e0));
      out.push({ x, w: Math.max(0.9, clampX(xOf(e1)) - x), n, tot });
    }
    return out;
  });
  const top = $derived(Math.max(1, ...cols.map((c) => c.tot)));
  const H = 70, Y0 = 24; // histogram box
  const KINDS: Kind[] = ['lost', 'sub', 'norm', 'over'];
  function rects(kind: Kind): string {
    let d = '';
    for (const c of cols) {
      if (!c.n[kind]) continue;
      let below = 0;
      for (const kk of KINDS) { if (kk === kind) break; below += c.n[kk]; }
      const h = (c.n[kind] / top) * H;
      const y = Y0 + H - (below / top) * H - h;
      d += `M${c.x.toFixed(2)} ${y.toFixed(2)}h${c.w.toFixed(2)}v${Math.max(h, 0.6).toFixed(2)}h${(-c.w).toFixed(2)}z`;
    }
    return d;
  }
  const pLost = $derived(rects('lost'));
  const pSub = $derived(rects('sub'));
  const pNorm = $derived(rects('norm'));
  const pOver = $derived(rects('over'));

  const ticks = [-12, -8, -4, 0, 4, 8];
  const ROW0 = 148, ROWH = 20;
  type Bar = { id: FormatId; label: string; y: number; sub: [number, number] | null; norm: [number, number]; left: boolean; right: boolean };
  const bars: Bar[] = FORMATS.map((ff, i) => {
    const lo = Math.log2(ff.minSub), mid = Math.log2(ff.minNorm), hi = Math.log2(ff.max);
    return {
      id: ff.id, label: ff.id === 'e5m2' ? 'E5M2' : ff.id === 'e4m3' ? 'E4M3' : ff.id, y: ROW0 + i * ROWH,
      sub: [clampX(xOf(lo)), clampX(xOf(mid))] as [number, number],
      norm: [clampX(xOf(mid)), clampX(xOf(hi))] as [number, number],
      left: xOf(lo) < X0, right: xOf(hi) > X1,
    };
  });
  // guide lines of the chosen format, drawn through the histogram: half of the smallest subnormal, and the overflow limit
  const gZero = $derived(xOf(f.subExp - 1));
  const gOver = $derived(xOf(Math.log2(f.overflowAt)));

  const verdict = $derived.by(() => {
    const n = s.n;
    const lost = fmtPct(s.lost, n);
    if (s.over > 0) return `Scale 2^${k}: ${fmtPct(s.over, n)} of the gradients overflow in ${f.name}, so the step would contain inf and would be skipped.`;
    if (s.lost === 0) return `Scale 2^${k}: every gradient value stays in ${f.name}, and none overflows.`;
    return `Scale 2^${k}: ${lost} of the gradients become 0 in ${f.name}, and none overflows.`;
  });

  onMount(() => {
    const check = () => { calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.lite === 'true'; };
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lite'] });
    return () => mo.disconnect();
  });
  onDestroy(() => clearInterval(timer));
  function stop() { playing = false; clearInterval(timer); }
  function setK(v: number) { stop(); k = Math.max(0, Math.min(K_MAX, Math.round(v))); }
  function play() {
    if (playing) { stop(); return; }
    if (calm) { k = K_MAX; return; }
    if (k >= K_MAX) k = 0;
    playing = true;
    timer = setInterval(() => {
      k += 1;
      if (k >= K_MAX) stop();
    }, 650);
  }
  const kinds: { kind: Kind; label: string; cls: string }[] = [
    { kind: 'lost', label: 'Become 0', cls: 'lost' },
    { kind: 'sub', label: 'Subnormal', cls: 'sub' },
    { kind: 'norm', label: 'Normal', cls: 'norm' },
    { kind: 'over', label: 'Overflow', cls: 'over' },
  ];
</script>

<div class="fr" data-testid="fr-root" data-k={k} data-fmt={fid} data-snap={snapIdx}>
  <p class="title">Gradients from the training run <span class="sub">(step {snap.step}, loss {snap.loss.toFixed(2)})</span></p>
  <div class="row" role="group" aria-label="Choose the point in training">
    {#each D.snapshots as sn, i (sn.step)}
      <button type="button" class="pill" aria-pressed={snapIdx === i} data-testid={`fr-snap-${i}`} onclick={() => { stop(); snapIdx = i; }}>Step {sn.step}</button>
    {/each}
  </div>
  <p class="title">Store them in <span class="sub">(the format that counts what survives)</span></p>
  <div class="row" role="group" aria-label="Choose the number format">
    {#each FORMATS as ff (ff.id)}
      <button type="button" class="pill" aria-pressed={fid === ff.id} data-testid={`fr-fmt-${ff.id}`} onclick={() => { stop(); fid = ff.id; }}>{ff.name}</button>
    {/each}
  </div>

  <svg class="plot" viewBox="0 0 320 258" role="img" aria-label={`A histogram of ${s.n} real gradient values on a log scale, multiplied by ${scaleText(k)}, above bars that show the range of fp32, bf16, fp16 and the two fp8 formats. ${verdict}`} data-testid="fr-plot">
    <text x="2" y="12" class="t dim">Gradients × 2^{k}, counted by size</text>
    <rect x={X0} y={Y0} width={X1 - X0} height={H} class="frame" />
    {#if gZero > X0 && gZero < X1}<line x1={gZero} x2={gZero} y1={Y0} y2={Y0 + H} class="guide" /><line x1={gZero} x2={gZero} y1={ROW0} y2={ROW0 + 5 * ROWH - 6} class="guide" />{/if}
    {#if gOver > X0 && gOver < X1}<line x1={gOver} x2={gOver} y1={Y0} y2={Y0 + H} class="guide over-l" /><line x1={gOver} x2={gOver} y1={ROW0} y2={ROW0 + 5 * ROWH - 6} class="guide over-l" />{/if}
    <path d={pLost} class="b-lost" />
    <path d={pSub} class="b-sub" />
    <path d={pNorm} class="b-norm" />
    <path d={pOver} class="b-over" />
    {#each ticks as tk (tk)}
      <line x1={X0 + (tk - LO10) * PX} x2={X0 + (tk - LO10) * PX} y1={Y0 + H} y2={Y0 + H + 4} class="axis" />
      <text x={X0 + (tk - LO10) * PX} y={Y0 + H + 15} text-anchor={tk === HI10 ? 'end' : 'middle'} class="t dim">{sup(tk)}</text>
    {/each}
    <text x={X1} y={Y0 + H + 30} text-anchor="end" class="t dim">size of the value, log scale</text>
    {#each bars as b (b.id)}
      <text x="2" y={b.y + 13} class="t" font-weight={b.id === fid ? 700 : 400}>{b.label}</text>
      {#if b.sub && b.sub[1] > b.sub[0]}<rect x={b.sub[0]} y={b.y + 3} width={b.sub[1] - b.sub[0]} height="14" class="r-sub" class:sel={b.id === fid} />{/if}
      <rect x={b.norm[0]} y={b.y + 3} width={Math.max(0, b.norm[1] - b.norm[0])} height="14" class="r-norm" class:sel={b.id === fid} />
      {#if b.left}<text x={X0 + 1} y={b.y + 14} class="t arrow">◂</text>{/if}
      {#if b.right}<text x={X1 - 1} y={b.y + 14} text-anchor="end" class="t arrow">▸</text>{/if}
    {/each}
    <text x={X0} y={ROW0 - 4} class="t dim">ranges: light = subnormal, dark = normal</text>
  </svg>

  <div class="ctl">
    <label class="kl" for="fr-k">Loss scale: <b data-testid="fr-scale">2^{k} = {scaleText(k)}</b></label>
    <input id="fr-k" type="range" min="0" max={K_MAX} step="1" value={k} data-testid="fr-k" aria-valuetext={`2 to the ${k}, which is ${scaleText(k)}`} oninput={(e) => setK(+(e.currentTarget as HTMLInputElement).value)} />
    <div class="row nav">
      <button type="button" class="btn btn-small" data-testid="fr-back" aria-disabled={k === 0} onclick={() => { if (k > 0) setK(k - 1); }}>← Back</button>
      <button type="button" class="btn btn-small" data-testid="fr-next" aria-disabled={k === K_MAX} onclick={() => { if (k < K_MAX) setK(k + 1); }}>Next →</button>
      <button type="button" class="btn btn-small btn-primary" data-testid="fr-play" onclick={play}>{playing ? 'Pause' : calm ? 'Jump to 2^24' : 'Play'}</button>
      <button type="button" class="btn btn-small" data-testid="fr-none" onclick={() => setK(0)}>No scaling</button>
      <button type="button" class="btn btn-small" data-testid="fr-default" onclick={() => setK(16)}>2^16 (PyTorch default)</button>
    </div>
  </div>

  <p class="verdict" data-testid="fr-verdict" aria-live="polite">{verdict}</p>
  <dl class="stats" data-testid="fr-stats">
    {#each kinds as kd (kd.kind)}
      <div class="st">
        <dt><span class={`chip ${kd.cls}`} aria-hidden="true"></span>{kd.label}</dt>
        <dd data-testid={`fr-${kd.kind}`}>{fmtPct(s[kd.kind], s.n)}</dd>
      </div>
    {/each}
  </dl>
  <p class="note" data-testid="fr-note">
    {s.n.toLocaleString('en-US')} nonzero gradient values (of {(s.n + snap.zeros).toLocaleString('en-US')}); the largest is {snap.max.toExponential(1).replace('e-', '×10⁻').replace('e+', '×10')}, which becomes {maxScaled.toExponential(1).replace('e+', '×10').replace('e-', '×10⁻')} at this scale.
    {#if firstOver === null}No overflow in {f.name} up to 2^{K_MAX}.{:else if firstOver === 0}Some gradients overflow even without scaling.{:else}In {f.name} the first overflow appears at scale 2^{firstOver}.{/if}
  </p>
</div>

<style>
  .fr { max-width: 32rem; margin-inline: auto; }
  .fr button:focus-visible, .fr input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .title { margin: 0.6rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .pill { min-height: 44px; min-width: 0; padding: 0.2rem 0.6rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .plot { display: block; width: 100%; height: auto; margin-top: 0.5rem; }
  .t { font: 10.5px var(--font-mono, monospace); fill: var(--text); }
  .t.dim { fill: var(--text-muted); }
  .t.arrow { fill: var(--text); font-size: 11px; }
  .frame { fill: none; stroke: var(--c-grid); }
  .axis { stroke: var(--text-muted); }
  .guide { stroke: var(--c-neutral); stroke-dasharray: 3 3; }
  .guide.over-l { stroke: var(--c-bad); }
  .b-lost { fill: var(--c-neutral); opacity: 0.75; }
  .b-sub { fill: var(--c-grad); opacity: 0.55; }
  .b-norm { fill: var(--c-grad); }
  .b-over { fill: var(--c-bad); }
  .r-norm { fill: var(--c-value); opacity: 0.85; }
  .r-sub { fill: var(--c-value); opacity: 0.35; }
  .r-norm.sel, .r-sub.sel { stroke: var(--text); stroke-width: 1.5; }
  .ctl { margin-top: 0.3rem; }
  .kl { display: block; font-size: 0.9rem; }
  .kl b { font-family: var(--font-mono); color: var(--accent); }
  input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .nav { margin-top: 0.2rem; }
  .fr :global(.btn[aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
  .verdict { margin: 0.6rem 0 0.2rem; font-size: 0.9rem; font-weight: 600; }
  .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 0.3rem 0.8rem; margin: 0.3rem 0; }
  .st { display: flex; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--border); padding: 0.15rem 0; }
  dt { font-size: 0.82rem; display: flex; align-items: center; gap: 0.3rem; }
  dd { margin: 0; font: 0.85rem var(--font-mono); font-variant-numeric: tabular-nums; }
  .chip { display: inline-block; width: 12px; height: 12px; border-radius: 2px; flex: none; }
  .chip.lost { background: var(--c-neutral); }
  .chip.sub { background: var(--c-grad); opacity: 0.55; }
  .chip.norm { background: var(--c-grad); }
  .chip.over { background: var(--c-bad); }
  .note { margin: 0.3rem 0 0; font-size: 0.78rem; color: var(--text-muted); }
  :global(html[data-lite='true']) .fr * { transition: none; animation: none; }
</style>
