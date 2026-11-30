<script lang="ts">
  // P1.C3: the chain rule as rates that multiply. x -> u = g(x) -> y = f(u). A nudge of x moves u by about g'(x) times
  // as much, and u moves y by about f'(u) times as much, so y moves by about g'(x) f'(u) times the nudge.
  import Slider from '../kit/Slider.svelte';
  import { clamp } from '../kit/math';
  import { INNER, OUTER, central } from './chainfns';
  import { g } from './numfmt';

  let { initialInner = 'lin', initialOuter = 'sq' }: { initialInner?: string; initialOuter?: string } = $props();

  const uid = Math.random().toString(36).slice(2, 8);
  let gKey = $state(initialInner);
  let fKey = $state(initialOuter);
  let x = $state(1);
  let dx = $state(0.1);
  let mistakes = $state(false);
  let width = $state(330);

  const I = $derived(INNER.find((p) => p.key === gKey)!);
  const O = $derived(OUTER.find((p) => p.key === fKey)!);
  const F = (t: number) => O.f(I.f(t));

  const u = $derived(I.f(x));
  const y = $derived(O.f(u));
  const gp = $derived(I.df(x));
  const fp = $derived(O.df(u));
  const total = $derived(gp * fp);
  const fd = $derived(central(F, x));

  const x2 = $derived(x + dx);
  const u2 = $derived(I.f(x2));
  const y2 = $derived(O.f(u2));
  const du = $derived(u2 - u);
  const dy = $derived(y2 - y);
  const duPred = $derived(gp * dx);
  const dyPred = $derived(total * dx);
  const ratio = $derived(dx === 0 ? NaN : dy / dx);

  // the two classic mistakes
  const wrongInner = $derived(fp); // forgot g'(x)
  const wrongPoint = $derived(O.df(x) * gp); // f' evaluated at x instead of at u = g(x)
  const same = (a: number) => Math.abs(a - total) <= 1e-9 * Math.max(1, Math.abs(total));

  // ----- the three rows: how far x, u and y move, on one common scale -----
  const rows = $derived([
    { id: 'x', head: `x: ${g(x, 4)} → ${g(x2, 4)}`, delta: dx, dname: 'Δx', pred: NaN },
    { id: 'u', head: `u: ${g(u, 4)} → ${g(u2, 4)}`, delta: du, dname: 'Δu', pred: duPred },
    { id: 'y', head: `y: ${g(y, 4)} → ${g(y2, 4)}`, delta: dy, dname: 'Δy', pred: dyPred },
  ]);
  const scaleMax = $derived.by(() => {
    let m = 0;
    for (const r of rows) m = Math.max(m, Math.abs(r.delta), Number.isFinite(r.pred) ? Math.abs(r.pred) : 0);
    return m > 1e-300 ? m : 1;
  });
  const pct = (v: number) => (v / scaleMax) * 46;

  // ----- the plot of y = f(g(x)) with its tangent (slope g' f') and the secant of the nudge -----
  const height = $derived(Math.round(clamp(width * 0.6, 190, 300)));
  const box = $derived({ left: 8, right: width - 8, top: 10, bottom: height - 22 });
  const xa = $derived(x - 1);
  const xb = $derived(x + 1);
  const curve = $derived.by(() => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 120; i++) { const t = xa + (2 * i) / 120; pts.push([t, F(t)]); }
    return pts;
  });
  const yr = $derived.by(() => {
    let lo = Infinity, hi = -Infinity;
    for (const [, v] of curve) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    lo = Math.min(lo, y, y2); hi = Math.max(hi, y, y2);
    if (!(hi - lo > 1e-12)) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.08;
    return [lo - pad, hi + pad] as const;
  });
  const sx = (t: number) => box.left + ((t - xa) / 2) * (box.right - box.left);
  const sy = (v: number) => box.bottom - ((v - yr[0]) / (yr[1] - yr[0])) * (box.bottom - box.top);
  const tangent = $derived.by(() => {
    let a = xa, b = xb;
    const R = yr[1] - yr[0];
    if (Math.abs(total) > 1e-12) {
      const t1 = (yr[0] - R - y) / total, t2 = (yr[1] + R - y) / total;
      a = Math.max(a, x + Math.min(t1, t2));
      b = Math.min(b, x + Math.max(t1, t2));
    }
    return { x1: sx(a), y1: sy(y + total * (a - x)), x2: sx(b), y2: sy(y + total * (b - x)) };
  });
  const cid = `rm-clip-${uid}`;

  // ----- status: depends on every combination of controls -----
  const status = $derived.by(() => {
    if (Math.abs(gp) < 1e-9 || Math.abs(fp) < 1e-9) {
      const which = Math.abs(gp) < 1e-9 ? `the inside rate g′(x) is 0` : `the outside rate f′(u) is 0`;
      return { state: 'blocked', cls: 'bad', text: `A flat spot: ${which}. A small nudge does not pass through this link, so the overall rate is 0 whatever the other rate is.` };
    }
    const small = Math.min(Math.abs(gp), Math.abs(fp));
    if (small < 0.05) {
      const which = Math.abs(gp) <= Math.abs(fp) ? 'inside' : 'outside';
      return { state: 'squash', cls: 'warn', text: `The ${which} link is nearly flat here (rate ${g(Math.abs(gp) <= Math.abs(fp) ? gp : fp, 3)}), so it squashes the nudge and the overall rate ${g(total, 3)} is small.` };
    }
    if (dx === 0) return { state: 'nonudge', cls: '', text: 'The nudge is 0, so there is nothing to compare. Overall rate g′(x) × f′(u) = ' + g(total, 5) + '.' };
    const rel = Math.abs(dy - dyPred) / Math.max(Math.abs(dy), 1e-300);
    if (rel < 0.05) return { state: 'ok', cls: 'good', text: `The product of the two rates, ${g(total, 5)}, predicts Δy to within ${g(rel * 100, 2)}% for this nudge.` };
    return { state: 'big', cls: 'warn', text: `This nudge is large: the line predicts Δy = ${g(dyPred, 4)} but y really moved by ${g(dy, 4)}. The product of rates describes tiny nudges, so shrink Δx.` };
  });

  const num = (v: number) => (v < 0 ? `(${g(v, 5)})` : g(v, 5));
  function reset() { gKey = initialInner; fKey = initialOuter; x = 1; dx = 0.1; mistakes = false; }
