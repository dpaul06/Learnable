<script lang="ts">
  // P1.E5: the "Venn diagram of entropies" for two yes/no variables, drawn as aligned bars so that every length is exactly
  // proportional to the number of bits (two circles cannot have areas that match all three of H(X), H(Y) and H(X, Y)).
  // Pick a joint table (presets, a flip slider for a noisy copy, or four cell sliders) and read H(X), H(Y), H(X | Y),
  // H(Y | X), H(X, Y) and the mutual information I(X; Y).
  import Slider from '../kit/Slider.svelte';
  import { PRESETS, noisyCopy, setCell, sameCells, stats, fmtB, EPS, type Cells } from './entropyVennMath';

  let cells = $state<Cells>([0.45, 0.05, 0.45, 0.05]);
  let flip = $state(0.1);
  let mode = $state<string>('independent');

  const s = $derived(stats(cells));
  const CELLNAMES = ['X=0, Y=0', 'X=0, Y=1', 'X=1, Y=0', 'X=1, Y=1'];

  function choose(key: string) {
    const pr = PRESETS.find((x) => x.key === key)!;
    mode = key;
    cells = key === 'noisy' ? noisyCopy(flip) : [...pr.cells];
  }
  function setFlip(v: number) {
    flip = Math.min(1, Math.max(0, Math.round(v * 100) / 100));
    mode = 'noisy';
    cells = noisyCopy(flip);
  }
  function setOne(i: number, v: number) {
    mode = 'custom';
    cells = setCell(cells, i, Math.round(v * 100) / 100);
  }

  // ---- the bars: a common axis from 0 to 2 bits ----
  const AX = 2;
  const PAD = 8;
  const ROWH = 44;
  const BARH = 22;
  const H = 3 * ROWH + 26;
  let W = $state(320);
  const x = (b: number) => PAD + (b / AX) * Math.max(40, W - 2 * PAD);
  const a = $derived(s.HXgY); // only in X
  const m = $derived(s.I); // shared
  const b = $derived(s.HYgX); // only in Y
  const rows = $derived([
    { key: 'joint', title: `H(X, Y) = ${fmtB(s.HXY)}`, y: 0, segs: [{ k: 'a', from: 0, to: a, t: 'H(X|Y)' }, { k: 'm', from: a, to: a + m, t: 'I' }, { k: 'b', from: a + m, to: a + m + b, t: 'H(Y|X)' }] },
    { key: 'x', title: `H(X) = ${fmtB(s.HX)}`, y: 1, segs: [{ k: 'a', from: 0, to: a, t: 'H(X|Y)' }, { k: 'm', from: a, to: a + m, t: 'I' }] },
    { key: 'y', title: `H(Y) = ${fmtB(s.HY)}`, y: 2, segs: [{ k: 'm', from: a, to: a + m, t: 'I' }, { k: 'b', from: a + m, to: a + m + b, t: 'H(Y|X)' }] },
  ]);
  const wide = (from: number, to: number, t: string) => x(to) - x(from) >= 12 + t.length * 6.4;

  const near = (v: number) => Math.abs(v) < 5e-4;
  const B = (v: number) => `${fmtB(v)} ${fmtB(v) === '1' ? 'bit' : 'bits'}`;
  const status = $derived.by(() => {
    const HX = s.HX, HY = s.HY, I = s.I;
    if (near(HX) || near(HY)) return 'One of the variables is certain, so it has no uncertainty to share. The shared region has length 0, so I(X; Y) = 0.';
    if (near(I)) return 'I(X; Y) = 0: the joint table equals the product of its marginals, so the two variables are independent. Seeing one tells you nothing about the other, and H(X, Y) = H(X) + H(Y).';
    if (near(s.HXgY) && near(s.HYgX)) return `Each variable determines the other, so nothing is left after seeing one: H(X | Y) = H(Y | X) = 0 and I(X; Y) = H(X) = H(Y) = ${B(HX)}.`;
    return `Knowing X removes ${B(I)}, which is ${Math.round((I / HY) * 100)}% of H(Y) = ${fmtB(HY)}. Knowing Y removes the same ${B(I)}, ${Math.round((I / HX) * 100)}% of H(X) = ${fmtB(HX)}. The shared part is the same from both sides.`;
  });
  const maxed = $derived(cells.some((v) => v >= 1 - EPS));
