<script lang="ts">
  // P1.C5 (a short preview of P1.C6): at one point, turn a unit direction u and read off the slope in that direction.
  // The slope is the dot product of the gradient with u. It is largest when u points along the gradient.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { arrowGeometry, fmt } from '../kit/math';
  import { MAPS } from './gradientFns';

  const CHOICES = [
    { key: 'loss', name: 'P0.2 loss at (1, 0)', x: 1, y: 0 },
    { key: 'stretched', name: 'stretched bowl at (1, 1)', x: 1, y: 1 },
    { key: 'saddle', name: 'saddle at (1, 1)', x: 1, y: 1 },
  ];
  let which = $state('loss');
  let deg = $state(0);

  const C = $derived(CHOICES.find((c) => c.key === which)!);
  const M = $derived(MAPS.find((m) => m.key === which)!);
  const g = $derived(M.grad(C.x, C.y));
  const gn = $derived(Math.hypot(g[0], g[1]));
  const gdeg = $derived(((Math.atan2(g[1], g[0]) * 180) / Math.PI + 360) % 360); // direction of the gradient, in degrees
  const rad = $derived((deg * Math.PI) / 180);
  const u = $derived({ x: Math.cos(rad), y: Math.sin(rad) });
  const slope = $derived(g[0] * u.x + g[1] * u.y);
  // the slope measured directly, by a tiny step each way along u (central difference)
  const measured = $derived.by(() => {
    const h = 1e-4;
    return (M.f(C.x + h * u.x, C.y + h * u.y) - M.f(C.x - h * u.x, C.y - h * u.y)) / (2 * h);
  });
  const z = (v: number) => (Math.abs(v) < 5e-4 ? 0 : v);
  const nm = $derived(M.vf === 'ℒ' ? 'ℒ' : 'f');

  const curve = $derived(Array.from({ length: 361 }, (_, i) => [i, g[0] * Math.cos((i * Math.PI) / 180) + g[1] * Math.sin((i * Math.PI) / 180)] as const));
  const gdir = $derived({ x: g[0] / gn, y: g[1] / gn });

  const verdict = $derived.by(() => {
    const r = slope / gn;
    if (r > 0.9995) return { cls: 'good', text: `The direction u lines up with the gradient: the slope is as large as it can be, ${fmt(gn, 2)}. Going this way, ${nm} climbs fastest.` };
    if (r < -0.9995) return { cls: 'bad', text: `The direction u is opposite to the gradient: the slope is as negative as it can be, ${fmt(-gn, 2)}. Going this way, ${nm} falls fastest.` };
    if (Math.abs(r) < 0.02) return { cls: '', text: `The direction u is (almost) along the contour line, at a right angle to the gradient: the slope is (almost) 0, so ${nm} barely changes for a tiny step.` };
    return r > 0
      ? { cls: 'good', text: `The slope is positive: ${nm} rises along u, but less steeply than the best direction (${fmt(gn, 2)}).` }
      : { cls: 'bad', text: `The slope is negative: ${nm} falls along u, but less steeply than the best direction (${fmt(-gn, 2)}).` };
  });
  const near = (target: number) => ((((target % 360) + 360) % 360));
  const R = 1.6;
</script>

