<script lang="ts">
  // P10.D3: a toy policy over three answers to one prompt, and what the DPO loss, the implicit rewards and the
  // IPO loss say about it. Nothing animates, so Lite Mode needs no special case. Arithmetic: DpoFns.ts.
  import Slider from '../kit/Slider.svelte';
  import { toy, BETAS, REF, LN2, PRESETS, dpoCurve, ipoCurve, f2, f3, sgn } from './DpoFns';

  let sw = $state(0);
  let sl = $state(0);
  let beta = $state(0.1);
  const t = $derived(toy(sw, sl, beta));

  const rows = $derived([
    { k: 'chosen', label: 'Chosen answer', mark: '✓', ref: REF.chosen, pol: t.p.chosen },
    { k: 'rejected', label: 'Rejected answer', mark: '✗', ref: REF.rejected, pol: t.p.rejected },
    { k: 'rest', label: 'Everything else', mark: '…', ref: REF.rest, pol: t.p.rest },
  ]);
  const chosenDir = $derived(t.p.chosen < REF.chosen - 0.0005 ? 'down' : t.p.chosen > REF.chosen + 0.0005 ? 'up' : 'same');
  const status = $derived.by(() => {
    if (t.state === 'same') return `The two log-ratios are equal, so the margin is 0 and the DPO loss is ${f3(LN2)}, the value at the start.`;
    const lossWord = t.state === 'better' ? 'lower than' : 'higher than';
    const head = `The DPO loss ${f3(t.loss)} is ${lossWord} its starting value ${f3(LN2)}.`;
    if (chosenDir === 'down' && t.state === 'better')
      return `${head} Yet the chosen answer is now less likely than under the reference (${f3(REF.chosen)} to ${f3(t.p.chosen)}). The loss only looks at the difference.`;
    if (chosenDir === 'up' && t.state === 'better') return `${head} The chosen answer is more likely than under the reference (${f3(REF.chosen)} to ${f3(t.p.chosen)}).`;
    return head;
  });

  const matches = (p: { sw: number; sl: number }) => p.sw === sw && p.sl === sl;
  function pick(p: { sw: number; sl: number }) {
    sw = p.sw;
    sl = p.sl;
  }

  // Loss curves against the reward margin m (each divided by its value at m = 0).
  const W = 320, H = 150, L = 34, R = 8, T = 8, B = 30;
  const MIN = -0.5, MAX = 2.5, YMAX = 3;
  const px = (m: number) => L + ((m - MIN) / (MAX - MIN)) * (W - L - R);
  const py = (y: number) => T + (1 - Math.min(y, YMAX) / YMAX) * (H - T - B);
  const path = (fn: (m: number) => number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 60; i++) {
      const m = MIN + ((MAX - MIN) * i) / 60;
      pts.push(`${px(m).toFixed(1)},${py(fn(m)).toFixed(1)}`);
    }
    return 'M' + pts.join('L');
  };
  const dpoPath = path(dpoCurve);
  const ipoPath = path(ipoCurve);
  const mClamped = $derived(Math.max(MIN, Math.min(MAX, t.margin)));
  const offPlot = $derived(t.margin < MIN || t.margin > MAX);
</script>

