<script lang="ts">
  // P1.E4: fit one Gaussian q to a two-peak target p, and read KL(p||q) (forward) and KL(q||p) (reverse).
  // The KL values are computed numerically (trapezoid rule, NGRID + 1 points, at least 8 standard deviations beyond both curves).
  import Plot, { type Scales } from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { fmt } from '../kit/math';
  import {
    PRESETS, VIEW, NGRID, MU_MIN, MU_MAX, SIGMA_MIN, SIGMA_MAX, klBoth, momentsOf, forwardBest, reverseOptima, curves, showNat,
    type Target, type Optimum, type PresetKey,
  } from './klFitBothWaysMath';

  let pk = $state<PresetKey | 'custom'>('two');
  let d = $state(6);
  let w = $state(0.6);
  let c = $state(1);
  let mu = $state(0);
  let sigma = $state(1.5);
  let found = $state<{ key: string; list: Optimum[] } | null>(null);

  const t = $derived<Target>({ d, w, c });
  const tkey = $derived(`${d}|${w}|${c}`);
  const mom = $derived(momentsOf(t));
  const kl = $derived(klBoth(t, mu, sigma));
  const optima = $derived(found && found.key === tkey ? found.list : null);
  const LN2 = Math.LN2;

  function pickPreset(key: PresetKey) {
    const pr = PRESETS.find((x) => x.key === key)!;
    pk = key; d = pr.t.d; w = pr.t.w; c = pr.t.c;
  }
  const edited = () => { pk = 'custom'; };
  function useForward() { const f = forwardBest(t); mu = f.mu; sigma = f.sigma; }
  function useOpt(o: Optimum) { mu = o.mu; sigma = o.sigma; }
  function findReverse() {
    const list = reverseOptima(t);
    found = { key: tkey, list };
    if (list.length) useOpt(list[0]);
  }
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const snap = (v: number) => Math.round(v * 100) / 100;
  const setMu = (v: number) => { mu = snap(clamp(v, MU_MIN, MU_MAX)); };
  const setSigma = (v: number) => { sigma = snap(clamp(v, SIGMA_MIN, SIGMA_MAX)); };

  // ---- plots ----
  const PAD = { top: 10, right: 10, bottom: 24, left: 46 };
  const lo = VIEW[0], hi = VIEW[1];
  const cv = $derived(curves(t, mu, sigma, lo, hi));
  const pPeak = $derived(Math.max(...cv.p));
  const yMaxD = $derived(Math.max(0.7, pPeak * 1.15)); // fixed by p, so dragging q does not rescale the chart
  const rng = (a: number[]) => {
    const mx = Math.max(...a), mn = Math.min(...a);
    return [Math.min(0, mn * 1.15), Math.max(0.02, mx * 1.15)] as [number, number];
  };
  const yF = $derived(rng(cv.fw));
  const yR = $derived(rng(cv.rv));

  const line = (sc: Scales, ys: number[]) => cv.x.map((x, i) => `${i ? 'L' : 'M'}${sc.sx(x).toFixed(1)},${sc.sy(ys[i]).toFixed(1)}`).join('');
  const area = (sc: Scales, ys: number[], f: (v: number) => number) =>
    `M${sc.sx(cv.x[0]).toFixed(1)},${sc.sy(0).toFixed(1)}` + cv.x.map((x, i) => `L${sc.sx(x).toFixed(1)},${sc.sy(f(ys[i])).toFixed(1)}`).join('') + `L${sc.sx(cv.x[cv.x.length - 1]).toFixed(1)},${sc.sy(0).toFixed(1)}Z`;
  const qPeak = $derived(1 / (sigma * Math.sqrt(2 * Math.PI)));
  const hx = (v: number) => clamp(v, lo + 0.3, hi - 0.3);
  const hy = (v: number) => Math.min(v, yMaxD * 0.93);

  function stepKeys(e: KeyboardEvent, set: (v: number) => void, cur: number) {
    const k = e.key;
    const dlt = k === 'ArrowRight' || k === 'ArrowUp' ? 0.1 : k === 'ArrowLeft' || k === 'ArrowDown' ? -0.1 : k === 'PageUp' ? 1 : k === 'PageDown' ? -1 : 0;
    if (!dlt) return;
    set(cur + dlt);
    e.preventDefault();
  }

  // ---- text ----
  const pct = (x: number) => (x < 0.01 ? 'under 1%' : x > 0.995 ? 'nearly all' : `${Math.round(x * 100)}%`);
  const Cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
  const status = $derived.by((): { text: string; cls: string; key: string } => {
    const F = showNat(kl.fwd), R = showNat(kl.rev);
    const f = forwardBest(t);
    if (near(mu, f.mu, 0.06) && near(sigma, f.sigma, 0.06))
      return { key: 'forward-best', cls: 'good', text: `q has the mean ${fmt(mom.mean, 2)} and standard deviation ${fmt(mom.sd, 2)} of p. For a Gaussian q this is the lowest forward KL possible, ${F} nats. It covers every part of p, but ${pct(kl.qOver)} of q's probability sits where p is under a twentieth of q, so the reverse KL is ${R}.` };
    const hit = optima?.find((o) => near(mu, o.mu, 0.08) && near(sigma, o.sigma, 0.08));
    if (hit) {
      const side = hit.mu < -1 ? 'left' : hit.mu > 1 ? 'right' : 'middle';
      const best = optima![0] === hit || Math.abs(optima![0].rev - hit.rev) < 0.003;
      return { key: 'reverse-optimum', cls: best ? 'good' : '', text: `q is at a local optimum of the reverse KL (${side}): ${R} nats${best ? `, the lowest found for this p${optima!.length > 1 && optima![1] !== hit && Math.abs(optima![1].rev - hit.rev) < 0.003 ? ' (tied with another)' : ''}` : ', but not the lowest found'}. The forward KL here is ${F}: ${pct(kl.pOver)} of p's probability lies where q is under a twentieth of p, and forward KL charges heavily for that.` };
    }
    if (kl.fwd < 0.03 && kl.rev < 0.03)
      return { key: 'close', cls: 'good', text: `Both KLs are tiny (${F} and ${R} nats): q is almost the same curve as p. They would be exactly 0 only if q equalled p everywhere, which one Gaussian can do only when the two peaks coincide (distance 0).` };
    if (kl.pOver > 0.05 && kl.fwd >= kl.rev)
      return { key: 'forward-large', cls: 'bad', text: `${Cap(pct(kl.pOver))} of p's probability lies where q is under a twentieth of p. Forward KL, which weights by p, charges for this: ${F} nats, against ${R} for the reverse KL. A q that is tiny where p has mass can make the forward KL as large as you like.` };
    if (kl.qOver > 0.05 && kl.rev > kl.fwd)
      return { key: 'reverse-large', cls: 'bad', text: `${Cap(pct(kl.qOver))} of q's probability lies where p is under a twentieth of q. Reverse KL, which weights by q, charges for this: ${R} nats, against ${F} for the forward KL.` };
    return { key: 'general', cls: '', text: `Forward KL(p‖q) is ${F} nats and reverse KL(q‖p) is ${R}. Both are at least 0 and neither equals the other in general. Move q toward the mean and spread of p to lower the forward KL, or onto one peak to lower the reverse KL.` };
  });

  const peakSide = (m: number) => (m < -1 ? 'left peak' : m > 1 ? 'right peak' : 'middle');
