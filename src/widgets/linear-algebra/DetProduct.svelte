<script lang="ts">
  // P1.B8: det(AB) = det A × det B. Pick two 2x2 maps. AB means "first B, then A". The widget draws the unit
  // square and an "F" at the start, after B (pink) and after AB (blue), and prints how the areas multiply.
  import Plot from '../kit/Plot.svelte';
  import { fmt } from '../kit/math';
  import { placeLabels, tickRects } from './labels';

  type V = { x: number; y: number };
  type M = [number, number, number, number]; // [a, b, c, d] = rows (a b) (c d)
  const c30 = Math.cos(Math.PI / 6);
  const s30 = Math.sin(Math.PI / 6);
  const PRESETS: Record<string, { name: string; m: M }> = {
    lessonA: { name: 'Columns (2, 1) and (−1, 2): det 5', m: [2, -1, 1, 2] },
    lessonB: { name: 'Columns (2, 1) and (0, 3): det 6', m: [2, 0, 1, 3] },
    identity: { name: 'Identity (do nothing)', m: [1, 0, 0, 1] },
    rot30: { name: 'Rotate 30°', m: [c30, -s30, s30, c30] },
    shear: { name: 'Shear (x + y, y)', m: [1, 1, 0, 1] },
    scale: { name: 'Scale x by 2, y by 0.5', m: [2, 0, 0, 0.5] },
    stretch: { name: 'Stretch x by 3', m: [3, 0, 0, 1] },
    double: { name: 'Double everything', m: [2, 0, 0, 2] },
    reflect: { name: 'Mirror in the y-axis', m: [-1, 0, 0, 1] },
    project: { name: 'Project onto the x-axis', m: [1, 0, 0, 0] },
  };
  const KEYS = Object.keys(PRESETS);

  let kb = $state('lessonB'); // B: applied first
  let ka = $state('lessonA'); // A: applied second

  const mul = (P: M, Q: M): M => [
    P[0] * Q[0] + P[1] * Q[2], P[0] * Q[1] + P[1] * Q[3],
    P[2] * Q[0] + P[3] * Q[2], P[2] * Q[1] + P[3] * Q[3],
  ];
  const apply = (T: M, v: V): V => ({ x: T[0] * v.x + T[1] * v.y, y: T[2] * v.x + T[3] * v.y });
  const det = (T: M) => {
    const r = T[0] * T[3] - T[1] * T[2];
    return Math.abs(r) <= 1e-9 * (T[0] * T[0] + T[1] * T[1] + T[2] * T[2] + T[3] * T[3]) ? 0 : r;
  };
  const g = (v: number) => (v === 0 ? '0' : String(+v.toPrecision(4)).replace('-', '−'));

  const A = $derived(PRESETS[ka].m);
  const B = $derived(PRESETS[kb].m);
  const AB = $derived(mul(A, B)); // first B, then A
  const dA = $derived(det(A));
  const dB = $derived(det(B));
  const dAB = $derived(det(AB));

  const status = $derived.by(() => {
    if (dA === 0 && dB === 0) return 'Both maps squash the plane. AB squashes it too, so det(AB) = 0, and the product 0 × 0 = 0 agrees.';
    if (dA === 0 || dB === 0) return `${dB === 0 ? 'B squashes the plane flat, so whatever A does next starts from a flat shape' : 'A squashes whatever B produced onto a line'}: det(AB) = 0, which is what the product ${g(dA)} × ${g(dB)} gives.`;
    const flips = (dA < 0 ? 1 : 0) + (dB < 0 ? 1 : 0);
    const areas = `B multiplies areas by ${g(Math.abs(dB))} and then A multiplies them by ${g(Math.abs(dA))}, so AB multiplies them by ${g(Math.abs(dA))} × ${g(Math.abs(dB))} = ${g(Math.abs(dA * dB))}.`;
    if (flips === 0) return `${areas} Neither map flips the plane, so AB does not flip it either (det positive).`;
    if (flips === 1) return `${areas} Exactly one map flips the plane, so AB flips it (det negative).`;
    return `${areas} Both maps flip the plane, and two flips cancel, so AB does not flip it (det positive).`;
  });

  const F: V[] = [
    { x: 0.15, y: 0 }, { x: 0.35, y: 0 }, { x: 0.35, y: 0.4 }, { x: 0.65, y: 0.4 }, { x: 0.65, y: 0.55 },
    { x: 0.35, y: 0.55 }, { x: 0.35, y: 0.8 }, { x: 0.8, y: 0.8 }, { x: 0.8, y: 1 }, { x: 0.15, y: 1 },
  ];
  const SQ: V[] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

  const STEPS = [2.5, 3.5, 5, 7, 10, 14];
  const R = $derived.by(() => {
    const pts = [B, AB].flatMap((T) => SQ.map((c) => apply(T, c)));
    const mx = Math.max(...pts.flatMap((v) => [Math.abs(v.x), Math.abs(v.y)]), 1);
    return STEPS.find((L) => mx + 0.5 <= L) ?? STEPS[STEPS.length - 1];
  });

  const entryText = (T: M) => T.map((v) => fmt(v, 3));
