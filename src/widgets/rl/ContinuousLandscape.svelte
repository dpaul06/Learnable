<script lang="ts">
  // P9.9 signature widget: the Q landscape over one action for a fixed state, with the actor climbing it by the gradient dQ/da.
  // Three critics (see continuousLandscape.ts): the exact Q, a critic whose error is a spurious narrow peak, and the minimum of two
  // critics with different errors. The actor is a single number a (an actor with one bias parameter, so dmu/dtheta = 1 and the
  // chain rule of the lesson reduces to a <- a + eta dQ/da). Nothing is animated: every step is a button press.
  // The exploration ticks use a seeded generator (mulberry32): the same eight normal draws every time, scaled by the slider.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { mulberry32 } from '../probability/dice';
  import { qTrue, q1, q2, critic, gradient, actorStep, type Mode } from './continuousLandscape';

  const MODES: { id: Mode; name: string }[] = [
    { id: 'exact', name: 'Exact Q' },
    { id: 'single', name: 'One critic' },
    { id: 'twin', name: 'Min of two critics' },
  ];

  let mode = $state<Mode>('single');
  let a0 = $state(0.4);
  let a = $state(0.4);
  let eta = $state(0.02);
  let sigma = $state(0);
  let steps = $state(0);
  let trail = $state.raw<number[]>([0.4]);

  // eight seeded standard-normal draws for the exploration ticks
  const zs: number[] = (() => {
    const r = mulberry32(9);
    const out: number[] = [];
    for (let i = 0; i < 8; i++) out.push(Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()));
    return out;
  })();

  const f = $derived(critic(mode));
  const N = 161;
  const xs = Array.from({ length: N }, (_, i) => -1 + (2 * i) / (N - 1));
  const curve = (fn: (v: number) => number, s: { sx: (x: number) => number; sy: (y: number) => number }) =>
    xs.map((x, i) => `${i ? 'L' : 'M'}${s.sx(x).toFixed(1)} ${s.sy(fn(x)).toFixed(1)}`).join('');

  const qhat = $derived(f(a));
  const qtru = $derived(qTrue(a));
  const grad = $derived(gradient(f, a));
  const gap = $derived(qhat - qtru);

  function reset() { a = a0; steps = 0; trail = [a0]; }
  function pickStart(v: number) { a0 = Math.min(1, Math.max(-1, v)); reset(); }
  function setMode(m: Mode) { mode = m; reset(); }
  function step(n: number) {
    let x = a;
    const t = [...trail];
    for (let i = 0; i < n; i++) { x = actorStep(f, x, eta); t.push(x); }
    a = x; steps += n; trail = t;
  }

  const status = $derived.by(() => {
    const where = `The actor is at a = ${fmt(a, 2)}. `;
    const val = mode === 'exact'
      ? `The critic is exact: Q = ${fmt(qhat, 2)}.`
      : `The critic says ${fmt(qhat, 2)}, the true value is ${fmt(qtru, 2)}.`;
    let note = '';
    if (mode !== 'exact' && gap > 0.15) note = ` The critic is too high by ${fmt(gap, 2)}: the actor is climbing an error.`;
    else if (mode !== 'exact' && gap < -0.05) note = ` The critic is below the truth by ${fmt(-gap, 2)}.`;
    else if (Math.abs(grad) < 0.01) note = mode === 'exact' && qhat < 0.95 ? ' The slope is about zero: the actor has stopped on a local peak, and a higher hill is elsewhere.' : ' The slope is about zero: the actor has stopped on a peak of the critic.';
    return where + val + note;
  });

  const lab = (e: PointerEvent, s: { toData: (e: PointerEvent) => { x: number; y: number } }) => pickStart(Math.round(s.toData(e).x * 20) / 20);
  const darr = $derived(Math.max(-0.5, Math.min(0.5, 4 * eta * grad)));
</script>

