<script lang="ts">
  // P1.B6: matrix multiplication is composition. Pick two 2x2 maps. AB means "first B, then A".
  // The widget draws an "F" after AB (blue) and after BA (pink), so you can see when the order matters.
  import Plot from '../kit/Plot.svelte';
  import { fmt } from '../kit/math';
  import { placeLabels, tickRects } from './labels';

  type V = { x: number; y: number };
  type M = [number, number, number, number]; // [a, b, c, d] = rows (a b) (c d)
  const c30 = Math.cos(Math.PI / 6);
  const s30 = Math.sin(Math.PI / 6);
  const PRESETS: Record<string, { name: string; m: M; tags: string[] }> = {
    identity: { name: 'Identity (do nothing)', m: [1, 0, 0, 1], tags: ['identity', 'rotation', 'diagonal', 'uniform'] },
    rot90: { name: 'Rotate 90°', m: [0, -1, 1, 0], tags: ['rotation'] },
    rot30: { name: 'Rotate 30°', m: [c30, -s30, s30, c30], tags: ['rotation'] },
    shear: { name: 'Shear (x + y, y)', m: [1, 1, 0, 1], tags: [] },
    scale: { name: 'Scale x by 2, y by 0.5', m: [2, 0, 0, 0.5], tags: ['diagonal'] },
    double: { name: 'Double everything', m: [2, 0, 0, 2], tags: ['diagonal', 'uniform'] },
    reflect: { name: 'Mirror in the y-axis', m: [-1, 0, 0, 1], tags: ['diagonal'] },
    project: { name: 'Project onto the x-axis', m: [1, 0, 0, 0], tags: ['diagonal'] },
  };
  const KEYS = Object.keys(PRESETS);

  let kb = $state('rot90'); // B: applied first
  let ka = $state('shear'); // A: applied second
  let showHalf = $state(false);

  const mul = (P: M, Q: M): M => [
    P[0] * Q[0] + P[1] * Q[2], P[0] * Q[1] + P[1] * Q[3],
    P[2] * Q[0] + P[3] * Q[2], P[2] * Q[1] + P[3] * Q[3],
  ];
  const apply = (T: M, v: V): V => ({ x: T[0] * v.x + T[1] * v.y, y: T[2] * v.x + T[3] * v.y });

  const A = $derived(PRESETS[ka].m);
  const B = $derived(PRESETS[kb].m);
  const AB = $derived(mul(A, B)); // first B, then A
  const BA = $derived(mul(B, A)); // first A, then B
  const same = $derived(AB.every((v, i) => Math.abs(v - BA[i]) < 1e-9));

  const status = $derived.by(() => {
    if (!same) return 'AB and BA are different matrices, so the order matters: doing B first and then A (blue F) ends in a different place from doing A first and then B (pink F).';
    const ta = PRESETS[ka].tags;
    const tb = PRESETS[kb].tags;
    const head = 'AB and BA are the same matrix here, so the blue and pink F shapes sit exactly on top of each other. ';
    if (ka === 'identity' || kb === 'identity') return head + 'One of the maps is the identity, which does nothing, so the order cannot matter.';
    if (ka === kb) return head + 'A and B are the same map, so there is no order to mix up.';
    if (ta.includes('rotation') && tb.includes('rotation')) return head + 'Both are rotations about the origin: turning by one angle and then another gives the same total turn in either order.';
    if (ta.includes('uniform') || tb.includes('uniform')) return head + 'Scaling both axes by the same number commutes with every matrix.';
    if (ta.includes('diagonal') && tb.includes('diagonal')) return head + 'Both matrices are diagonal (they only stretch, flip or flatten along the axes), and diagonal matrices commute.';
    return head + 'This pair happens to commute.';
  });

  const F: V[] = [
    { x: 0.15, y: 0 }, { x: 0.35, y: 0 }, { x: 0.35, y: 0.4 }, { x: 0.65, y: 0.4 }, { x: 0.65, y: 0.55 },
    { x: 0.35, y: 0.55 }, { x: 0.35, y: 0.8 }, { x: 0.8, y: 0.8 }, { x: 0.8, y: 1 }, { x: 0.15, y: 1 },
  ];
  const CORNERS: V[] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

  const STEPS = [2.5, 3.5, 5, 7];
  const R = $derived.by(() => {
    const mats: M[] = [AB, BA, A, B];
    const pts = mats.flatMap((T) => CORNERS.map((c) => apply(T, c)));
    const mx = Math.max(...pts.flatMap((v) => [Math.abs(v.x), Math.abs(v.y)]), 1);
    return STEPS.find((L) => mx + 0.5 <= L) ?? STEPS[STEPS.length - 1];
  });

  const entryText = (T: M) => T.map((v) => fmt(v, 3));
</script>