</script>

<div class="widget klfit" data-testid="kf-root" data-fwd={String(kl.fwd)} data-rev={String(kl.rev)} data-status={status.key}>
  <p class="widget-title">Fit one Gaussian to a two-peak target, and read both KL divergences</p>
  <div class="widget-row chips" role="group" aria-label="Target presets">
    <span class="lbl">Target p:</span>
    {#each PRESETS as pr (pr.key)}
      <button type="button" class="btn btn-small" class:active={pk === pr.key} aria-pressed={pk === pr.key} data-testid={`kf-p-${pr.key}`} onclick={() => pickPreset(pr.key)}>{pr.name}</button>
    {/each}
  </div>
  <div class="widget-controls three">
    <Slider label="Distance between the peaks" value={d} min={0} max={10} step={0.1} oninput={(v) => { d = v; edited(); }} format={(v) => fmt(v, 1)} />
    <Slider label="Weight of the left peak" value={w} min={0.05} max={0.95} step={0.05} oninput={(v) => { w = v; edited(); }} format={(v) => fmt(v, 2)} />
    <Slider label="Width of each peak" value={c} min={0.5} max={2} step={0.1} oninput={(v) => { c = v; edited(); }} format={(v) => fmt(v, 1)} />
  </div>

  <div class="legend" aria-hidden="true">
    <span><i class="sw p"></i>p: two-peak target</span>
    <span><i class="sw q"></i>q: one Gaussian (drag the top dot for its mean and the ring on the axis for its spread)</span>
  </div>
  <Plot x={[lo, hi]} y={[0, yMaxD]} aspect={0.5} minHeight={170} maxHeight={260} pad={PAD} xLabel="x" label={`Densities. Target p, a mixture of two Gaussians with peaks at ${fmt(-d / 2, 1)} and ${fmt(d / 2, 1)}; and the Gaussian q with mean ${fmt(mu, 2)} and standard deviation ${fmt(sigma, 2)}.`}>
    {#snippet children(sc)}
      <path class="fill-p" d={area(sc, cv.p, (v) => v)} />
      <path class="line-p" d={line(sc, cv.p)} />
      <path class="fill-q" d={area(sc, cv.q, (v) => v)} />
      <path class="line-q" d={line(sc, cv.q)} />
      <line class="guide" x1={sc.sx(mu)} x2={sc.sx(mu)} y1={sc.sy(0)} y2={sc.sy(hy(qPeak))} />
      <!-- peak handle: drag sideways to move the mean -->
      <g class="hnd" role="slider" tabindex="0" data-testid="kf-handle-mu" aria-label="Mean of q. Arrow keys move it by 0.1, Page Up and Page Down by 1."
        aria-valuemin={MU_MIN} aria-valuemax={MU_MAX} aria-valuenow={mu} aria-valuetext={`mean ${fmt(mu, 2)}`} onkeydown={(e) => stepKeys(e, setMu, mu)}>
        <circle class="hit" cx={sc.sx(hx(mu))} cy={sc.sy(hy(qPeak))} r="20" {@attach draggable(() => sc, (x) => setMu(x))} />
        <circle class="dot" cx={sc.sx(hx(mu))} cy={sc.sy(hy(qPeak))} r="7" />
      </g>
      <!-- width handle: on the axis, one standard deviation to the right of the mean -->
      <line class="guide" x1={sc.sx(mu)} x2={sc.sx(hx(mu + sigma))} y1={sc.sy(yMaxD * 0.06)} y2={sc.sy(yMaxD * 0.06)} />
      <g class="hnd" role="slider" tabindex="0" data-testid="kf-handle-sigma" aria-label="Standard deviation of q. Arrow keys change it by 0.1, Page Up and Page Down by 1."
        aria-valuemin={SIGMA_MIN} aria-valuemax={SIGMA_MAX} aria-valuenow={sigma} aria-valuetext={`standard deviation ${fmt(sigma, 2)}`} onkeydown={(e) => stepKeys(e, setSigma, sigma)}>
        <circle class="hit" cx={sc.sx(hx(mu + sigma))} cy={sc.sy(yMaxD * 0.06)} r="20" {@attach draggable(() => sc, (x) => setSigma(x - mu))} />
        <circle class="dot sg" cx={sc.sx(hx(mu + sigma))} cy={sc.sy(yMaxD * 0.06)} r="6" />
      </g>
    {/snippet}
  </Plot>

  <div class="widget-controls two">
    <Slider label="Mean μ of q" value={mu} min={MU_MIN} max={MU_MAX} step={0.01} oninput={setMu} format={(v) => fmt(v, 2)} />
    <Slider label="Standard deviation σ of q" value={sigma} min={SIGMA_MIN} max={SIGMA_MAX} step={0.01} oninput={setSigma} format={(v) => fmt(v, 2)} />
  </div>
  <div class="widget-row chips">
    <button type="button" class="btn btn-small" data-testid="kf-fwd" onclick={useForward}>Best forward KL</button>
    <button type="button" class="btn btn-small" data-testid="kf-rev" onclick={findReverse}>Find best reverse KL</button>
  </div>
  {#if optima}
    <ul class="opts" data-testid="kf-optima" aria-label="Local optima of the reverse KL">
      {#each optima as o, i (i)}
        <li>
          <button type="button" class="btn btn-small" data-testid={`kf-opt-${i}`} onclick={() => useOpt(o)}>Use</button>
          <span>{i === 0 ? 'Lowest found' : 'Local optimum'}, {peakSide(o.mu)}: μ = {fmt(o.mu, 2)}, σ = {fmt(o.sigma, 2)}, reverse KL {showNat(o.rev)}, forward KL {showNat(o.fwd)}</span>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="widget-hint">“Find best reverse KL” searches from three starting points and lists every local optimum it finds.</p>
  {/if}

  <p class="rowcap">Forward integrand p · ln(p/q). Red above 0 adds to KL(p‖q), green below 0 subtracts. The net area is the KL.</p>
  <Plot x={[lo, hi]} y={yF} aspect={0.3} minHeight={96} maxHeight={130} pad={PAD} grid={false} label="Forward KL integrand p ln(p/q) against x. The area under the curve is the forward KL.">
    {#snippet children(sc)}
      <path class="fill-pos" d={area(sc, cv.fw, (v) => Math.max(v, 0))} />
      <path class="fill-neg" d={area(sc, cv.fw, (v) => Math.min(v, 0))} />
      <path class="line-i" d={line(sc, cv.fw)} />
    {/snippet}
  </Plot>
  <p class="rowcap">Reverse integrand q · ln(q/p). Same colors; the net area is KL(q‖p).</p>
  <Plot x={[lo, hi]} y={yR} aspect={0.3} minHeight={96} maxHeight={130} pad={PAD} grid={false} label="Reverse KL integrand q ln(q/p) against x. The area under the curve is the reverse KL.">
    {#snippet children(sc)}
      <path class="fill-pos" d={area(sc, cv.rv, (v) => Math.max(v, 0))} />
      <path class="fill-neg" d={area(sc, cv.rv, (v) => Math.min(v, 0))} />
      <path class="line-i" d={line(sc, cv.rv)} />
    {/snippet}
  </Plot>

  <div class="readouts two" data-testid="kf-readouts">
    <div class="r1">forward KL(p‖q) = <b data-testid="kf-fwd-val">{showNat(kl.fwd)}</b> nats (<span data-testid="kf-fwd-bits">{showNat(kl.fwd / LN2)}</span> bits)</div>
    <div class="r2">reverse KL(q‖p) = <b data-testid="kf-rev-val">{showNat(kl.rev)}</b> nats (<span data-testid="kf-rev-bits">{showNat(kl.rev / LN2)}</span> bits)</div>
    <div class="full">p has mean {fmt(mom.mean, 2)} and standard deviation {fmt(mom.sd, 2)}. q has mean {fmt(mu, 2)} and standard deviation {fmt(sigma, 2)}.</div>
  </div>
  <p class="status {status.cls}" data-testid="kf-status" aria-live="polite">{status.text}</p>
  <p class="widget-hint">The KLs are computed by the trapezoid rule on {NGRID + 1} evenly spaced points that reach at least 8 standard deviations beyond both curves, so tails outside the plotted range count too. Drag the dot and the ring, or Tab to one and use the arrow keys (0.1) and Page Up and Page Down (1). Values are rounded for display.</p>
</div>

<style>
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .chips { margin-top: 0.5rem; }
  .lbl { font-size: 0.85rem; font-weight: 700; min-width: 4.6rem; }
  .three { grid-template-columns: 1fr; }
  @media (min-width: 40rem) { .three { grid-template-columns: repeat(3, 1fr); } }
  .legend { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; margin: 0.6rem 0.25rem 0.1rem; font-size: 0.82rem; color: var(--text-muted); }
  .sw { display: inline-block; width: 0.9rem; height: 0.55rem; border-radius: 2px; margin-right: 0.35rem; vertical-align: middle; }
  .sw.p { background: var(--c-second); }
  .sw.q { background: var(--c-value); }
  .fill-p { fill: color-mix(in srgb, var(--c-second) 28%, transparent); }
  .line-p { fill: none; stroke: var(--c-second); stroke-width: 2.2; }
  .fill-q { fill: color-mix(in srgb, var(--c-value) 14%, transparent); }
  .line-q { fill: none; stroke: var(--c-value); stroke-width: 2.4; }
  .guide { stroke: var(--c-value); stroke-width: 1; stroke-dasharray: 3 3; opacity: 0.6; }
  .hnd { outline: none; cursor: ew-resize; }
  .hnd .hit { fill: transparent; }
  .hnd .dot { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2; pointer-events: none; }
  .hnd .dot.sg { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 2.5; }
  .hnd:focus-visible .dot { stroke: var(--text); stroke-width: 3; }
  .fill-pos { fill: color-mix(in srgb, var(--c-bad) 38%, transparent); }
  .fill-neg { fill: color-mix(in srgb, var(--c-good) 42%, transparent); }
  .line-i { fill: none; stroke: var(--text-muted); stroke-width: 1.4; }
  .rowcap { margin: 0.6rem 0.25rem 0.1rem; font-size: 0.82rem; color: var(--text-muted); }
  .opts { list-style: none; margin: 0.5rem 0.25rem 0; padding: 0; display: grid; gap: 0.35rem; font-size: 0.85rem; }
  .opts li { display: flex; gap: 0.5rem; align-items: flex-start; }
  .opts li span { min-width: 0; overflow-wrap: anywhere; }
  .readouts div { overflow-wrap: anywhere; }
</style>
