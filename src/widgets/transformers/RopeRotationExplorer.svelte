<script lang="ts">
  // P7.14 signature widget. RoPE view: one pair of a fixed, seeded query and key (16 numbers each, so 8 pairs), drawn as
  // two 2-D arrows, each turned by (position x the angle per position of that pair). Sliders for the query position m and
  // the key position n; "move both" buttons shift the two together; a plot of the score q_m . k_n of all 8 pairs against
  // the offset n - m. ALiBi view: the bias table -slope (i - j) for one head. Everything is computed in ropeFns.ts;
  // the vectors are random numbers from a fixed seed, nothing is trained.
  import {
    DK, NPOS, NPAIRS, theta, wavelength, seededVectors, rotatedPair, pairScore, totalScore, angleBetween, offsetCurve,
    alibiSlopes, alibiBias, biasOnlyWeights, f2, f3, f4,
  } from './ropeFns';

  let view = $state<'rope' | 'alibi'>('rope');
  let pair = $state(0);
  let m = $state(3);
  let n = $state(5);
  let last = $state<{ before: number; after: number; step: number } | null>(null);

  const { q, k } = seededVectors();
  const curve = offsetCurve(q, k);

  const th = $derived(theta(pair));
  const wl = $derived(wavelength(pair));
  const rq = $derived(rotatedPair(q, pair, m));
  const rk = $derived(rotatedPair(k, pair, n));
  const q0 = $derived<[number, number]>([q[2 * pair], q[2 * pair + 1]]);
  const k0 = $derived<[number, number]>([k[2 * pair], k[2 * pair + 1]]);
  const ang = $derived(angleBetween(q, k, pair, m, n));
  const sPair = $derived(pairScore(q, k, pair, m, n));
  const sTotal = $derived(totalScore(q, k, m, n));
  const off = $derived(n - m);

  // arrows
  const AW = 300;
  const AH = 215;
  const CX = AW / 2;
  const CY = AH / 2;
  const maxNorm = Math.max(...Array.from({ length: NPAIRS }, (_, i) => Math.hypot(q[2 * i], q[2 * i + 1])), ...Array.from({ length: NPAIRS }, (_, i) => Math.hypot(k[2 * i], k[2 * i + 1])));
  const SC = 92 / maxNorm;
  const px = (v: [number, number]) => CX + v[0] * SC;
  const py = (v: [number, number]) => CY - v[1] * SC;
  const heading = (v: [number, number]) => Math.atan2(v[1], v[0]);
  const arc = $derived.by(() => {
    const r = 24;
    const a1 = heading(rq);
    const dlt = (ang * Math.PI) / 180;
    const a2 = a1 + dlt;
    const p1 = [CX + r * Math.cos(a1), CY - r * Math.sin(a1)];
    const p2 = [CX + r * Math.cos(a2), CY - r * Math.sin(a2)];
    return `M${p1[0].toFixed(1)},${p1[1].toFixed(1)} A${r},${r} 0 0 ${dlt >= 0 ? 0 : 1} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  });

  // plot of the total score against the offset
  const PW = 300;
  const PH = 165;
  const PL = 34;
  const PR = 8;
  const PT = 10;
  const PB = 34;
  const ymax = Math.max(1, ...curve.map((c) => Math.abs(c.y)), ...curve.map((c) => Math.abs(c.yPair(pair))));
  const cx = (d: number) => PL + ((d + (NPOS - 1)) / (2 * (NPOS - 1))) * (PW - PL - PR);
  const cy = (v: number) => PT + ((ymax - v) / (2 * ymax)) * (PH - PT - PB);
  const pathTotal = curve.map((c, j) => `${j ? 'L' : 'M'}${cx(c.d).toFixed(1)},${cy(c.y).toFixed(1)}`).join(' ');
  const pathPair = $derived(curve.map((c, j) => `${j ? 'L' : 'M'}${cx(c.d).toFixed(1)},${cy(c.yPair(pair)).toFixed(1)}`).join(' '));
  const yTicks = [Math.round(ymax), 0, -Math.round(ymax)];

  function setM(v: number) { m = v; last = null; }
  function setN(v: number) { n = v; last = null; }
  function shift(step: number) {
    const s = Math.max(-Math.min(m, n), Math.min(NPOS - 1 - Math.max(m, n), step));
    if (s === 0) return;
    const before = totalScore(q, k, m, n);
    m += s;
    n += s;
    last = { before, after: totalScore(q, k, m, n), step: s };
  }

  // ALiBi view
  const HEADS = 4;
  const slopes = alibiSlopes(HEADS);
  const slopeLabel = ['1/4', '1/16', '1/64', '1/256'];
  let head = $state(0);
  let T = $state(6);
  const bias = $derived(alibiBias(T, slopes[head]));
  const wts = $derived(biasOnlyWeights(T, slopes[head]));
  const TW = 330;
  const TL = 52;
  const TT = 30;
  const cell = $derived(Math.floor((TW - TL - 6) / T));
  const TH = $derived(TT + cell * T + 4);
  const idxT = $derived(Array.from({ length: T }, (_, i) => i));
  const alpha = (v: number) => Math.min(0.85, 0.12 + (Math.abs(v) / (slopes[head] * (T - 1) || 1)) * 0.7);
  const halfDist = $derived(Math.LN2 / slopes[head]);

  const sgn = (x: number) => (x < 0 ? '−' + Math.abs(x) : String(x));
  const fdeg = (x: number) => (Math.abs(x) < 0.05 ? '0.0' : (x < 0 ? '−' : '') + Math.abs(x).toFixed(1));
</script>

<div class="widget rr" data-testid="rr-root" data-view={view} data-pair={pair} data-m={m} data-n={n} data-head={head} data-t={T}>
  <div class="widget-row" role="group" aria-label="Method">
    <button type="button" class="btn btn-small" aria-pressed={view === 'rope'} data-testid="rr-view-rope" onclick={() => { view = 'rope'; }}>RoPE: rotate</button>
    <button type="button" class="btn btn-small" aria-pressed={view === 'alibi'} data-testid="rr-view-alibi" onclick={() => { view = 'alibi'; }}>ALiBi: penalty</button>
  </div>

  {#if view === 'rope'}
    <p class="rr-cap">Pair of entries (fast pairs turn quickly, slow pairs slowly)</p>
    <div class="widget-row" role="group" aria-label="Pair">
      {#each Array.from({ length: NPAIRS }, (_, i) => i) as i (i)}
        <button type="button" class="btn btn-small rr-pbtn" aria-pressed={pair === i} data-testid={`rr-pair-${i}`} onclick={() => { pair = i; last = null; }}>{i}</button>
      {/each}
    </div>
    <p class="rr-line" data-testid="rr-speed">Pair <b>{pair}</b> turns <b>{f4(th)}</b> rad (<b>{f2((th * 180) / Math.PI)}°</b>) for each position: one full turn every <b>{wl < 100 ? wl.toFixed(1) : Math.round(wl).toLocaleString('en-US')}</b> positions.</p>

    <div class="rr-sl">
      <label for="rr-m-in"><span>Query position <i>m</i></span><output for="rr-m-in">{m}</output></label>
      <input id="rr-m-in" type="range" min="0" max={NPOS - 1} step="1" value={m} oninput={(e) => setM(+e.currentTarget.value)} data-testid="rr-m" aria-valuetext={`query position ${m}`} />
    </div>
    <div class="rr-sl">
      <label for="rr-n-in"><span>Key position <i>n</i></span><output for="rr-n-in">{n}</output></label>
      <input id="rr-n-in" type="range" min="0" max={NPOS - 1} step="1" value={n} oninput={(e) => setN(+e.currentTarget.value)} data-testid="rr-n" aria-valuetext={`key position ${n}`} />
    </div>
    <p class="rr-cap">Move both positions together</p>
    <div class="widget-row rr-shift" role="group" aria-label="Move both positions together">
      <button type="button" class="btn btn-small" data-testid="rr-shift--10" onclick={() => shift(-10)} aria-label="Move both positions by minus 10">−10</button>
      <button type="button" class="btn btn-small" data-testid="rr-shift--1" onclick={() => shift(-1)} aria-label="Move both positions by minus 1">−1</button>
      <button type="button" class="btn btn-small" data-testid="rr-shift-1" onclick={() => shift(1)} aria-label="Move both positions by plus 1">+1</button>
      <button type="button" class="btn btn-small" data-testid="rr-shift-10" onclick={() => shift(10)} aria-label="Move both positions by plus 10">+10</button>
    </div>

    <svg class="rr-svg" viewBox={`0 0 ${AW} ${AH}`} role="img" aria-label={`Pair ${pair} of the query turned to position ${m} (blue solid arrow, round tip) and of the key turned to position ${n} (pink dashed arrow, square tip). The angle between them is ${fdeg(ang)} degrees.`} data-testid="rr-arrows">
      <line class="rr-axis" x1="8" x2={AW - 8} y1={CY} y2={CY} />
      <line class="rr-axis" x1={CX} x2={CX} y1="8" y2={AH - 8} />
      <line class="rr-orig" x1={CX} y1={CY} x2={px(q0)} y2={py(q0)} />
      <line class="rr-orig" x1={CX} y1={CY} x2={px(k0)} y2={py(k0)} />
      <path d={arc} class="rr-arc" />
      <line class="rr-q" x1={CX} y1={CY} x2={px(rq)} y2={py(rq)} data-testid="rr-qarrow" data-x={rq[0].toFixed(4)} data-y={rq[1].toFixed(4)} />
      <circle class="rr-qtip" cx={px(rq)} cy={py(rq)} r="5" />
      <line class="rr-k" x1={CX} y1={CY} x2={px(rk)} y2={py(rk)} data-testid="rr-karrow" data-x={rk[0].toFixed(4)} data-y={rk[1].toFixed(4)} />
      <rect class="rr-ktip" x={px(rk) - 4.5} y={py(rk) - 4.5} width="9" height="9" />
    </svg>
    <p class="rr-key" aria-hidden="true"><span class="rr-kq">━ ● query at <i>m</i> = {m}</span> <span class="rr-kk">╍ ■ key at <i>n</i> = {n}</span> <span class="rr-ko">┄ before turning</span></p>

    <p class="rr-status" data-testid="rr-status" aria-live="polite">
      Offset <i>n</i> − <i>m</i> = <b data-testid="rr-offset">{sgn(off)}</b>. The angle from the turned query to the turned key is <b data-testid="rr-angle">{fdeg(ang)}°</b>. This pair adds <b data-testid="rr-pair-score">{f3(sPair)}</b> to the score; all {NPAIRS} pairs together give <b data-testid="rr-total">{f3(sTotal)}</b>.
    </p>
    <p class="rr-status rr-status2" data-testid="rr-last" aria-live="polite">
      {#if last}
        Last move: both positions {last.step > 0 ? '+' : '−'}{Math.abs(last.step)}. Score before <b>{f3(last.before)}</b>, after <b>{f3(last.after)}</b>, difference <b>{Math.abs(last.after - last.before) < 5e-9 ? '0.000000' : Math.abs(last.after - last.before).toFixed(6)}</b>.
      {:else}
        Press one of the move-both buttons: the arrows turn, the offset stays, and so does the score.
      {/if}
    </p>

    <svg class="rr-svg" viewBox={`0 0 ${PW} ${PH}`} role="img" aria-label={`The score of the query and key against the offset n minus m, from ${-(NPOS - 1)} to ${NPOS - 1}. Blue line: all ${NPAIRS} pairs. Pink dashed line: pair ${pair} alone. The circle marks the current offset ${off}.`} data-testid="rr-plot">
      {#each yTicks as g (g)}
        <line class="rr-grid" x1={PL} x2={PW - PR} y1={cy(g)} y2={cy(g)} />
        <text class="rr-tick" x={PL - 5} y={cy(g) + 3} text-anchor="end">{g < 0 ? '−' + -g : g}</text>
      {/each}
      {#each [-63, -32, 0, 32, 63] as d (d)}
        <line class="rr-grid" x1={cx(d)} x2={cx(d)} y1={cy(ymax)} y2={cy(-ymax)} />
        <text class="rr-tick" x={cx(d)} y={cy(-ymax) + 12} text-anchor={d === -63 ? 'start' : d === 63 ? 'end' : 'middle'}>{d < 0 ? '−' + -d : d}</text>
      {/each}
      <text class="rr-ax" x={(PL + PW - PR) / 2} y={PH - 3} text-anchor="middle">offset n − m</text>
      <path d={pathPair} class="rr-cpair" data-testid="rr-curve-pair" />
      <path d={pathTotal} class="rr-ctot" data-testid="rr-curve" />
      <circle cx={cx(off)} cy={cy(sTotal)} r="4.5" class="rr-now" data-testid="rr-now" />
    </svg>
    <p class="rr-key" aria-hidden="true"><span class="rr-kq">━ all {NPAIRS} pairs</span> <span class="rr-kk">╍ pair {pair} alone</span> <span class="rr-kn">○ now</span></p>
    <p class="rr-note">One fixed random query and key (seeded, {DK} numbers each; nothing is trained). The circle slides along the curve when the offset changes and stays put when you move both.</p>
  {:else}
    <p class="rr-cap">Head (slope <i>s</i><sub>h</sub> of the penalty), 4 heads</p>
    <div class="widget-row" role="group" aria-label="Head">
      {#each slopeLabel as lab, h (h)}
        <button type="button" class="btn btn-small" aria-pressed={head === h} data-testid={`rr-head-${h}`} onclick={() => { head = h; }}>{lab}</button>
      {/each}
    </div>
    <div class="rr-sl">
      <label for="rr-t-in"><span>Tokens <i>T</i></span><output for="rr-t-in">{T}</output></label>
      <input id="rr-t-in" type="range" min="4" max="8" step="1" bind:value={T} data-testid="rr-t" aria-valuetext={`${T} tokens`} />
    </div>
    <svg class="rr-svg" viewBox={`0 0 ${TW} ${TH}`} role="img" aria-label={`Bias table of head ${head + 1}, slope ${slopeLabel[head]}: rows are queries, columns are keys, each allowed cell holds minus the slope times the distance. Cells above the diagonal are blocked by the causal mask.`} data-testid="rr-table">
      <text class="rr-ax" x={TL} y="11">key n →</text>
      {#each idxT as j (j)}
        <text class="rr-col" x={TL + cell * j + cell / 2} y={TT - 6} text-anchor="middle">{j + 1}</text>
      {/each}
      {#each idxT as i (i)}
        <text class="rr-row" x={TL - 6} y={TT + cell * i + cell / 2 + 3.5} text-anchor="end">query {i + 1}</text>
        {#each idxT as j (j)}
          {#if bias[i][j] === null}
            <rect x={TL + cell * j} y={TT + cell * i} width={cell} height={cell} class="rr-blk" />
          {:else}
            <rect x={TL + cell * j} y={TT + cell * i} width={cell} height={cell} class="rr-c" style={`fill-opacity: ${alpha(bias[i][j] as number).toFixed(2)};`} />
            <text class="rr-num" x={TL + cell * j + cell / 2} y={TT + cell * i + cell / 2 + 3.3} text-anchor="middle" data-testid={`rr-b-${i}-${j}`} data-v={(bias[i][j] as number).toFixed(6)}>{f3(bias[i][j] as number)}</text>
          {/if}
        {/each}
      {/each}
    </svg>
    <p class="rr-note">Each number is added to the raw score of the query (row) for the key (column) before the softmax. Empty cells above the diagonal are blocked by the causal mask. A key <i>t</i> places back gets {slopeLabel[head]} × <i>t</i> subtracted, so the penalty grows in a straight line with the distance.</p>

    <p class="rr-cap rr-capb">If every raw score of the last query were 0, its weights would be</p>
    <div class="rr-bars" data-testid="rr-bars">
      {#each wts as w, j (j)}
        <div class="rr-bar">
          <span class="rr-bl">key {j + 1}</span>
          <span class="rr-track"><span class="rr-fill" style={`width: ${(w * 100).toFixed(1)}%`}></span></span>
          <span class="rr-bv" data-testid={`rr-w-${j}`}>{w.toFixed(3)}</span>
        </div>
      {/each}
    </div>
    <p class="rr-status" data-testid="rr-alibi-status" aria-live="polite">
      Slope {slopeLabel[head]}: each extra position of distance multiplies a key’s weight by <b>{Math.exp(-slopes[head]).toFixed(4)}</b>, and the weight halves every <b>{halfDist.toFixed(1)}</b> positions. The weights add up to <b>{wts.reduce((a, b) => a + b, 0).toFixed(3)}</b>.
    </p>
  {/if}
</div>

<style>
  .rr-cap { display: block; margin: 0.6rem 0 0.2rem; font-size: 0.82rem; font-weight: 600; color: var(--text-muted); }
  .rr-capb { margin-top: 0.7rem; }
  .rr .widget-row { margin-top: 0.25rem; }
  .rr .btn[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: #fff; }
  :global([data-theme='dark']) .rr .btn[aria-pressed='true'] { color: #0b1020; }
  .rr button:focus-visible, .rr input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .rr-pbtn { min-width: 2.75rem; min-height: 2.75rem; }
  .rr-shift .btn { min-height: 2.75rem; }
  .rr-line { margin: 0.4rem 0 0.4rem; font-size: 0.88rem; }
  .rr-sl { display: grid; gap: 0.1rem; margin-bottom: 0.2rem; }
  .rr-sl label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .rr-sl output { font-family: var(--font-mono); color: var(--accent); }
  .rr-sl input { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); touch-action: pan-y; }
  .rr-svg { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.5rem auto 0; }
  .rr-axis { stroke: var(--c-grid); stroke-width: 0.8; }
  .rr-orig { stroke: var(--c-neutral); stroke-width: 1.2; stroke-dasharray: 2 3; }
  .rr-arc { fill: none; stroke: var(--text-muted); stroke-width: 1.6; }
  .rr-q { stroke: var(--c-value); stroke-width: 3; }
  .rr-qtip { fill: var(--c-value); }
  .rr-k { stroke: var(--c-second); stroke-width: 3; stroke-dasharray: 6 4; }
  .rr-ktip { fill: var(--c-second); }
  .rr-key { margin: 0.2rem 0 0; font-size: 0.8rem; display: flex; flex-wrap: wrap; gap: 0.1rem 0.9rem; justify-content: center; }
  .rr-kq { color: var(--c-value); font-weight: 700; }
  .rr-kk { color: var(--c-second); font-weight: 700; }
  .rr-ko, .rr-kn { color: var(--text-muted); }
  .rr-status { margin: 0.6rem 0 0; padding: 0.2rem 0 0.2rem 0.6rem; border-left: 4px solid var(--c-value); font-size: 0.88rem; }
  .rr-status2 { border-left-color: var(--c-good); }
  .rr-grid { stroke: var(--c-grid); stroke-width: 0.6; }
  .rr-tick { font-size: 9px; fill: var(--text-muted); font-family: var(--font-mono); }
  .rr-ax { font-size: 9px; fill: var(--text-muted); }
  .rr-ctot { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .rr-cpair { fill: none; stroke: var(--c-second); stroke-width: 1.4; stroke-dasharray: 4 3; }
  .rr-now { fill: none; stroke: var(--text); stroke-width: 2; }
  .rr-note { margin: 0.3rem 0 0; font-size: 0.8rem; color: var(--text-muted); }
  .rr-c { fill: var(--c-bad); stroke: var(--c-grid); stroke-width: 0.5; }
  .rr-blk { fill: none; stroke: var(--c-grid); stroke-width: 0.5; }
  .rr-num { font-size: 9px; font-family: var(--font-mono); fill: var(--text); }
  .rr-col { font-size: 10px; fill: var(--text); font-family: var(--font-mono); }
  .rr-row { font-size: 10px; fill: var(--text-muted); font-family: var(--font-mono); }
  .rr-bars { margin-top: 0.2rem; }
  .rr-bar { display: grid; grid-template-columns: 3.6rem minmax(0, 1fr) 3rem; align-items: center; gap: 0.4rem; margin-top: 0.2rem; font-size: 0.8rem; }
  .rr-bl { font-family: var(--font-mono); }
  .rr-track { display: block; height: 0.9rem; border: 1px solid var(--border-strong); background: var(--bg-elev); }
  .rr-fill { display: block; height: 100%; background: var(--c-value); }
  .rr-bv { font-family: var(--font-mono); text-align: right; }
  :global(html[data-lite='true']) .rr * { transition: none; animation: none; }
</style>