<div class="widget dtp" data-testid="dtp-root" data-sw={sw} data-sl={sl} data-beta={beta}>
  <p class="widget-title">A toy policy: what the DPO loss does and does not say</p>

  <div class="grp" role="group" aria-label="Examples">
    {#each PRESETS as p (p.key)}
      <button type="button" class="btn btn-small" class:active={matches(p)} aria-pressed={matches(p)}
        data-testid={`dtp-preset-${p.key}`} onclick={() => pick(p)}>{p.label}</button>
    {/each}
  </div>
  <div class="grp" role="group" aria-label="The value of beta">
    <span class="lab">β:</span>
    {#each BETAS as b (b)}
      <button type="button" class="btn btn-small" class:active={beta === b} aria-pressed={beta === b}
        data-testid={`dtp-beta-${b}`} onclick={() => (beta = b)}>{b}</button>
    {/each}
  </div>

  <div class="sliders">
    <Slider label="Chosen answer: logit shift" bind:value={sw} min={-6} max={6} step={0.5} format={sgn} />
    <Slider label="Rejected answer: logit shift" bind:value={sl} min={-6} max={6} step={0.5} format={sgn} />
  </div>

  <ul class="bars" data-testid="dtp-bars" aria-label="Probability of each answer under the reference and under the policy">
    {#each rows as r (r.k)}
      <li data-testid={`dtp-row-${r.k}`}>
        <span class="nm"><span aria-hidden="true">{r.mark}</span> {r.label}</span>
        <span class="tracks" aria-hidden="true">
          <span class="track"><span class="fill ref" style={`width:${(100 * r.ref).toFixed(1)}%`}></span></span>
          <span class="track"><span class="fill pol" style={`width:${Math.max(0.6, 100 * r.pol).toFixed(1)}%`}></span></span>
        </span>
        <span class="nums"><span class="refn">{f3(r.ref)}</span> → <b data-testid={`dtp-p-${r.k}`}>{f3(r.pol)}</b></span>
      </li>
    {/each}
  </ul>
  <p class="key" aria-hidden="true"><span class="sw ref"></span> reference <span class="sw pol"></span> policy</p>

  <dl class="read" data-testid="dtp-read">
    <dt>Log-ratio, chosen</dt><dd><b data-testid="dtp-a">{f3(t.a)}</b></dd>
    <dt>Log-ratio, rejected</dt><dd><b data-testid="dtp-b">{f3(t.b)}</b></dd>
    <dt>Implicit reward, chosen</dt><dd><b data-testid="dtp-rw">{f3(t.rw)}</b></dd>
    <dt>Implicit reward, rejected</dt><dd><b data-testid="dtp-rl">{f3(t.rl)}</b></dd>
    <dt>Margin</dt><dd><b data-testid="dtp-margin">{f3(t.margin)}</b></dd>
    <dt>DPO loss</dt><dd><b data-testid="dtp-loss">{f3(t.loss)}</b></dd>
    <dt>Gradient weight</dt><dd><b class="grad" data-testid="dtp-weight">{f3(t.weight)}</b></dd>
    <dt>IPO: gap, target</dt><dd><b data-testid="dtp-gap">{f2(t.gap)}</b>, <b data-testid="dtp-target">{f2(t.target)}</b></dd>
    <dt>IPO loss</dt><dd><b data-testid="dtp-ipo">{f3(t.ipo)}</b></dd>
  </dl>

  <p class="status" data-testid="dtp-status" aria-live="polite">{status}</p>

  <svg class="plot" viewBox={`0 0 ${W} ${H}`} role="img" data-testid="dtp-plot"
    aria-label={`Loss against the reward margin. The margin is now ${f3(t.margin)}${offPlot ? ', outside the plotted range' : ''}. The DPO loss keeps falling as the margin grows. The IPO loss is smallest at a margin of 0.5.`}>
    <defs><clipPath id="dtp-clip"><rect x={L} y={T} width={W - L - R} height={H - T - B} /></clipPath></defs>
    <line class="axis" x1={L} y1={H - B} x2={W - R} y2={H - B} />
    <line class="axis" x1={L} y1={T} x2={L} y2={H - B} />
    <line class="tgt" x1={px(0.5)} y1={T} x2={px(0.5)} y2={H - B} />
    {#each [0, 1, 2] as m (m)}
      <line class="tick" x1={px(m)} y1={H - B} x2={px(m)} y2={H - B + 4} />
      <text class="tl" x={px(m)} y={H - B + 15} text-anchor="middle">{m}</text>
    {/each}
    <text class="tl" x={px(0.5) + 3} y={T + 10}>IPO target</text>
    <text class="tl" x={L - 4} y={py(1) + 3} text-anchor="end">1</text>
    <text class="tl" x={L - 4} y={py(0) + 3} text-anchor="end">0</text>
    <g clip-path="url(#dtp-clip)">
      <path class="cv dpo" d={dpoPath} />
      <path class="cv ipo" d={ipoPath} />
      <line class="now" x1={px(mClamped)} y1={T} x2={px(mClamped)} y2={H - B} />
    </g>
    <circle class="dot dpo" cx={px(mClamped)} cy={py(dpoCurve(mClamped))} r="4.5" />
    <rect class="dot ipo" x={px(mClamped) - 4} y={py(ipoCurve(mClamped)) - 4} width="8" height="8" />
    <text class="tl" x={(L + W - R) / 2} y={H - 3} text-anchor="middle">reward margin m = β(a − b)</text>
  </svg>

  <p class="widget-hint">
    Reference probabilities 0.2, 0.3, 0.5. A logit shift multiplies an answer&rsquo;s reference probability by e<sup>shift</sup>
    before the three are renormalised. Log-ratio: ln(policy ÷ reference). Plot: solid line and circle, DPO loss; dashed line
    and square, IPO loss; each divided by its value at m = 0. Values above 3 are cut off.{offPlot ? ' The current margin is outside the plot.' : ''}
  </p>
</div>

<style>
  .grp { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; margin: 0.3rem 0 0.4rem; }
  .lab { font-size: 0.9rem; font-weight: 700; }
  .grp .btn.active { background: color-mix(in srgb, var(--c-value) 24%, var(--bg-elev)); border-color: var(--c-value); color: var(--text); font-weight: 700; }
  .sliders { display: grid; gap: 0.2rem; margin: 0.2rem 0 0.5rem; }
  .bars { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.45rem; }
  .bars li { display: grid; grid-template-columns: 1fr auto; gap: 0.1rem 0.5rem; align-items: center; }
  .nm { font-size: 0.88rem; font-weight: 700; }
  .nums { font-size: 0.85rem; font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
  .refn { color: var(--text-muted); }
  .tracks { grid-column: 1 / -1; display: grid; gap: 2px; }
  .track { display: block; height: 7px; background: var(--bg-sunken); border-radius: 3px; overflow: hidden; }
  .fill { display: block; height: 100%; border-radius: 3px; }
  .fill.ref { background: var(--c-neutral); }
  .fill.pol { background: var(--c-value); }
  .key { margin: 0.3rem 0 0.4rem; font-size: 0.8rem; color: var(--text-muted); }
  .sw { display: inline-block; width: 0.8rem; height: 0.5rem; border-radius: 2px; margin: 0 0.2rem 0 0.4rem; vertical-align: middle; }
  .sw.ref { background: var(--c-neutral); }
  .sw.pol { background: var(--c-value); }
  .read { display: grid; grid-template-columns: 1fr auto; gap: 0.15rem 0.6rem; margin: 0.3rem 0; font-size: 0.9rem; border-top: 1px solid var(--border); padding-top: 0.4rem; }
  .read dt { color: var(--text-muted); }
  .read dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
  .grad { color: var(--c-grad); }
  .status { margin: 0.4rem 0; font-size: 0.9rem; min-height: 3.2em; }
  .plot { width: 100%; height: auto; display: block; margin: 0.2rem 0; }
  .axis { stroke: var(--border-strong); stroke-width: 1; }
  .tick { stroke: var(--border-strong); }
  .tgt { stroke: var(--c-second); stroke-width: 1; stroke-dasharray: 2 3; }
  .tl { fill: var(--text-muted); font-size: 10px; }
  .cv { fill: none; stroke-width: 2.2; }
  .cv.dpo { stroke: var(--c-value); }
  .cv.ipo { stroke: var(--c-second); stroke-dasharray: 6 4; }
  .now { stroke: var(--text-muted); stroke-width: 1; }
  .dot.dpo { fill: var(--c-value); stroke: var(--bg); stroke-width: 1.5; }
  .dot.ipo { fill: var(--c-second); stroke: var(--bg); stroke-width: 1.5; }
</style>
