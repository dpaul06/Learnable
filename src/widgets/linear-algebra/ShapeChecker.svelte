<script lang="ts">
  // P1.B6: the shape rule. A is m x n and B is n' x p. The product AB exists only when n = n'
  // (the inner dimensions), and then it is m x p (the outer dimensions). Also shows BA and the cost.
  import Slider from '../kit/Slider.svelte';

  let m = $state(2);
  let n = $state(3);
  let n2 = $state(3);
  let p = $state(2);
  let swap = $state(false); // show BA instead of AB
  let W = $state(320);

  // Left and right factor, as (rows, columns).
  const L = $derived(swap ? { name: 'B', r: n2, c: p } : { name: 'A', r: m, c: n });
  const Rt = $derived(swap ? { name: 'A', r: m, c: n } : { name: 'B', r: n2, c: p });
  const prodName = $derived(swap ? 'BA' : 'AB');
  const ok = $derived(L.c === Rt.r);
  const otherOk = $derived(Rt.c === L.r); // is the product in the other order defined?
  const mults = $derived(L.r * L.c * Rt.c);

  const status = $derived.by(() => {
    const parts: string[] = [];
    if (ok) {
      parts.push(`${prodName} is defined: the inner dimensions match (${L.c} = ${Rt.r}), so the result has the outer dimensions ${L.r}×${Rt.c}.`);
      if (L.r === 1 && Rt.c === 1) parts.push('A 1×n row times an n×1 column gives a single number: this is the dot product.');
      else if (Rt.c === 1) parts.push('The right factor is one column, so this is a matrix times a vector.');
      else if (L.c === 1) parts.push('The inner dimension is 1, so every entry is a single product (an outer product).');
      parts.push(`It has ${L.r * Rt.c} entr${L.r * Rt.c === 1 ? 'y' : 'ies'}, each a dot product of ${L.c} pair${L.c === 1 ? '' : 's'}, so ${mults} multiply-adds in all (about ${2 * mults} floating-point operations).`);
    } else {
      parts.push(`${prodName} is not defined: ${L.name} has ${L.c} column${L.c === 1 ? '' : 's'} but ${Rt.name} has ${Rt.r} row${Rt.r === 1 ? '' : 's'}. The inner dimensions ${L.c} and ${Rt.r} must be equal.`);
    }
    const other = swap ? 'AB' : 'BA';
    if (otherOk) {
      const sameShape = L.r === Rt.r && L.c === Rt.c; // other order is (Rt.r x L.c); this one is (L.r x Rt.c)
      if (ok && L.r === 1 && L.c === 1 && Rt.c === 1) parts.push(`These are single numbers, and single numbers do commute: ${other} gives the same result.`);
      else if (ok && sameShape) parts.push(`The other order ${other} is also defined and has the same shape, but its values are usually different.`);
      else if (ok) parts.push(`The other order ${other} is also defined, but its shape is ${Rt.r}×${L.c}, not ${L.r}×${Rt.c}, so ${prodName} and ${other} cannot be equal.`);
      else parts.push(`The other order ${other} is defined, with shape ${Rt.r}×${L.c}.`);
    } else if (ok) {
      parts.push(`The other order ${other} is not defined for these sizes, so “${prodName} = ${other}” does not even make sense here.`);
    } else {
      parts.push(`The other order ${other} is not defined either.`);
    }
    return parts.join(' ');
  });

  // Drawing: left | right = result, each as a grid of cells.
  const GAP = 30;
  const u = $derived(Math.max(5, Math.min(22, Math.floor((W - 2 * GAP - 16) / (L.c + Rt.c + Rt.c)))));
  const maxRows = $derived(Math.max(L.r, Rt.r));
  const top = 30;
  const H = $derived(top + maxRows * u + 14);
  const totalW = $derived((L.c + Rt.c + Rt.c) * u + 2 * GAP);
  const x0 = $derived(Math.max(8, (W - totalW) / 2));
  const xl = $derived(x0);
  const xr = $derived(xl + L.c * u + GAP);
  const xc = $derived(xr + Rt.c * u + GAP);
  const lblW = 30;
  const lblX = (cx: number) => Math.min(Math.max(cx, lblW / 2 + 3), W - lblW / 2 - 3);
  const lines = (x: number, r: number, c: number) => {
    const out: { x1: number; y1: number; x2: number; y2: number }[] = [];
    if (u < 8) return out;
    for (let k = 1; k < c; k++) out.push({ x1: x + k * u, y1: top, x2: x + k * u, y2: top + r * u });
    for (let k = 1; k < r; k++) out.push({ x1: x, y1: top + k * u, x2: x + c * u, y2: top + k * u });
    return out;
  };
</script>