<div class="widget sd-widget">
  <p class="widget-title">Turn the direction and read the slope</p>
  <div class="widget-row" role="group" aria-label="Choose a function and point">
    {#each CHOICES as c (c.key)}
      <button type="button" class="btn btn-small" aria-pressed={which === c.key} data-testid={`sd-${c.key}`} onclick={() => { which = c.key; deg = 0; }}>{c.name}</button>
    {/each}
  </div>
  <div class="widget-controls">
    <Slider label="Direction u, angle from the first axis" bind:value={deg} min={0} max={360} step={1} digits={0} format={(v) => `${Math.round(v)}°`} oninput={(v) => (deg = Math.round(v))} />
  </div>
  <div class="widget-row" role="group" aria-label="Jump to a direction">
    <button type="button" class="btn btn-small" data-testid="sd-up" onclick={() => (deg = Math.round(near(gdeg)) % 360)}>Along ∇{nm}</button>
    <button type="button" class="btn btn-small" data-testid="sd-down" onclick={() => (deg = Math.round(near(gdeg + 180)) % 360)}>Along −∇{nm}</button>
    <button type="button" class="btn btn-small" data-testid="sd-flat" onclick={() => (deg = Math.round(near(gdeg + 90)) % 360)}>Along the contour line</button>
  </div>

  <div class="pair">
    <div class="sq">
      <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={340} grid={false} pad={{ top: 8, right: 8, bottom: 8, left: 8 }}
        label={`A unit circle. The gradient points at ${fmt(gdeg, 0)} degrees. The chosen direction u points at ${fmt(deg, 0)} degrees.`}>
        {#snippet children(s)}
          {@const o = { x: s.sx(0), y: s.sy(0) }}
          {@const tU = { x: s.sx(u.x), y: s.sy(u.y) }}
          {@const tG = { x: s.sx(gdir.x * 1.35), y: s.sy(gdir.y * 1.35) }}
          {@const ag = arrowGeometry(o.x, o.y, tG.x, tG.y, 13)}
          {@const au = arrowGeometry(o.x, o.y, tU.x, tU.y, 12)}
          <circle cx={o.x} cy={o.y} r={s.sx(1) - s.sx(0)} class="circ" />
          <line class="contour" x1={s.sx(-gdir.y * 1.55)} y1={s.sy(gdir.x * 1.55)} x2={s.sx(gdir.y * 1.55)} y2={s.sy(-gdir.x * 1.55)} />
          <line {...ag.shaft} class="gshaft" data-testid="sd-grad-arrow" /><polygon points={ag.head} class="ghead" />
          <line {...au.shaft} class="ushaft" data-testid="sd-u-arrow" /><polygon points={au.head} class="uhead" />
          <circle cx={o.x} cy={o.y} r="4.5" fill="var(--c-value)" />
          <text class="lab g" x={s.sx(gdir.x * 1.35) + (gdir.x >= 0 ? 6 : -6)} y={s.sy(gdir.y * 1.35) + (gdir.y >= 0 ? -8 : 16)} text-anchor={gdir.x >= 0 ? 'start' : 'end'}>∇{nm}</text>
          <text class="lab u" x={s.sx(u.x * 1.12) + (u.x >= 0 ? 4 : -4)} y={s.sy(u.y * 1.12) + (u.y >= 0 ? -4 : 14)} text-anchor={u.x >= 0 ? 'start' : 'end'}>u</text>
        {/snippet}
      </Plot>
    </div>
    <div class="curve">
      <Plot x={[0, 360]} y={[-gn * 1.3, gn * 1.2]} aspect={0.72} minHeight={190} maxHeight={300} yLabel="slope"
        pad={{ top: 14, right: 12, bottom: 28, left: 40 }}
        label={`The slope along u as the angle of u turns from 0 to 360 degrees. It is a wave between minus and plus ${fmt(gn, 2)}. At ${fmt(deg, 0)} degrees the slope is ${fmt(slope, 2)}.`}>
        {#snippet children(s)}
          <line class="zeroline" x1={s.box.left} x2={s.box.right} y1={s.sy(0)} y2={s.sy(0)} />
          <line class="lim" x1={s.box.left} x2={s.box.right} y1={s.sy(gn)} y2={s.sy(gn)} />
          <line class="lim" x1={s.box.left} x2={s.box.right} y1={s.sy(-gn)} y2={s.sy(-gn)} />
          <text class="limt" x={s.box.right - 4} y={s.sy(gn) - 4} text-anchor="end">+‖∇{nm}‖ = {fmt(gn, 2)}</text>
          <text class="limt" x={s.box.right - 4} y={s.sy(-gn) + 14} text-anchor="end">−‖∇{nm}‖ = {fmt(-gn, 2)}</text>
          <polyline class="wave" points={curve.map(([a, v]) => `${s.sx(a)},${s.sy(v)}`).join(' ')} />
          <line class="mark" x1={s.sx(deg)} x2={s.sx(deg)} y1={s.sy(0)} y2={s.sy(slope)} />
          <circle cx={s.sx(deg)} cy={s.sy(slope)} r="6" class="dot" />
        {/snippet}
      </Plot>
    </div>
  </div>

  <div class="readouts two" data-testid="sd-readouts">
    <div class="c-grad">∇{nm} = <b data-testid="sd-grad">({fmt(g[0], 2)}, {fmt(g[1], 2)})</b></div>
    <div class="c-grad">‖∇{nm}‖ = <b data-testid="sd-norm">{fmt(gn, 3)}</b></div>
    <div><span class="c-second">u</span> = (cos {Math.round(deg)}°, sin {Math.round(deg)}°) = <b data-testid="sd-u">({fmt(u.x, 3)}, {fmt(u.y, 3)})</b></div>
    <div>slope = ∇{nm}·u = <b data-testid="sd-slope">{fmt(z(slope), 3)}</b></div>
    <div class="full">checked by nudging a tiny step each way along u: <b data-testid="sd-measured">{fmt(z(measured), 3)}</b></div>
  </div>
  <p class={`status ${verdict.cls}`} aria-live="polite" data-testid="sd-status">{verdict.text}</p>
  <p class="widget-hint">The orange arrow is the gradient (drawn to a fixed length; its true length is in the readout), the pink arrow is your direction u (always length 1), and the dotted line is the contour line through the point. The wave is the slope for every possible direction (the horizontal axis is the angle of u in degrees).</p>
</div>

<style>
  .pair { display: grid; gap: 0.75rem; margin-top: 0.75rem; }
  @media (min-width: 46rem) { .pair { grid-template-columns: 1fr 1fr; align-items: center; } }
  .sq { max-width: 340px; margin: 0 auto; width: 100%; }
  .curve { min-width: 0; }
  .circ { fill: none; stroke: var(--text-muted); stroke-width: 1; opacity: 0.6; }
  .contour { stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 2 5; }
  .gshaft { stroke: var(--c-grad); stroke-width: 4; stroke-linecap: round; }
  .ghead { fill: var(--c-grad); }
  .ushaft { stroke: var(--c-second); stroke-width: 3.5; stroke-linecap: round; }
  .uhead { fill: var(--c-second); }
  .lab { font-size: 16px; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; }
  .lab.g { fill: var(--c-grad); }
  .lab.u { fill: var(--c-second); }
  .zeroline { stroke: var(--text-muted); stroke-width: 1; }
  .lim { stroke: var(--c-grad); stroke-width: 1; stroke-dasharray: 4 4; opacity: 0.7; }
  .limt { fill: var(--c-grad); font-size: 11.5px; font-weight: 700; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 3px; }
  .wave { fill: none; stroke: var(--c-second); stroke-width: 2.5; }
  .mark { stroke: var(--c-second); stroke-width: 1.5; stroke-dasharray: 3 3; }
  .dot { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
  .readouts div { overflow-wrap: anywhere; }
</style>