</script>

<div class="widget evenn" data-mode={mode} data-i={String(s.I)} data-hxy={String(s.HXY)}>
  <p class="widget-title">Two variables: what they share, drawn to scale</p>
  <div class="widget-row chips" role="group" aria-label="Presets">
    {#each PRESETS as pr (pr.key)}
      <button type="button" class="btn btn-small" class:active={mode === pr.key} aria-pressed={mode === pr.key} data-testid={`ev-pre-${pr.key}`} onclick={() => choose(pr.key)}>{pr.name}</button>
    {/each}
  </div>
  <div class="widget-controls">
    <Slider label="Flip probability f of a noisy copy of a fair coin" value={flip} min={0} max={1} step={0.01} oninput={setFlip} format={(v) => String(+v.toFixed(2))} />
  </div>

  <table class="joint" data-testid="ev-table">
    <caption>Joint table p(x, y). Totals are the marginals.</caption>
    <thead><tr><th></th><th scope="col">Y=0</th><th scope="col">Y=1</th><th scope="col">p(x)</th></tr></thead>
    <tbody>
      <tr><th scope="row">X=0</th><td>{fmtB(cells[0])}</td><td>{fmtB(cells[1])}</td><td class="tot">{fmtB(s.px[0])}</td></tr>
      <tr><th scope="row">X=1</th><td>{fmtB(cells[2])}</td><td>{fmtB(cells[3])}</td><td class="tot">{fmtB(s.px[1])}</td></tr>
      <tr><th scope="row" class="tot">p(y)</th><td class="tot">{fmtB(s.py[0])}</td><td class="tot">{fmtB(s.py[1])}</td><td class="tot">1</td></tr>
    </tbody>
  </table>

  <div class="chart" bind:clientWidth={W}>
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img"
      aria-label={`Entropies in bits. H(X) = ${fmtB(s.HX)}, H(Y) = ${fmtB(s.HY)}, H(X, Y) = ${fmtB(s.HXY)}, H(X given Y) = ${fmtB(s.HXgY)}, H(Y given X) = ${fmtB(s.HYgX)}, mutual information I(X; Y) = ${fmtB(s.I)}. Three aligned bars share one axis in bits.`}>
      {#each rows as r (r.key)}
        <text class="rt" x={PAD} y={r.y * ROWH + 13}>{r.title}</text>
        <rect class="track" x={x(0)} y={r.y * ROWH + 18} width={x(AX) - x(0)} height={BARH} />
        {#each r.segs as sg (sg.k)}
          {#if sg.to - sg.from > 1e-9}
            <rect class={`seg ${sg.k}`} x={x(sg.from)} y={r.y * ROWH + 18} width={x(sg.to) - x(sg.from)} height={BARH} />
            {#if wide(sg.from, sg.to, sg.t)}
              <text class="st" x={(x(sg.from) + x(sg.to)) / 2} y={r.y * ROWH + 18 + BARH / 2 + 4} text-anchor="middle">{sg.t}</text>
            {/if}
          {/if}
        {/each}
      {/each}
      {#if m > 1e-9}
        <line class="guide" x1={x(a)} x2={x(a)} y1="18" y2={2 * ROWH + 18 + BARH} />
        <line class="guide" x1={x(a + m)} x2={x(a + m)} y1="18" y2={2 * ROWH + 18 + BARH} />
      {/if}
      {#each [0, 0.5, 1, 1.5, 2] as t (t)}
        <line class="tick" x1={x(t)} x2={x(t)} y1={3 * ROWH - 4} y2={3 * ROWH + 1} />
        <text class="at" x={x(t)} y={3 * ROWH + 14} text-anchor={t === 0 ? 'start' : t === AX ? 'end' : 'middle'}>{t}</text>
      {/each}
    </svg>
  </div>
  <p class="legend">Length is in bits (axis 0 to 2). The shared part I(X; Y) sits in the same place in the H(X) bar and the H(Y) bar.</p>
  <ul class="key" aria-label="Colour key">
    <li><span class="sw a"></span> H(X | Y): left in X after seeing Y</li>
    <li><span class="sw m"></span> I(X; Y): shared by X and Y</li>
    <li><span class="sw b"></span> H(Y | X): left in Y after seeing X</li>
  </ul>

  <div class="readouts two" data-testid="ev-readouts">
    <div>H(X) = <b data-testid="ev-hx">{B(s.HX)}</b></div>
    <div>H(Y) = <b data-testid="ev-hy">{B(s.HY)}</b></div>
    <div>H(X | Y) = <b data-testid="ev-hxgy">{B(s.HXgY)}</b></div>
    <div>H(Y | X) = <b data-testid="ev-hygx">{B(s.HYgX)}</b></div>
    <div>H(X, Y) = <b data-testid="ev-hxy">{B(s.HXY)}</b></div>
    <div>I(X; Y) = <b data-testid="ev-i">{B(s.I)}</b> = <b data-testid="ev-inats">{fmtB(s.I * Math.LN2)}</b> nats</div>
    <div class="full" data-testid="ev-sum">I = H(X) + H(Y) − H(X, Y) = {fmtB(s.HX)} + {fmtB(s.HY)} − {fmtB(s.HXY)} = {fmtB(s.HX + s.HY - s.HXY)}</div>
  </div>
  <p class="status" data-testid="ev-status" aria-live="polite">{status}</p>

  <div class="widget-controls two cellsl">
    {#each cells as v, i (i)}
      <Slider label={`p(${CELLNAMES[i]})`} value={v} min={0} max={1} step={0.01} oninput={(val) => setOne(i, val)} format={(val) => String(+val.toFixed(2))} />
    {/each}
  </div>
  <p class="widget-hint">The four sliders edit the joint table: raising one cell rescales the other three so that the table still adds up to 1.{maxed ? ' All the probability is in one cell, so both variables are certain.' : ''} Values are rounded for display.</p>
</div>

<style>
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .chips { margin-top: 0.5rem; }
  .joint { border-collapse: collapse; margin: 0.6rem auto 0.3rem; font-variant-numeric: tabular-nums; font-size: 0.9rem; max-width: 100%; }
  .joint caption { caption-side: top; font-size: 0.82rem; color: var(--text-muted); padding-bottom: 0.25rem; }
  .joint th, .joint td { border: 1px solid var(--border); padding: 0.2rem 0.55rem; text-align: center; font-weight: 600; }
  .joint th { background: var(--bg-sunken); font-weight: 600; }
  .joint td { min-width: 3.2rem; }
  .joint .tot { color: var(--text-muted); }
  .chart { width: 100%; margin-top: 0.4rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .rt { fill: var(--text); font-size: 12.5px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .track { fill: var(--bg-sunken); }
  .seg.a { fill: var(--c-value); }
  .seg.m { fill: var(--c-good); }
  .seg.b { fill: var(--c-second); }
  .st { fill: var(--bg-elev); font-size: 11px; font-weight: 700; }
  .guide { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 3 3; }
  .tick { stroke: var(--text-muted); stroke-width: 1; }
  .at { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .legend { margin: 0.2rem 0.25rem 0.3rem; font-size: 0.82rem; color: var(--text-muted); }
  .key { list-style: none; margin: 0.2rem 0.25rem 0; padding: 0; display: grid; gap: 0.15rem; font-size: 0.85rem; }
  .key li { display: flex; align-items: center; gap: 0.5rem; }
  .sw { display: inline-block; width: 14px; height: 14px; border-radius: 3px; flex: none; }
  .sw.a { background: var(--c-value); }
  .sw.m { background: var(--c-good); }
  .sw.b { background: var(--c-second); }
  .readouts div { overflow-wrap: anywhere; }
  .readouts b { color: var(--c-value); }
</style>