<div class="widget sc-widget" data-testid="sc-root">
  <p class="widget-title">Can these two matrices be multiplied?</p>

  <div class="sliders">
    <Slider label="A: rows m" bind:value={m} min={1} max={8} step={1} digits={0} />
    <Slider label="A: columns n" bind:value={n} min={1} max={8} step={1} digits={0} />
    <Slider label="B: rows" bind:value={n2} min={1} max={8} step={1} digits={0} />
    <Slider label="B: columns p" bind:value={p} min={1} max={8} step={1} digits={0} />
  </div>

  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="sc-good" onclick={() => { m = 2; n = 3; n2 = 3; p = 2; }}>2×3 and 3×2</button>
    <button class="btn btn-small" type="button" data-testid="sc-bad" onclick={() => { m = 2; n = 3; n2 = 2; p = 3; }}>2×3 and 2×3</button>
    <button class="btn btn-small" type="button" data-testid="sc-vec" onclick={() => { m = 4; n = 3; n2 = 3; p = 1; }}>matrix times vector</button>
    <button class="btn btn-small" type="button" data-testid="sc-dot" onclick={() => { m = 1; n = 4; n2 = 4; p = 1; }}>row times column</button>
    <label class="chk"><input type="checkbox" bind:checked={swap} data-testid="sc-swap" /> Multiply in the other order (show BA)</label>
  </div>

  <div class="pic" bind:clientWidth={W}>
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" data-testid="sc-svg"
      aria-label={ok ? `${L.name} is ${L.r} by ${L.c} and ${Rt.name} is ${Rt.r} by ${Rt.c}. The product ${prodName} is defined and is ${L.r} by ${Rt.c}.` : `${L.name} is ${L.r} by ${L.c} and ${Rt.name} is ${Rt.r} by ${Rt.c}. The product ${prodName} is not defined because ${L.c} is not equal to ${Rt.r}.`}>
      <!-- left factor -->
      <rect class="box a" x={xl} y={top} width={L.c * u} height={L.r * u} />
      {#each lines(xl, L.r, L.c) as l, k (k)}<line class="cl" {...l} />{/each}
      <!-- right factor -->
      <rect class="box b" x={xr} y={top} width={Rt.c * u} height={Rt.r * u} />
      {#each lines(xr, Rt.r, Rt.c) as l, k (k)}<line class="cl" {...l} />{/each}
      <!-- result -->
      {#if ok}
        <rect class="box c" x={xc} y={top} width={Rt.c * u} height={L.r * u} />
        {#each lines(xc, L.r, Rt.c) as l, k (k)}<line class="cl" {...l} />{/each}
      {:else}
        <rect class="box none" x={xc} y={top} width={Rt.c * u} height={L.r * u} />
        <line class="x" x1={xc} y1={top} x2={xc + Rt.c * u} y2={top + L.r * u} />
        <line class="x" x1={xc} y1={top + L.r * u} x2={xc + Rt.c * u} y2={top} />
      {/if}
      <text class="op" x={xl + L.c * u + GAP / 2} y={top + (maxRows * u) / 2 + 7} text-anchor="middle">×</text>
      <text class="op" x={xr + Rt.c * u + GAP / 2} y={top + (maxRows * u) / 2 + 7} text-anchor="middle">=</text>

      <!-- labels: the inner dimensions are coloured, with a tick or a cross -->
      <text class="lbl" x={lblX(xl + (L.c * u) / 2)} y="20" text-anchor="middle" data-testid="sc-lbl-left">{L.r}×<tspan class={ok ? 'good' : 'bad'}>{L.c}</tspan></text>
      <text class="lbl" x={lblX(xr + (Rt.c * u) / 2)} y="20" text-anchor="middle" data-testid="sc-lbl-right"><tspan class={ok ? 'good' : 'bad'}>{Rt.r}</tspan>×{Rt.c}</text>
      <text class="lbl" x={lblX(xc + (Rt.c * u) / 2)} y="20" text-anchor="middle" data-testid="sc-lbl-result">{ok ? `${L.r}×${Rt.c}` : '?'}</text>
    </svg>
  </div>

  <p class={`status ${ok ? 'good' : 'bad'}`} data-testid="sc-status" aria-live="polite">{status}</p>
  <p class="widget-hint">
    The numbers touching the “×” are the <b>inner</b> dimensions: green when they match, red when they do not. The product takes the <b>outer</b> ones, rows of the left factor and columns of the right factor.
  </p>
</div>

<style>
  .sliders { display: grid; grid-template-columns: 1fr 1fr; gap: 0.2rem 1rem; margin-top: 0.4rem; }
  .pic { width: 100%; margin-top: 0.6rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .box { stroke-width: 2; }
  .box.a { fill: color-mix(in srgb, var(--c-value) 22%, transparent); stroke: var(--c-value); }
  .box.b { fill: color-mix(in srgb, var(--c-second) 22%, transparent); stroke: var(--c-second); }
  .box.c { fill: color-mix(in srgb, var(--text) 14%, transparent); stroke: var(--text); }
  .box.none { fill: none; stroke: var(--c-bad); stroke-dasharray: 4 3; }
  .cl { stroke: var(--bg-elev); stroke-width: 1; opacity: 0.8; }
  .x { stroke: var(--c-bad); stroke-width: 2; stroke-linecap: round; }
  .op { fill: var(--text); font-size: 20px; font-weight: 700; }
  .lbl { fill: var(--text); font-size: 14px; font-weight: 800; font-variant-numeric: tabular-nums; }
  .lbl .good { fill: var(--c-good); }
  .lbl .bad { fill: var(--c-bad); }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