</script>

<div class="widget dp-widget">
  <p class="widget-title">Two maps in a row: how do the areas combine?</p>

  <div class="pickers">
    <label class="pick"><span><b>B</b>, applied first</span>
      <select bind:value={kb} data-testid="dp-b">{#each KEYS as k (k)}<option value={k}>{PRESETS[k].name}</option>{/each}</select>
    </label>
    <label class="pick"><span><b>A</b>, applied second</span>
      <select bind:value={ka} data-testid="dp-a">{#each KEYS as k (k)}<option value={k}>{PRESETS[k].name}</option>{/each}</select>
    </label>
  </div>
  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="dp-swap" onclick={() => { const t = ka; ka = kb; kb = t; }}>Swap A and B</button>
  </div>

  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={460} axesAtZero grid={false} pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`The unit square and an F. After B (pink) its area is ${g(Math.abs(dB))}. After B and then A (blue) its area is ${g(Math.abs(dAB))}.`}>
      {#snippet children(s)}
        {@const P = (v: V) => ({ x: s.sx(v.x), y: s.sy(v.y) })}
        {@const poly = (T: M, pts: V[]) => pts.map((p) => `${P(apply(T, p)).x},${P(apply(T, p)).y}`).join(' ')}
        {@const I = [1, 0, 0, 1] as M}
        <g class="orig">
          {#each [-8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].filter((k) => Math.abs(k) < R) as k (k)}
            <line x1={s.sx(k)} x2={s.sx(k)} y1={s.box.top} y2={s.box.bottom} />
            <line y1={s.sy(k)} y2={s.sy(k)} x1={s.box.left} x2={s.box.right} />
          {/each}
        </g>
        <polygon points={poly(I, SQ)} class="sq-orig" />
        <polygon points={poly(I, F)} class="f-orig" />
        <polygon points={poly(AB, SQ)} class="sq ab" data-testid="dp-sq-ab" />
        <polygon points={poly(B, SQ)} class="sq b" data-testid="dp-sq-b" />
        <polygon points={poly(AB, F)} class="f ab" data-testid="dp-f-ab" />
        <polygon points={poly(B, F)} class="f b" data-testid="dp-f-b" />
        {@const o = P({ x: 0, y: 0 })}
        {@const corner = { x: 1, y: 1 }}
        {@const pB = P(apply(B, corner))}
        {@const pAB = P(apply(AB, corner))}
        {@const ang = (p: V) => (Math.hypot(p.x - o.x, p.y - o.y) < 1 ? -Math.PI / 4 : Math.atan2(p.y - o.y, p.x - o.x))}
        {@const hull = (T: M) => {
          const q = SQ.map((p) => P(apply(T, p)));
          return { l: Math.min(...q.map((z) => z.x)), r: Math.max(...q.map((z) => z.x)), t: Math.min(...q.map((z) => z.y)), b: Math.max(...q.map((z) => z.y)) };
        }}
        {#each placeLabels([
          { text: 'after AB', x: pAB.x, y: pAB.y, ang: ang(pAB), size: 16 },
          { text: 'after B', x: pB.x, y: pB.y, ang: ang(pB), size: 16 },
        ], s, [...tickRects(s, [-R, R], [-R, R]), { l: o.x - 11, r: o.x + 11, t: o.y - 11, b: o.y + 11 }], [hull(AB), hull(B), hull(I)]) as l, i (i)}
          <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
          <text class={`lbl l${i}`} x={l.x} y={l.y} text-anchor="middle" fill={i === 0 ? 'var(--c-value)' : 'var(--c-second)'} data-testid={`dp-label-${i}`}>{l.text}</text>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="mats" data-testid="dp-mats">
    {#each [['B', B, ''], ['A', A, ''], ['AB', AB, 'c-value']] as [nm, T, cls] (nm)}
      {@const e = entryText(T as M)}
      <div class="m" data-testid={`dp-m-${nm}`}>
        <span class={`nm ${cls}`}><b>{nm}</b> =</span>
        <span class="brk"><span>{e[0]}</span><span>{e[1]}</span><span>{e[2]}</span><span>{e[3]}</span></span>
      </div>
    {/each}
  </div>
  <div class="readouts">
    <div class="full" data-testid="dp-detB">det <b>B</b> = {g(dB)}: <span class="c-second">area after B = {g(Math.abs(dB))}</span></div>
    <div class="full" data-testid="dp-detA">det <b>A</b> = {g(dA)}</div>
    <div class="full" data-testid="dp-product">det <b>A</b> × det <b>B</b> = {g(dA)} × {g(dB)} = <strong>{g(dA * dB)}</strong></div>
    <div class="full" data-testid="dp-detAB">det(<b>AB</b>) from the entries of AB = <strong>{g(dAB)}</strong>: <span class="c-value">area after AB = {g(Math.abs(dAB))}</span></div>
  </div>
  <p class="status" data-testid="dp-status" aria-live="polite">{status}</p>
  <p class="widget-hint">The grey outline is the starting unit square and “F”. The <span class="c-second">pink</span> shape is where B alone puts them (halfway), the <span class="c-value">blue</span> shape is where B and then A put them. The last two numbers are always equal. Entries are shown rounded to 3 decimals.</p>
</div>

<style>
  .square { max-width: 460px; margin: 0.6rem auto 0; }
  .pickers { display: grid; grid-template-columns: 1fr; gap: 0.5rem; margin-top: 0.3rem; }
  @media (min-width: 40rem) { .pickers { grid-template-columns: 1fr 1fr; } }
  .pick { display: grid; gap: 0.2rem; font-size: 0.9rem; font-weight: 600; min-width: 0; }
  .pick select { min-height: 44px; font: inherit; font-weight: 500; padding: 0.3rem 0.5rem; border-radius: var(--radius-sm); border: 1.5px solid var(--border); background: var(--bg-elev); color: var(--text); max-width: 100%; }
  .orig line { stroke: var(--c-grid); stroke-width: 1; }
  .sq-orig { fill: none; stroke: var(--c-neutral); stroke-width: 1.5; stroke-dasharray: 4 3; }
  .f-orig { fill: none; stroke: var(--c-neutral); stroke-width: 1.5; }
  .sq { stroke-width: 1.5; stroke-linejoin: round; }
  .sq.ab { fill: var(--c-value); fill-opacity: 0.28; stroke: var(--c-value); }
  .sq.b { fill: var(--c-second); fill-opacity: 0.28; stroke: var(--c-second); }
  .f { stroke-width: 1.2; stroke-linejoin: round; fill-opacity: 0.6; }
  .f.ab { fill: var(--c-value); stroke: var(--c-value); }
  .f.b { fill: var(--c-second); stroke: var(--c-second); }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.8; pointer-events: none; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; font-size: 14px; word-spacing: 0.25em; }
  .mats { display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); gap: 0.6rem 1rem; margin: 0.7rem 0.25rem 0; }
  .m { display: flex; align-items: center; gap: 0.5rem; }
  .brk { display: inline-grid; grid-template-columns: repeat(2, minmax(1.8rem, auto)); gap: 0.1rem 0.5rem; padding: 0.2rem 0.5rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
  .c-value { color: var(--c-value); }
  .c-second { color: var(--c-second); }
</style>
