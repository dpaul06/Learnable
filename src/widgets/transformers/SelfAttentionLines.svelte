<script lang="ts">
  // P7.2 signature widget: pick a word of a sentence; lines go to every word (itself included), thick = large weight.
  // The weights are COMPUTED here from hand-made 2-number vectors (selfattnFns.ts): scores = dot products, weights =
  // softmax, new vector = weighted average. Nothing is trained: the vectors are invented for the lesson.
  import { PRESETS, vectorsOf, attendRow, type Vec } from './selfattnFns';
  import { fmt } from '../kit/math';

  let pi = $state(0);
  let sel = $state(5);
  let wordBtns: HTMLButtonElement[] = $state([]);

  const preset = $derived(PRESETS[pi]);
  const words = $derived(preset.words);
  const n = $derived(words.length);
  const X = $derived(vectorsOf(words));
  const res = $derived(attendRow(X, sel));
  const total = $derived(res.weights.reduce((a, b) => a + b, 0));
  const top = $derived(res.weights.reduce((b, w, j) => (w > res.weights[b] ? j : b), 0));

  function choosePreset(k: number) {
    pi = k;
    const w = PRESETS[k].words;
    sel = w.indexOf('bank');
  }
  function onKey(e: KeyboardEvent) {
    let to = sel;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = Math.min(n - 1, sel + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = Math.max(0, sel - 1);
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = n - 1;
    else return;
    e.preventDefault();
    sel = to;
    wordBtns[to]?.focus();
  }

  // strip geometry: n equal columns of 60 units, so the svg lines up with the n equal button columns above it
  const COL = 60;
  const cx = (i: number) => COL * (i + 0.5);
  const arc = (j: number) => {
    const x0 = cx(sel), x1 = cx(j);
    const depth = Math.min(62, 14 + Math.abs(x1 - x0) * 0.32);
    return `M${x0} 2 Q${(x0 + x1) / 2} ${2 + depth * 2} ${x1} 2`;
  };
  const SH = 78;

  // plot geometry: data x from -0.5 to 2.5, y from -0.5 to 2.4, 100 units per data unit
  const PW = 300, PH = 290;
  const px = (v: number) => (v + 0.5) * 100;
  const py = (v: number) => (2.4 - v) * 100;
  const radius = (w: number) => 3.5 + 11 * Math.sqrt(w);
  const ticks = [0, 1, 2];

  // label placement: to the right of a dot, except when that would run off the plot
  function labelPos(v: Vec, r: number, len: number) {
    const x = px(v[0]);
    const right = x + r + 3 + len * 6.6 <= PW - 2;
    return right ? { x: x + r + 3, y: py(v[1]) + 4, anchor: 'start' } : { x: x - r - 3, y: py(v[1]) + 4, anchor: 'end' };
  }
  // the label of the new vector: try several places around the diamond and keep the first that hits no word label,
  // no dot and stays inside the plot (box sizes are estimates from the text length)
  type Box = { x0: number; y0: number; x1: number; y1: number };
  const hit = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const outLabel = $derived.by(() => {
    const t = `new ${words[sel]}`;
    const w = t.length * 6.6;
    const ox = px(res.out[0]), oy = py(res.out[1]);
    const obstacles: Box[] = [];
    X.forEach((v, j) => {
      const r = radius(res.weights[j]);
      const lp = labelPos(v, r, words[j].length);
      const lw = words[j].length * 6.6;
      const x0 = lp.anchor === 'start' ? lp.x : lp.x - lw;
      obstacles.push({ x0, y0: lp.y - 10, x1: x0 + lw, y1: lp.y + 3 });
      obstacles.push({ x0: px(v[0]) - r, y0: py(v[1]) - r, x1: px(v[0]) + r, y1: py(v[1]) + r });
    });
    const cands: { x: number; y: number; anchor: string; d: number }[] = [];
    for (let dy = -80; dy <= 80; dy += 6) {
      for (const dx of [11, 40, 70]) {
        cands.push({ x: ox + dx, y: oy + dy, anchor: 'start', d: Math.hypot(dx, dy) });
        cands.push({ x: ox - dx, y: oy + dy, anchor: 'end', d: Math.hypot(dx, dy) });
      }
    }
    cands.sort((p, q) => p.d - q.d);
    for (const c of cands) {
      const x0 = c.anchor === 'start' ? c.x : c.x - w;
      const box = { x0, y0: c.y - 10, x1: x0 + w, y1: c.y + 3 };
      if (box.x0 < 2 || box.x1 > PW - 2 || box.y0 < 2 || box.y1 > PH - 2) continue;
      if (obstacles.some((o) => hit(box, o))) continue;
      return { t, x: c.x, y: c.y, anchor: c.anchor };
    }
    return { t, x: ox + 11, y: oy - 12, anchor: 'start' };
  });
</script>

<div class="widget sal" data-testid="sal-root" data-preset={preset.id} data-sel={sel} data-word={words[sel]} data-top={top}
  data-out={`${res.out[0].toFixed(3)},${res.out[1].toFixed(3)}`} data-weights={res.weights.map((w) => w.toFixed(3)).join(',')}>
  <div class="widget-row" role="group" aria-label="Choose a sentence">
    {#each PRESETS as p, k (p.id)}
      <button type="button" class="btn btn-small" data-testid={`sal-preset-${p.id}`} aria-pressed={pi === k} onclick={() => choosePreset(k)}>{p.label}</button>
    {/each}
  </div>

  <p class="sal-title">Tap a word (or use the arrow keys) to see how it reads the sentence</p>
  <div class="sal-words" role="group" aria-label="Words of the sentence" style={`grid-template-columns: repeat(${n}, 1fr)`} onkeydown={onKey}>
    {#each words as w, i (i)}
      <button type="button" class="sal-word" class:on={i === sel} data-testid={`sal-word-${i}`} aria-pressed={i === sel} bind:this={wordBtns[i]} onclick={() => { sel = i; }}>{w}</button>
    {/each}
  </div>
  <svg viewBox={`0 0 ${COL * n} ${SH}`} class="sal-strip" role="img" data-testid="sal-strip"
    aria-label={`Lines from the word ${words[sel]} to every word of the sentence, itself included. The thicker the line, the larger the weight. The largest weight, ${fmt(res.weights[top], 2)}, is on ${words[top]}.`}>
    {#each words as _, j (j)}
      {#if j === sel}
        <circle class="line self" cx={cx(j)} cy="14" r="11" style={`stroke-width:${1.5 + 8 * res.weights[j]}px;stroke-opacity:${0.4 + 0.6 * res.weights[j]}`} />
      {:else}
        <path class="line" d={arc(j)} style={`stroke-width:${1.5 + 8 * res.weights[j]}px;stroke-opacity:${0.4 + 0.6 * res.weights[j]}`} />
      {/if}
    {/each}
  </svg>
  <div class="sal-nums" style={`grid-template-columns: repeat(${n}, 1fr)`} aria-hidden="true">
    {#each res.weights as w, j (j)}<span class:on={j === sel} class:big={j === top}>{w.toFixed(2)}</span>{/each}
  </div>

  <ul class="sal-list" data-testid="sal-list">
    <li class="head"><span>Word and its vector</span><span>Score</span><span>Weight</span></li>
    {#each words as w, j (j)}
      <li class:on={j === sel} data-testid={`sal-row-${j}`}>
        <span>{w} ({fmt(X[j][0], 2)}, {fmt(X[j][1], 2)}){j === sel ? ' (itself)' : ''}</span>
        <span class="num">{fmt(res.scores[j], 2)}</span>
        <span class="num"><span class="bar" style={`width:${Math.round(res.weights[j] * 100)}%`}></span><b data-testid={`sal-w-${j}`}>{res.weights[j].toFixed(3)}</b></span>
      </li>
    {/each}
  </ul>
  <p class="sal-sum">Score = dot product of the vector of “{words[sel]}” with each vector. Weights add up to <b data-testid="sal-sum">{total.toFixed(2)}</b>.</p>
  <p class="sal-out" data-testid="sal-outtext" aria-live="polite">New vector of “{words[sel]}”: weighted average = <b>({fmt(res.out[0], 2)}, {fmt(res.out[1], 2)})</b>. Its input vector was ({fmt(X[sel][0], 2)}, {fmt(X[sel][1], 2)}).</p>

  <svg viewBox={`0 0 ${PW} ${PH}`} class="sal-plot" role="img" data-testid="sal-plot"
    aria-label={`The invented vectors of the sentence as points in the plane water (across) and money (up). The dot sizes show the weights of the word ${words[sel]}. The new vector of ${words[sel]} is the weighted average, at (${fmt(res.out[0], 2)}, ${fmt(res.out[1], 2)}), a pink diamond.`}>
    {#each ticks as t (t)}
      <line class="grid" x1={px(t)} y1="0" x2={px(t)} y2={PH} />
      <line class="grid" x1="0" y1={py(t)} x2={PW} y2={py(t)} />
      <text class="tick" x={px(t) + 3} y={PH - 4}>{t}</text>
      {#if t > 0}<text class="tick" x="3" y={py(t) - 3}>{t}</text>{/if}
    {/each}
    <text class="axis" x={PW - 4} y={PH - 17} text-anchor="end">water →</text>
    <text class="axis" x={px(0) + 6} y="12">money ↑</text>
    <line class="trail" x1={px(X[sel][0])} y1={py(X[sel][1])} x2={px(res.out[0])} y2={py(res.out[1])} />
    {#each X as v, j (j)}
      {@const r = radius(res.weights[j])}
      {@const lp = labelPos(v, r, words[j].length)}
      <circle class="pt" class:self={j === sel} cx={px(v[0])} cy={py(v[1])} {r} />
      <text class="lab" class:self={j === sel} data-testid="sal-lab" x={lp.x} y={lp.y} text-anchor={lp.anchor}>{words[j]}</text>
    {/each}
    <path class="out" d={`M${px(res.out[0])} ${py(res.out[1]) - 8}L${px(res.out[0]) + 8} ${py(res.out[1])}L${px(res.out[0])} ${py(res.out[1]) + 8}L${px(res.out[0]) - 8} ${py(res.out[1])}Z`} />
    <text class="lab outl" data-testid="sal-lab" x={outLabel.x} y={outLabel.y} text-anchor={outLabel.anchor}>{outLabel.t}</text>
  </svg>
</div>

<style>
  .sal { max-width: 30rem; margin-inline: auto; }
  .sal button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .sal-title { margin: 0.6rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .sal-words { display: grid; gap: 2px; }
  .sal-word { min-height: 44px; min-width: 0; padding: 0.2rem 0; font: 600 0.85rem var(--font-mono); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; overflow: hidden; }
  .sal-word.on { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .sal-strip { display: block; width: 100%; height: auto; margin-top: 2px; }
  .line { fill: none; stroke: var(--c-value); stroke-linecap: round; transition: stroke-width 0.2s, stroke-opacity 0.2s; }
  .sal-nums { display: grid; font: 600 0.72rem var(--font-mono); text-align: center; font-variant-numeric: tabular-nums; color: var(--text-muted); }
  .sal-nums .on { text-decoration: underline; }
  .sal-nums .big { color: var(--c-value); font-weight: 800; }
  .sal-list { list-style: none; margin: 0.6rem 0 0; padding: 0; display: grid; gap: 0.1rem; font-size: 0.82rem; }
  .sal-list li { display: grid; grid-template-columns: minmax(0, 1fr) 3rem 5.4rem; gap: 0.4rem; align-items: center; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .sal-list li.head { font-weight: 700; color: var(--text-muted); font-size: 0.75rem; }
  .sal-list li.on { background: color-mix(in srgb, var(--c-value) 12%, transparent); }
  .sal-list .num { text-align: right; font-variant-numeric: tabular-nums; position: relative; display: block; }
  .sal-list .bar { position: absolute; left: 0; top: 50%; height: 0.7rem; margin-top: -0.35rem; background: var(--c-value); opacity: 0.3; border-radius: 2px; max-width: 100%; }
  .sal-list .num b { position: relative; }
  .sal-sum, .sal-out { margin: 0.4rem 0 0; font-size: 0.88rem; }
  .sal-plot { display: block; width: 100%; max-width: 20rem; height: auto; margin: 0.6rem auto 0; background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .tick { font-size: 10px; fill: var(--text-muted); font-family: var(--font-mono); }
  .axis { font-size: 11px; fill: var(--text-muted); font-style: italic; }
  .trail { stroke: var(--c-second); stroke-width: 1.5; stroke-dasharray: 4 3; }
  .pt { fill: var(--c-value); fill-opacity: 0.4; stroke: var(--c-value); stroke-width: 1.2; }
  .pt.self { stroke: var(--text); stroke-width: 2.4; }
  .lab { font-size: 11px; fill: var(--text); font-family: var(--font-mono); }
  .lab.self { font-weight: 800; }
  .out { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.5; }
  .outl { fill: var(--c-second); font-weight: 800; }
  :global(html[data-lite='true']) .sal * { transition: none; animation: none; }
</style>