</script>

<div class="widget rm-widget" data-inner={gKey} data-outer={fKey} data-state={status.state} data-total={String(total)}>
  <p class="widget-title">Rates multiply: a nudge travels through two functions</p>

  <div class="widget-row" role="group" aria-label="Inside function g">
    <span class="rm-lab">Inside g:</span>
    {#each INNER as p (p.key)}
      <button type="button" class="btn btn-small" class:active={gKey === p.key} aria-pressed={gKey === p.key} data-testid={`rm-g-${p.key}`} onclick={() => (gKey = p.key)}>{p.name}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Outside function f">
    <span class="rm-lab">Outside f:</span>
    {#each OUTER as p (p.key)}
      <button type="button" class="btn btn-small" class:active={fKey === p.key} aria-pressed={fKey === p.key} data-testid={`rm-f-${p.key}`} onclick={() => (fKey = p.key)}>{p.name}</button>
    {/each}
  </div>
  <p class="rm-fn" data-testid="rm-fn">{I.label}, {O.label}</p>

  <div class="widget-controls two">
    <Slider label="Point x" bind:value={x} min={-2} max={2} step={0.05} digits={2} oninput={(v) => (x = +v.toFixed(2))} />
    <Slider label="Nudge Δx" bind:value={dx} min={-0.5} max={0.5} step={0.01} digits={2} oninput={(v) => (dx = +v.toFixed(2))} />
  </div>

  <div class="rm-rows" data-testid="rm-rows">
    {#each rows as r, i (r.id)}
      <div class="rm-row" data-testid={`rm-row-${r.id}`}>
        <div class="rm-head"><span class="c-value">{r.head}</span> <span class="rm-d">{r.dname} = <b>{g(r.delta, 4)}</b></span></div>
        <div class="rm-track" aria-hidden="true">
          <span class="rm-zero"></span>
          <span class="rm-bar" data-testid={`rm-bar-${r.id}`} style={`left:${r.delta >= 0 ? 50 : 50 + pct(r.delta)}%;width:${Math.abs(pct(r.delta))}%`}></span>
          {#if Number.isFinite(r.pred)}<span class="rm-pred" data-testid={`rm-pred-${r.id}`} style={`left:${50 + pct(r.pred)}%`}></span>{/if}
        </div>
      </div>
      {#if i === 0}
        <div class="rm-gear c-grad" data-testid="rm-gear-g">↓ × g′(x) = <b>{g(gp, 5)}</b> <span class="rm-sm">(the inside rate)</span></div>
      {:else if i === 1}
        <div class="rm-gear c-grad" data-testid="rm-gear-f">↓ × f′(u) = <b>{g(fp, 5)}</b> <span class="rm-sm">(the outside rate, at u = {g(u, 4)})</span></div>
      {/if}
    {/each}
  </div>

  <div class="rm-plot" bind:clientWidth={width}>
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" {height} role="img"
      aria-label={`The curve y = f(g(x)) for x from ${g(xa, 3)} to ${g(xb, 3)}, with its tangent of slope ${g(total, 4)} at x = ${g(x, 3)} and the secant for the nudge ${g(dx, 3)}.`}>
      <defs><clipPath id={cid}><rect x={box.left} y={box.top} width={Math.max(0, box.right - box.left)} height={Math.max(0, box.bottom - box.top)} /></clipPath></defs>
      <rect class="frame" x={box.left} y={box.top} width={Math.max(0, box.right - box.left)} height={Math.max(0, box.bottom - box.top)} />
      <g clip-path={`url(#${cid})`}>
        <line class="tangent" data-testid="rm-tangent" x1={tangent.x1} y1={tangent.y1} x2={tangent.x2} y2={tangent.y2} />
        <polyline class="curve" points={curve.map(([t, v]) => `${sx(t)},${sy(v)}`).join(' ')} />
        {#if dx !== 0}
          <line class="secant" x1={sx(x)} y1={sy(y)} x2={sx(x2)} y2={sy(y2)} />
          <line class="leg" x1={sx(x)} y1={sy(y)} x2={sx(x2)} y2={sy(y)} />
          <line class="leg" x1={sx(x2)} y1={sy(y)} x2={sx(x2)} y2={sy(y2)} />
          <circle class="dot2" cx={sx(x2)} cy={sy(y2)} r="5" />
        {/if}
        <circle class="dot" cx={sx(x)} cy={sy(y)} r="6" />
      </g>
      <g class="ticks">
        <text x={box.left + 3} y={height - 6} text-anchor="start">{g(xa, 3)}</text>
        <text x={sx(x)} y={height - 6} text-anchor="middle">x = {g(x, 3)}</text>
        <text x={box.right - 3} y={height - 6} text-anchor="end">{g(xb, 3)}</text>
        <text x={box.left + 4} y={box.top + 13} text-anchor="start">y up to {g(yr[1], 3)}</text>
      </g>
    </svg>
  </div>

  <p class={`status ${status.cls}`} data-testid="rm-status" data-state={status.state} aria-live="polite">{status.text}</p>

  <div class="readouts" data-testid="rm-readouts">
    <div class="c-value" data-testid="rm-values">x = {g(x, 4)}, u = g(x) = {g(u, 6)}, y = f(u) = {g(y, 6)}</div>
    <div class="c-grad" data-testid="rm-rates">g′(x) = {g(gp, 6)}, f′(u) = {g(fp, 6)}</div>
    <div class="c-grad" data-testid="rm-product">rates multiply: {num(gp)} × {num(fp)} = <b>{g(total, 6)}</b></div>
    <div data-testid="rm-fd">central difference of y = f(g(x)) at x (no rule used): <b>{g(fd, 6)}</b></div>
    <div data-testid="rm-nudge">{#if dx === 0}Δx = 0: no nudge{:else}Δx = {g(dx, 4)} gives Δu = {g(du, 5)} and Δy = {g(dy, 5)}, so Δy / Δx = <b>{g(ratio, 5)}</b>{/if}</div>
  </div>

  <div class="widget-row">
    <button type="button" class="btn btn-small" class:active={mistakes} aria-pressed={mistakes} data-testid="rm-mistakes" onclick={() => (mistakes = !mistakes)}>Show the two classic mistakes</button>
    <button type="button" class="btn btn-small" data-testid="rm-reset" onclick={reset}>Reset</button>
  </div>
  {#if mistakes}
    <div class="readouts rm-mist" data-testid="rm-mist">
      <div class="c-bad">Wrong: forgot the inside rate, so f′(u) alone = <b>{g(wrongInner, 6)}</b>{#if same(wrongInner)}{#if Math.abs(total) < 1e-9} (both are 0: the chain is blocked here){:else if Math.abs(gp - 1) < 1e-9} (equal to the true slope here only because g′(x) = 1){:else} (equal to the true slope here by coincidence){/if}{/if}</div>
      <div class="c-bad">Wrong: f′ taken at x, not at u, so f′(x) × g′(x) = <b>{g(wrongPoint, 6)}</b>{#if same(wrongPoint)}{#if Math.abs(total) < 1e-9} (both are 0: the chain is blocked here){:else} (equal to the true slope here by coincidence){/if}{/if}</div>
      <div class="c-good">Right: f′ at u = g(x), times g′(x) = <b>{g(total, 6)}</b>, and the central difference says {g(fd, 6)}</div>
    </div>
  {/if}
  <p class="widget-hint">Each row shows how far one value moves for the nudge, all on the same scale (the blue bar starts at the middle line; right means up). The orange tick is what the rates predict for that row: g′(x) × Δx for u, and g′(x) × f′(u) × Δx for y. The curve is y = f(g(x)); the orange band is its tangent, whose slope is the product of the two rates, and the pink line is the secant for your nudge.</p>
</div>

<style>
  .rm-lab { font-size: 0.85rem; font-weight: 700; min-width: 6.2rem; color: var(--text-muted); }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .rm-fn { margin: 0.4rem 0.25rem 0; font-family: var(--font-mono); font-size: 0.88rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .rm-rows { margin: 0.75rem 0.1rem 0; display: grid; gap: 0.15rem; }
  .rm-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 0.75rem; font-family: var(--font-mono); font-size: 0.85rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .rm-d { color: var(--text-muted); }
  .rm-track { position: relative; height: 24px; margin: 0.15rem 0 0.1rem; background: var(--bg-sunken); border-radius: 4px; overflow: hidden; }
  .rm-zero { position: absolute; left: 50%; top: 0; bottom: 0; width: 1px; background: var(--c-axis); }
  .rm-bar { position: absolute; top: 5px; height: 14px; min-width: 3px; background: var(--c-value); border-radius: 2px; }
  .rm-pred { position: absolute; top: 0; bottom: 0; width: 4px; margin-left: -2px; background: var(--c-grad); border-radius: 1px; }
  .rm-gear { margin: 0.1rem 0 0.2rem 0.6rem; font-family: var(--font-mono); font-size: 0.88rem; overflow-wrap: anywhere; }
  .rm-sm { color: var(--text-muted); font-size: 0.8rem; }
  .rm-plot { width: 100%; max-width: 560px; margin: 0.75rem auto 0; border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; background: var(--bg); }
  svg { display: block; touch-action: pan-y; user-select: none; -webkit-user-select: none; font-family: var(--font-sans); }
  .frame { fill: none; stroke: var(--c-axis); stroke-width: 1; }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .tangent { stroke: var(--c-grad); stroke-width: 6; opacity: 0.55; stroke-linecap: round; }
  .secant { stroke: var(--c-second); stroke-width: 2.5; }
  .leg { stroke: var(--c-second); stroke-width: 1.25; stroke-dasharray: 3 4; opacity: 0.8; }
  .dot { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; }
  .dot2 { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2.5; }
  .ticks text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .rm-mist { margin-top: 0.5rem; }
  .readouts div { overflow-wrap: anywhere; }
</style>