<div class="widget cl" role="group" aria-label="Q landscape with the actor climbing it"
  data-testid="cl-root" data-mode={mode} data-a={a.toFixed(4)} data-qhat={qhat.toFixed(4)} data-qtrue={qtru.toFixed(4)} data-steps={steps} data-eta={eta}>
  <div class="widget-row" role="group" aria-label="Which critic the actor climbs">
    {#each MODES as m (m.id)}
      <button type="button" class="btn btn-small" class:active={mode === m.id} aria-pressed={mode === m.id} data-testid={`cl-mode-${m.id}`} onclick={() => setMode(m.id)}>{m.name}</button>
    {/each}
  </div>

  <Plot x={[-1, 1]} y={[-0.3, 1.5]} aspect={0.8} minHeight={250} maxHeight={380} pad={{ top: 12, right: 12, bottom: 34, left: 36 }} grid={true}
    label="Q of one state against the action. A dashed grey line is the true value. The blue line is what the critic believes. An orange arrow shows the gradient the actor follows.">
    {#snippet children(s)}
      <rect x={s.box.left} y={s.box.top} width={s.box.right - s.box.left} height={s.box.bottom - s.box.top} fill="transparent" class="hit"
        data-testid="cl-plot" onpointerdown={(e) => lab(e, s)} role="presentation" />
      <path class="tru" d={curve(qTrue, s)} />
      {#if mode === 'twin'}
        <path class="c1" d={curve(q1, s)} />
        <path class="c2" d={curve(q2, s)} />
      {/if}
      <path class="crit" d={curve(f, s)} />
      {#each trail as t, i (i)}
        <circle class="trail" cx={s.sx(t)} cy={s.sy(f(t))} r="2.6" />
      {/each}
      {#if sigma > 0}
        {#each zs as z, i (i)}
          <path class="exp" d={`M${s.sx(Math.min(1, Math.max(-1, a + sigma * z))).toFixed(1)} ${s.sy(-0.2) - 6}l4 6l-4 6l-4 -6Z`} />
        {/each}
      {/if}
      {#if mode !== 'exact'}
        <line class="gapline" x1={s.sx(a)} x2={s.sx(a)} y1={s.sy(qhat)} y2={s.sy(qtru)} />
        <circle class="truedot" cx={s.sx(a)} cy={s.sy(qtru)} r="5" />
      {/if}
      <line class="garrow" x1={s.sx(a)} x2={s.sx(Math.min(1, Math.max(-1, a + darr * 1.0)))} y1={s.sy(-0.03)} y2={s.sy(-0.03)} />
      <path class="ghead" d={Math.abs(darr) > 0.01 ? `M${s.sx(a + darr)} ${s.sy(-0.03)}l${darr > 0 ? -8 : 8} -5v10Z` : ''} />
      <circle class="actor" cx={s.sx(a)} cy={s.sy(qhat)} r="7" />
      <text class="tag" x={s.box.left + 4} y={s.box.top + 14}>{mode === 'exact' ? 'blue = true Q' : mode === 'single' ? 'blue = critic, dashed = truth' : 'blue = min, dotted = two critics'}</text>
    {/snippet}
  </Plot>

  <ul class="legend">
    <li>horizontal axis: the action <i>a</i></li>
    <li><svg width="26" height="10" aria-hidden="true"><path d="M0 5H26" class="crit" /></svg>critic</li>
    <li><svg width="26" height="10" aria-hidden="true"><path d="M0 5H26" class="tru" /></svg>true Q</li>
    <li><svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="6" class="actor" /></svg>actor</li>
    {#if mode === 'twin'}<li>dotted: critic 1 (blue), critic 2 (pink)</li>{/if}
    <li><svg width="26" height="10" aria-hidden="true"><path d="M0 5H20" class="garrow" /><path d="M26 5l-8 -5v10Z" class="ghead" /></svg>step ηg (drawn 4× longer)</li>
    {#if sigma > 0}<li><svg width="14" height="14" aria-hidden="true"><path d="M7 1l5 6l-5 6l-5 -6Z" class="exp" /></svg>noisy actions</li>{/if}
  </ul>

  <div class="widget-controls two">
    <Slider label="Starting action" bind:value={a0} min={-1} max={1} step={0.05} digits={2} oninput={(v) => pickStart(v)} />
    <Slider label="Step size η" bind:value={eta} min={0.005} max={0.3} step={0.005} digits={3} oninput={(v) => { eta = v; }} />
    <Slider label="Exploration noise σ" bind:value={sigma} min={0} max={0.5} step={0.05} digits={2} oninput={(v) => { sigma = v; }} />
  </div>

  <div class="widget-row">
    <button type="button" class="btn btn-small btn-primary" data-testid="cl-step" onclick={() => step(1)}>Step</button>
    <button type="button" class="btn btn-small" data-testid="cl-10" onclick={() => step(10)}>+10 steps</button>
    <button type="button" class="btn btn-small" data-testid="cl-60" onclick={() => step(60)}>+60 steps</button>
    <button type="button" class="btn btn-small" data-testid="cl-reset" onclick={reset}>Reset</button>
  </div>

  <p class="status" role="status" data-testid="cl-status">{status}</p>
  <ul class="readouts">
    <li><span>steps taken</span><b data-testid="cl-n">{steps}</b></li>
    <li><span>slope dQ/da at the actor</span><b class="g">{fmt(grad, 2)}</b></li>
    <li><span>critic / true value</span><b>{fmt(qhat, 2)} / {fmt(qtru, 2)}</b></li>
  </ul>
</div>

<style>
  .cl { --ccrit: var(--c-value); --cg: var(--c-grad); }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .hit { cursor: crosshair; }
  .tru { fill: none; stroke: var(--text-muted); stroke-width: 2; stroke-dasharray: 7 4; }
  .crit { fill: none; stroke: var(--ccrit); stroke-width: 2.8; }
  .c1 { fill: none; stroke: var(--c-value); stroke-width: 1.3; stroke-dasharray: 2 3; opacity: 0.85; }
  .c2 { fill: none; stroke: var(--c-second); stroke-width: 1.5; stroke-dasharray: 2 3; }
  .trail { fill: var(--cg); opacity: 0.5; }
  .actor { fill: var(--ccrit); stroke: var(--bg); stroke-width: 2.2; }
  .truedot { fill: var(--bg); stroke: var(--text-muted); stroke-width: 2.2; }
  .gapline { stroke: var(--c-bad); stroke-width: 2.4; }
  .garrow { stroke: var(--cg); stroke-width: 3.4; fill: none; }
  .ghead { fill: var(--cg); }
  .exp { fill: var(--c-good); stroke: var(--bg); stroke-width: 0.8; }
  .tag { fill: var(--text-muted); font-size: 11.5px; }
  .legend { list-style: none; margin: 0.3rem 0.25rem 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.15rem 1rem; font-size: 0.86rem; }
  .legend li { display: flex; align-items: center; gap: 0.4rem; }
  .legend svg { flex: none; }
  .status { margin: 0.6rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; min-height: 2.9em; }
  .readouts { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.88rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts b { font-variant-numeric: tabular-nums; }
  .readouts b.g { color: var(--c-grad); }
</style>
