<script lang="ts">
  // P1.B2: a small game. Pick c and d so that c·a + d·b lands on the target.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { arrowGeometry, fmt } from '../kit/math';
  import { placeLabels, tickRects } from './labels';

  type V = { x: number; y: number };
  const a: V = { x: 2, y: 1 };
  const b: V = { x: -1, y: 2 };
  // Each target is c·a + d·b for these (c, d), all reachable with the sliders.
  const solutions: [number, number][] = [[2, 1], [1, -1], [-1, 1.5], [1.5, -2], [-2, -1]];
  let idx = $state(0);
  let c = $state(0);
  let d = $state(0);

  const sol = $derived(solutions[idx]);
  const target = $derived({ x: sol[0] * a.x + sol[1] * b.x, y: sol[0] * a.y + sol[1] * b.y });
  const tip = $derived({ x: c * a.x + d * b.x, y: c * a.y + d * b.y });
  const miss = $derived({ x: target.x - tip.x, y: target.y - tip.y });
  const hit = $derived(Math.abs(miss.x) < 1e-9 && Math.abs(miss.y) < 1e-9);

  const term = (n: number) => (n < 0 ? `(${fmt(n)})` : fmt(n));
  const R = 8;
  const next = () => { idx = (idx + 1) % solutions.length; c = 0; d = 0; };
  const reveal = () => { c = sol[0]; d = sol[1]; };
</script>

<div class="widget reach-widget">
  <p class="widget-title">Reach the target: choose <i>c</i> and <i>d</i></p>
  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={500} axesAtZero pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`Fixed vectors a = (2, 1) and b = (−1, 2). The target is the point (${fmt(target.x)}, ${fmt(target.y)}). Your combination ${fmt(c)} a plus ${fmt(d)} b ends at (${fmt(tip.x)}, ${fmt(tip.y)}).`}>
      {#snippet children(s)}
        {@const P = (v: V) => ({ x: s.sx(v.x), y: s.sy(v.y) })}
        {@const o = P({ x: 0, y: 0 })}
        {@const A = P(a)}
        {@const B = P(b)}
        {@const CA = P({ x: c * a.x, y: c * a.y })}
        {@const T = P(tip)}
        {@const G = P(target)}
        {@const dir = (p: V, q: V) => (Math.hypot(q.x - p.x, q.y - p.y) < 1 ? -Math.PI / 4 : Math.atan2(q.y - p.y, q.x - p.x))}
        {@const ga = arrowGeometry(o.x, o.y, A.x, A.y, 12)}
        {@const gb = arrowGeometry(o.x, o.y, B.x, B.y, 12)}
        {@const p1 = arrowGeometry(o.x, o.y, CA.x, CA.y, 12)}
        {@const p2 = arrowGeometry(CA.x, CA.y, T.x, T.y, 12)}

        {#if !hit}<line x1={T.x} y1={T.y} x2={G.x} y2={G.y} class="miss" />{/if}
        <line {...ga.shaft} class="thin" stroke="var(--c-value)" />
        <polygon points={ga.head} fill="var(--c-value)" />
        <line {...gb.shaft} class="thin" stroke="var(--c-second)" />
        <polygon points={gb.head} fill="var(--c-second)" />
        <line {...p1.shaft} class="path" stroke="var(--c-value)" />
        <polygon points={p1.head} class="path-head" fill="var(--c-value)" />
        <line {...p2.shaft} class="path" stroke="var(--c-second)" />
        <polygon points={p2.head} class="path-head" fill="var(--c-second)" />
        <circle cx={o.x} cy={o.y} r="4" fill="var(--text)" />
        <circle cx={T.x} cy={T.y} r="5" fill="var(--text)" />
        <!-- the target: a ring with a cross, so it is not only a colour -->
        <circle cx={G.x} cy={G.y} r="9" fill="none" stroke={hit ? 'var(--c-good)' : 'var(--c-bad)'} stroke-width="3" />
        <path d={`M${G.x - 5},${G.y} H${G.x + 5} M${G.x},${G.y - 5} V${G.y + 5}`} stroke={hit ? 'var(--c-good)' : 'var(--c-bad)'} stroke-width="2" />

        {#each placeLabels([
          { text: 'a', x: A.x, y: A.y, ang: dir(o, A), size: 18 },
          { text: 'b', x: B.x, y: B.y, ang: dir(o, B), size: 18 },
          { text: 'target', x: G.x, y: G.y, ang: dir(o, G), size: 14 },
        ], s, tickRects(s, [-R, R], [-R, R])) as l, i (i)}
          <text class={`lbl l${i}`} x={l.x} y={l.y} text-anchor="middle"
            fill={i === 0 ? 'var(--c-value)' : i === 1 ? 'var(--c-second)' : 'var(--text)'}>{l.text}</text>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="sliders">
    <Slider label="c (scales a)" bind:value={c} min={-2.5} max={2.5} step={0.5} />
    <Slider label="d (scales b)" bind:value={d} min={-2.5} max={2.5} step={0.5} />
  </div>

  <div class="readouts two">
    <div class="full"><span class="c-value"><b>a</b></span> = (2, 1), <span class="c-second"><b>b</b></span> = (−1, 2), target = ({fmt(target.x)}, {fmt(target.y)})</div>
    <div data-testid="rt-e1">entry 1: {term(c)}×2 + {term(d)}×(−1) = {fmt(tip.x)}</div>
    <div data-testid="rt-e2">entry 2: {term(c)}×1 + {term(d)}×2 = {fmt(tip.y)}</div>
    <div class="full" data-testid="rt-miss">target − you = ({fmt(miss.x)}, {fmt(miss.y)})</div>
  </div>
  <p class={`status ${hit ? 'good' : ''}`} data-testid="rt-status" aria-live="polite">
    {#if hit}Hit! {fmt(c)}<b>a</b> + {fmt(d)}<b>b</b> = ({fmt(tip.x)}, {fmt(tip.y)}). That is the target.{:else}Not there yet. The dashed line shows what is still missing.{/if}
  </p>

  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="rt-next" onclick={next}>Next target</button>
    <button class="btn btn-small" type="button" data-testid="rt-reveal" onclick={reveal}>Show a solution</button>
  </div>
</div>

<style>
  .square { max-width: 500px; margin: 0 auto; }
  .thin { stroke-width: 2.25; stroke-linecap: round; }
  .path { stroke-width: 5; stroke-linecap: round; opacity: 0.45; }
  .path-head { opacity: 0.45; }
  .miss { stroke: var(--text-muted); stroke-width: 2; stroke-dasharray: 5 4; }
  .lbl { font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; }
  .l0, .l1 { font-size: 18px; }
  .l2 { font-size: 14px; font-weight: 700; }
  .sliders { display: grid; grid-template-columns: 1fr; gap: 0.2rem 1.25rem; margin-top: 0.6rem; }
  @media (min-width: 40rem) { .sliders { grid-template-columns: 1fr 1fr; } }
</style>