<div class="widget cm-widget" data-testid="cm-root">
  <p class="widget-title">Two maps in a row: does the order matter?</p>

  <div class="pickers">
    <label class="pick"><span><b>B</b>, applied first</span>
      <select bind:value={kb} data-testid="cm-b">{#each KEYS as k (k)}<option value={k}>{PRESETS[k].name}</option>{/each}</select>
    </label>
    <label class="pick"><span><b>A</b>, applied second</span>
      <select bind:value={ka} data-testid="cm-a">{#each KEYS as k (k)}<option value={k}>{PRESETS[k].name}</option>{/each}</select>
    </label>
  </div>
  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="cm-swap" onclick={() => { const t = ka; ka = kb; kb = t; }}>Swap A and B</button>
    <label class="chk"><input type="checkbox" bind:checked={showHalf} data-testid="cm-half" /> Show the halfway step (dashed)</label>
  </div>

  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={460} axesAtZero grid={false} pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`An F shape. After AB (first B, then A) it is drawn in blue; after BA (first A, then B) in pink. ${same ? 'The two results are the same.' : 'The two results are different.'}`}>
      {#snippet children(s)}
        {@const P = (v: V) => ({ x: s.sx(v.x), y: s.sy(v.y) })}
        {@const poly = (T: M, pts: V[] = F) => pts.map((p) => `${P(apply(T, p)).x},${P(apply(T, p)).y}`).join(' ')}
        {@const I = [1, 0, 0, 1] as M}
        <g class="orig">
          {#each [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].filter((k) => Math.abs(k) < R) as k (k)}
            <line x1={s.sx(k)} x2={s.sx(k)} y1={s.box.top} y2={s.box.bottom} />
            <line y1={s.sy(k)} y2={s.sy(k)} x1={s.box.left} x2={s.box.right} />
          {/each}
        </g>
        <polygon points={poly(I)} class="f-orig" />
        {#if showHalf}
          <polygon points={poly(B)} class="half b" data-testid="cm-half-b" />
          <polygon points={poly(A)} class="half a" data-testid="cm-half-a" />
        {/if}
        <polygon points={poly(BA)} class="f ba" data-testid="cm-f-ba" />
        <polygon points={poly(AB)} class="f ab" data-testid="cm-f-ab" />
        {@const mid = { x: 0.5, y: 0.5 }}
        {@const pAB = P(apply(AB, mid))}
        {@const pBA = P(apply(BA, mid))}
        {@const o = P({ x: 0, y: 0 })}
        {@const ang = (p: { x: number; y: number }) => (Math.hypot(p.x - o.x, p.y - o.y) < 1 ? -Math.PI / 4 : Math.atan2(p.y - o.y, p.x - o.x))}
        {@const hull = (T: M) => {
          const q = F.map((p) => P(apply(T, p)));
          return { l: Math.min(...q.map((z) => z.x)), r: Math.max(...q.map((z) => z.x)), t: Math.min(...q.map((z) => z.y)), b: Math.max(...q.map((z) => z.y)) };
        }}
        {#each placeLabels([
          { text: 'AB', x: pAB.x, y: pAB.y, ang: ang(pAB), size: 19 },
          { text: 'BA', x: pBA.x, y: pBA.y, ang: ang(pBA), size: 19 },
        ], s, [...tickRects(s, [-R, R], [-R, R]), { l: o.x - 11, r: o.x + 11, t: o.y - 11, b: o.y + 11 }], [hull(AB), hull(BA), hull(I)]) as l, i (i)}
          <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
          <text class={`lbl l${i}`} x={l.x} y={l.y} text-anchor="middle" fill={i === 0 ? 'var(--c-value)' : 'var(--c-second)'} data-testid={`cm-label-${i}`}>{l.text}</text>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="mats" data-testid="cm-mats">
    {#each [['B', B, ''], ['A', A, ''], ['AB', AB, 'c-value'], ['BA', BA, 'c-second']] as [nm, T, cls] (nm)}
      {@const e = entryText(T as M)}
      <div class="m" data-testid={`cm-m-${nm}`}>
        <span class={`nm ${cls}`}><b>{nm}</b> =</span>
        <span class="brk"><span>{e[0]}</span><span>{e[1]}</span><span>{e[2]}</span><span>{e[3]}</span></span>
      </div>
    {/each}
  </div>
  <p class="status" data-testid="cm-status" aria-live="polite">{status}</p>
  <p class="widget-hint">
    The grey outline is the starting “F”. <b>AB</b> means <b>B first, then A</b>: the <span class="c-value">blue</span> F. <b>BA</b> means A first, then B: the <span class="c-second">pink</span> F. The matrix AB is computed by multiplying the matrices, and it does in one step what the two maps do in two.
  </p>
</div>

<style>
  .square { max-width: 460px; margin: 0.6rem auto 0; }
  .pickers { display: grid; grid-template-columns: 1fr; gap: 0.5rem; margin-top: 0.3rem; }
  @media (min-width: 40rem) { .pickers { grid-template-columns: 1fr 1fr; } }
  .pick { display: grid; gap: 0.2rem; font-size: 0.9rem; font-weight: 600; min-width: 0; }
  .pick select { min-height: 44px; font: inherit; font-weight: 500; padding: 0.3rem 0.5rem; border-radius: var(--radius-sm); border: 1.5px solid var(--border); background: var(--bg-elev); color: var(--text); max-width: 100%; }
  .orig line { stroke: var(--c-grid); stroke-width: 1; }
  .f-orig { fill: none; stroke: var(--c-neutral); stroke-width: 1.5; }
  .f { stroke-width: 1.5; stroke-linejoin: round; }
  .f.ab { fill: var(--c-value); fill-opacity: 0.45; stroke: var(--c-value); }
  .f.ba { fill: var(--c-second); fill-opacity: 0.35; stroke: var(--c-second); }
  .half { fill: none; stroke-width: 1.5; stroke-dasharray: 4 3; }
  .half.b { stroke: var(--c-value); }
  .half.a { stroke: var(--c-second); }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.8; pointer-events: none; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; font-size: 15px; }
  .mats { display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); gap: 0.6rem 1rem; margin: 0.7rem 0.25rem 0; }
  .m { display: flex; align-items: center; gap: 0.5rem; }
  .brk { display: inline-grid; grid-template-columns: repeat(2, minmax(1.8rem, auto)); gap: 0.1rem 0.5rem; padding: 0.2rem 0.5rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
  .c-value { color: var(--c-value); }
  .c-second { color: var(--c-second); }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
