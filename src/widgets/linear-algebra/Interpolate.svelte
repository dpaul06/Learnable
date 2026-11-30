<script lang="ts">
  // P1.B2: the point (1 − t)a + t b slides along the line through a and b.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { arrowGeometry, fmt } from '../kit/math';
  import { placeLabels, tickRects } from './labels';

  type V = { x: number; y: number };
  const a: V = { x: -3, y: -1 };
  const b: V = { x: 3, y: 2 };
  let t = $state(0.25);

  const p = $derived({ x: (1 - t) * a.x + t * b.x, y: (1 - t) * a.y + t * b.y });
  const term = (n: number) => (n < 0 ? `(${fmt(n)})` : fmt(n));
  const R = 7;

  const status = $derived.by(() => {
    if (t === 0) return 't = 0: all the weight is on a, so the result is a itself.';
    if (t === 1) return 't = 1: all the weight is on b, so the result is b itself.';
    if (t === 0.5) return 't = 0.5: equal weights, so the result is the average (the midpoint) of a and b.';
    if (t > 0 && t < 1) return 'Between 0 and 1: the result lies on the segment from a to b. It is closer to the one with the bigger weight.';
    if (t < 0) return 't below 0: the weight on a is bigger than 1 and the weight on b is negative. The result goes past a, on the same line.';
    return 't above 1: the result goes past b, on the same line.';
  });
</script>

<div class="widget lerp-widget">
  <p class="widget-title">Slide <i>t</i>: the point <i>p</i> = (1 − <i>t</i>)<span class="c-value">a</span> + <i>t</i><span class="c-second">b</span></p>
  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={480} axesAtZero pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`The points a = (−3, −1) and b = (3, 2). With t = ${fmt(t)}, the point (1 minus t) a plus t b is (${fmt(p.x)}, ${fmt(p.y)}), on the line through a and b.`}>
      {#snippet children(s)}
        {@const P = (v: V) => ({ x: s.sx(v.x), y: s.sy(v.y) })}
        {@const o = P({ x: 0, y: 0 })}
        {@const A = P(a)}
        {@const B = P(b)}
        {@const Q = P(p)}
        {@const dir = (q: V) => (Math.hypot(q.x - o.x, q.y - o.y) < 1 ? -Math.PI / 4 : Math.atan2(q.y - o.y, q.x - o.x))}
        {@const ga = arrowGeometry(o.x, o.y, A.x, A.y, 12)}
        {@const gb = arrowGeometry(o.x, o.y, B.x, B.y, 12)}
        {@const gp = arrowGeometry(o.x, o.y, Q.x, Q.y, 12)}
        <line x1={s.sx(a.x + (a.x - b.x) * 3)} y1={s.sy(a.y + (a.y - b.y) * 3)} x2={s.sx(b.x + (b.x - a.x) * 3)} y2={s.sy(b.y + (b.y - a.y) * 3)} class="line" />
        <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} class="seg" />
        <line {...ga.shaft} class="thin" stroke="var(--c-value)" />
        <polygon points={ga.head} fill="var(--c-value)" />
        <line {...gb.shaft} class="thin" stroke="var(--c-second)" />
        <polygon points={gb.head} fill="var(--c-second)" />
        <line {...gp.shaft} class="res" />
        <polygon points={gp.head} fill="var(--text)" />
        <circle cx={o.x} cy={o.y} r="4" fill="var(--text)" />
        <circle cx={Q.x} cy={Q.y} r="6" fill="var(--bg-elev)" stroke="var(--text)" stroke-width="3" />

        {#each placeLabels([
          { text: 'a', x: A.x, y: A.y, ang: dir(a), size: 18 },
          { text: 'b', x: B.x, y: B.y, ang: dir(b), size: 18 },
          { text: 'p', x: Q.x, y: Q.y, ang: dir(p) - Math.PI / 2, size: 18 },
        ], s, tickRects(s, [-R, R], [-R, R])) as l, i (i)}
          <text class="lbl" x={l.x} y={l.y} text-anchor="middle"
            fill={i === 0 ? 'var(--c-value)' : i === 1 ? 'var(--c-second)' : 'var(--text)'}>{l.text}</text>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="sliders">
    <Slider label="t" bind:value={t} min={-0.5} max={1.5} step={0.25} />
  </div>
  <div class="readouts two">
    <div class="full">weights: <b>1 − t</b> = {fmt(1 - t)} on <span class="c-value"><b>a</b></span>, <b>t</b> = {fmt(t)} on <span class="c-second"><b>b</b></span> (they add up to 1)</div>
    <div data-testid="lp-e1">entry 1: {term(1 - t)}×(−3) + {term(t)}×3 = {fmt(p.x)}</div>
    <div data-testid="lp-e2">entry 2: {term(1 - t)}×(−1) + {term(t)}×2 = {fmt(p.y)}</div>
    <div class="full" data-testid="lp-result"><strong>p = ({fmt(p.x)}, {fmt(p.y)})</strong></div>
  </div>
  <p class="status" data-testid="lp-status" aria-live="polite">{status}</p>
  <div class="widget-row">
    <button class="btn btn-small" type="button" onclick={() => (t = 0)}>t = 0</button>
    <button class="btn btn-small" type="button" data-testid="lp-half" onclick={() => (t = 0.5)}>t = 0.5</button>
    <button class="btn btn-small" type="button" onclick={() => (t = 1)}>t = 1</button>
  </div>
</div>

<style>
  .square { max-width: 480px; margin: 0 auto; }
  .thin { stroke-width: 2.25; stroke-linecap: round; }
  .res { stroke: var(--text); stroke-width: 2; stroke-dasharray: 5 4; }
  .line { stroke: var(--text-muted); stroke-width: 1.5; opacity: 0.5; }
  .seg { stroke: var(--text-muted); stroke-width: 4; opacity: 0.45; stroke-linecap: round; }
  .lbl { font-weight: 800; font-style: italic; font-size: 18px; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; }
  .sliders { margin-top: 0.6rem; }
</style>
