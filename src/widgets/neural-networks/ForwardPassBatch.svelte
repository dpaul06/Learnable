<script lang="ts">
  // P4.5: a batch of examples flowing through a small network (3 -> 4 ReLU -> 2 softmax), one stage at a time,
  // with the shape of every matrix labelled. Toggle between the row-batch convention (X W^T + b, examples are rows)
  // and the column-vector convention (W X^T + b, examples are columns): the same numbers, transposed.
  import { onMount } from 'svelte';
  import { X_ALL, W1, B1, W2, B2, Y, T, forward, dot, fmtCell, type Mat } from './forwardPassFns';

  let n = $state(4);               // number of examples in the batch, 1 to 4
  let conv = $state<'row' | 'col'>('row');
  let step = $state(0);
  let who = $state(0);             // the example that is highlighted
  let playing = $state(false);
  let lite = $state(false);

  onMount(() => {
    const check = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) playing = false; };
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lite'] });
    return () => obs.disconnect();
  });

  type M = { id: string; label: string; shape: string; data: Mat; ex: boolean; dec: number; fixed?: boolean; neg?: boolean };
  type Part = { m: M } | { op: string };
  type Stage = { name: string; chip: string; chipShape: string; eq: string; parts: Part[]; text: string };

  const sub = (r: number, c: number) => `${r}×${c}`;

  const stages = $derived.by<Stage[]>(() => {
    const row = conv === 'row';
    const F = forward(n);
    const w = Math.min(who, n - 1);
    const o = w + 1;
    const col1 = (v: number[]) => v.map((a) => [a]);
    const mk = (id: string, label: string, data: Mat, ex: boolean, dec = 2, extra: Partial<M> = {}): M =>
      ({ id, label, shape: sub(data.length, data[0].length), data, ex, dec, ...extra });
    // matrices that have one example per row (or per column in the column convention)
    const ex = (id: string, labelRow: string, data: Mat, dec = 2, extra: Partial<M> = {}) =>
      row ? mk(id, labelRow, data, true, dec, extra) : mk(id, labelRow + 'ᵀ', T(data), true, dec, extra);
    const bias = (id: string, label: string, b: number[]) =>
      row ? mk(id, label, [b], false, 2, { shape: `(${b.length},)` }) : mk(id, label, col1(b), false);
    const wgt = (id: string, label: string, W: Mat) => (row ? mk(id, label + 'ᵀ', T(W), false) : mk(id, label, W, false));

    const f0 = (v: number) => fmtCell(v);
    const dotText = (x: number[], Wm: Mat, b: number[]) => {
      const wv = Wm[0];
      return `(${wv.map(f0).join(', ')}) · (${x.map(f0).join(', ')}) + ${fmtCell(b[0])} = ${fmtCell(dot(wv, x) + b[0])}`;
    };

    const layerEq = (Zn: string, Xn: string, Wn: string, bn: string, din: number, dout: number) =>
      row
        ? `${Zn} = ${Xn} ${Wn}ᵀ + ${bn}   (${sub(n, din)})(${sub(din, dout)}) + (${dout},) → ${sub(n, dout)}`
        : `${Zn}ᵀ = ${Wn} ${Xn}ᵀ + ${bn}   (${sub(dout, din)})(${sub(din, n)}) + (${sub(dout, 1)}) → ${sub(dout, n)}`;
    const side = row ? 'row' : 'column';
    const along = row ? 'along each row' : 'down each column';
    const x0 = F.X[w], z0 = F.Z1[w], h0 = F.H1[w], z2 = F.Z2[w], p0 = F.P[w];
    const Pm = ex('P', 'P', F.P, 3, { fixed: true });
    const lossM = ex('Lv', 'L', F.loss.map((v) => [v]), 3, { fixed: true });

    return [
      {
        name: 'The batch', chip: row ? 'X' : 'Xᵀ', chipShape: row ? sub(n, 3) : sub(3, n),
        eq: row ? `X: (N, d) = ${sub(n, 3)}   one example per row` : `Xᵀ: (d, N) = ${sub(3, n)}   one example per column`,
        parts: [{ m: ex('X', 'X', F.X, 0) }],
        text: `The batch has N = ${n} example${n > 1 ? 's' : ''}, each with 3 features. In the row-batch convention an example is a row of X. In the column-vector convention it is a column of Xᵀ. Example ${o} is highlighted; follow it through the network.`,
      },
      {
        name: 'Layer 1: matrix product plus bias', chip: row ? 'Z₁' : 'Z₁ᵀ', chipShape: row ? sub(n, 4) : sub(4, n),
        eq: layerEq('Z₁', 'X', 'W₁', 'b₁', 3, 4),
        parts: row
          ? [{ m: ex('X', 'X', F.X, 0) }, { op: '·' }, { m: wgt('W1', 'W₁', W1) }, { op: '+' }, { m: bias('b1', 'b₁', B1) }, { op: '=' }, { m: ex('Z1', 'Z₁', F.Z1, 0) }]
          : [{ m: wgt('W1', 'W₁', W1) }, { op: '·' }, { m: ex('X', 'X', F.X, 0) }, { op: '+' }, { m: bias('b1', 'b₁', B1) }, { op: '=' }, { m: ex('Z1', 'Z₁', F.Z1, 0) }],
        text: `Neuron 1 on example ${o}: ${dotText(x0, W1, B1)}. Every entry of the result is one dot product plus a bias: ${n} example${n > 1 ? "s" : ""} times 4 neurons is ${n * 4} of them, in one product. The bias is added to every ${side}.`,
      },
      {
        name: 'ReLU, entry by entry', chip: row ? 'H₁' : 'H₁ᵀ', chipShape: row ? sub(n, 4) : sub(4, n),
        eq: `H₁ = ReLU(Z₁)   shape unchanged: ${row ? sub(n, 4) : sub(4, n)}`,
        parts: [{ m: ex('Z1', 'Z₁', F.Z1, 0, { neg: true }) }, { op: 'ReLU →' }, { m: ex('H1', 'H₁', F.H1, 0) }],
        text: `ReLU keeps each positive number and turns each negative one into 0, with no mixing between entries (crossed-out entries become 0). Example ${o}: (${z0.map((v) => fmtCell(v)).join(', ')}) becomes (${h0.map((v) => fmtCell(v)).join(', ')}).`,
      },
      {
        name: 'Layer 2: matrix product plus bias', chip: row ? 'Z₂' : 'Z₂ᵀ', chipShape: row ? sub(n, 2) : sub(2, n),
        eq: layerEq('Z₂', 'H₁', 'W₂', 'b₂', 4, 2),
        parts: row
          ? [{ m: ex('H1', 'H₁', F.H1, 0) }, { op: '·' }, { m: wgt('W2', 'W₂', W2) }, { op: '+' }, { m: bias('b2', 'b₂', B2) }, { op: '=' }, { m: ex('Z2', 'Z₂', F.Z2, 1) }]
          : [{ m: wgt('W2', 'W₂', W2) }, { op: '·' }, { m: ex('H1', 'H₁', F.H1, 0) }, { op: '+' }, { m: bias('b2', 'b₂', B2) }, { op: '=' }, { m: ex('Z2', 'Z₂', F.Z2, 1) }],
        text: `The same step again, with the output of layer 1 as the input. Neuron 1 on example ${o}: ${dotText(h0, W2, B2)}. The batch size ${n} is untouched: only the last size changes, from 4 to 2.`,
      },
      {
        name: 'Softmax, one example at a time', chip: row ? 'P' : 'Pᵀ', chipShape: row ? sub(n, 2) : sub(2, n),
        eq: `P = softmax(Z₂) ${along}   shape ${row ? sub(n, 2) : sub(2, n)}`,
        parts: [{ m: ex('Z2', 'Z₂', F.Z2, 1) }, { op: 'softmax →' }, { m: Pm }],
        text: `Softmax turns the two scores of one example, (${z2.map((v) => fmtCell(v, 1)).join(', ')}), into two probabilities that add to 1: (${p0.map((v) => fmtCell(v, 3, true)).join(', ')}). It works ${along}, never across examples.`,
      },
      {
        name: 'Loss, averaged over the batch', chip: 'Loss', chipShape: 'one number',
        eq: `𝓛 = (1/N) Σ Lᵢ   with Lᵢ = −ln P[i, yᵢ]`,
        parts: [{ m: Pm }, { op: 'true class y →' }, { m: lossM }],
        text: `The true classes of the first ${n} example${n > 1 ? 's' : ''} are y = (${Y.slice(0, n).join(', ')}), counting classes from 0. Example ${o} has L = −ln ${fmtCell(p0[Y[w]], 3, true)} = ${fmtCell(F.loss[w], 3, true)}. The average over the batch is 𝓛 = ${fmtCell(F.mean, 4, true)}.`,
      },
    ];
  });

  const last = $derived(stages.length - 1);
  const stage = $derived(stages[Math.min(step, last)]);

  $effect(() => {
    if (!playing || lite) return;
    const id = setInterval(() => {
      if (step < last) step += 1; else playing = false;
    }, 1600);
    return () => clearInterval(id);
  });

  function next() { if (step < last) step += 1; }
  function back() { if (step > 0) step -= 1; }
  function play() {
    if (playing) { playing = false; return; }
    if (step >= last) step = 0;
    playing = true;
  }
  function reset() { playing = false; step = 0; }
  function setN(v: number) { n = v; if (who >= v) who = v - 1; }

  // an operator belongs to the matrix that follows it, so that a wrapped line never starts or ends with a dangling operator
  function groups(parts: Part[]) {
    const out: { op?: string; m: M }[] = [];
    let op: string | undefined;
    for (const p of parts) { if ('op' in p) op = p.op; else { out.push({ op, m: p.m }); op = undefined; } }
    return out;
  }
  const fmtM = (m: M, v: number) => fmtCell(v, m.dec, m.fixed);
  const cellLabel = (m: M) => `${m.label}, shape ${m.shape}`;
</script>

{#snippet matrix(m: M)}
  {@const rows = m.data.length}
  {@const cols = m.data[0].length}
  {@const exRows = m.ex && conv === 'row'}
  {@const exCols = m.ex && conv === 'col'}
  <figure class="mat" data-mat={m.id} data-shape={`${rows}x${cols}`}>
    <figcaption><b>{m.label}</b> <span class="shape">{m.shape}</span></figcaption>
    <div class="scroll" role="group" aria-label={cellLabel(m)}>
      <div class="grid" style:grid-template-columns={`${exRows ? 'auto ' : ''}repeat(${cols}, minmax(2.1rem, 1fr))`}>
        {#if exCols}
          {#each m.data[0] as _, c (c)}<span class="hd" class:hi={c === Math.min(who, n - 1)}>ex{c + 1}</span>{/each}
        {/if}
        {#each m.data as r, i (i)}
          {#if exRows}<span class="hd" class:hi={i === Math.min(who, n - 1)}>ex{i + 1}</span>{/if}
          {#each r as v, j (j)}
            {@const hi = (exRows && i === Math.min(who, n - 1)) || (exCols && j === Math.min(who, n - 1))}
            <span class="cell" class:hi class:neg={m.neg && v < 0} class:param={!m.ex} data-r={i} data-c={j}>{fmtM(m, v)}</span>
          {/each}
        {/each}
      </div>
    </div>
  </figure>
{/snippet}

{#snippet card(s: Stage, i: number)}
  <section class="card" data-stage={i} aria-label={`Stage ${i + 1}: ${s.name}`}>
    <h4>{i + 1}. {s.name}</h4>
    <p class="eq" data-testid="fp-eq">{s.eq}</p>
    <div class="parts">
      {#each groups(s.parts) as g, k (k)}
        <div class="unit">{#if g.op}<span class="op">{g.op}</span>{/if}{@render matrix(g.m)}</div>
      {/each}
    </div>
    <p class="text">{s.text}</p>
  </section>
{/snippet}

<div class="widget fp" data-testid="fp-widget" data-step={step} data-n={n} data-conv={conv} data-who={who} data-lite={lite} data-playing={playing}>
  <div class="row" role="group" aria-label="Number of examples in the batch">
    <span class="lab">Batch size N</span>
    {#each [1, 2, 3, 4] as v (v)}
      <button class="btn btn-small tog" type="button" aria-pressed={n === v} onclick={() => setN(v)} data-testid={`fp-n-${v}`}>{v}</button>
    {/each}
  </div>
  <div class="row" role="group" aria-label="Convention">
    <span class="lab">Convention</span>
    <button class="btn btn-small tog" type="button" aria-pressed={conv === 'row'} onclick={() => (conv = 'row')} data-testid="fp-conv-row">Rows: X Wᵀ + b</button>
    <button class="btn btn-small tog" type="button" aria-pressed={conv === 'col'} onclick={() => (conv = 'col')} data-testid="fp-conv-col">Columns: W Xᵀ + b</button>
  </div>
  <div class="row" role="group" aria-label="Example to follow">
    <span class="lab">Follow example</span>
    {#each Array.from({ length: n }, (_, k) => k) as k (k)}
      <button class="btn btn-small tog" type="button" aria-pressed={Math.min(who, n - 1) === k} onclick={() => (who = k)} data-testid={`fp-who-${k + 1}`}>{k + 1}</button>
    {/each}
  </div>

  <ol class="pipe" aria-label="The stages and the shape after each">
    {#each stages as s, i (i)}
      <li>
        <button type="button" class="chip" class:reached={lite || i <= step} class:now={!lite && i === step} aria-current={!lite && i === step ? 'step' : undefined}
          onclick={() => { playing = false; step = i; }} data-testid={`fp-chip-${i}`}>
          <b>{s.chip}</b><span>{s.chipShape}</span>
        </button>
      </li>
    {/each}
  </ol>

  {#if lite}
    {#each stages as s, i (i)}{@render card(s, i)}{/each}
    <p class="widget-hint">Lite Mode: every stage is shown at once, with no animation.</p>
  {:else}
    {@render card(stage, Math.min(step, last))}
    <div class="row ctl">
      <button class="btn btn-small" type="button" aria-disabled={step === 0} onclick={back} data-testid="fp-back">← Back</button>
      <button class="btn btn-small btn-primary" type="button" aria-disabled={step === last} onclick={next} data-testid="fp-next">Step →</button>
      <button class="btn btn-small" type="button" onclick={play} data-testid="fp-play">{playing ? 'Pause' : 'Play'}</button>
      <button class="btn btn-small" type="button" onclick={reset} data-testid="fp-reset">Reset</button>
    </div>
  {/if}
  <p class="widget-hint"><span class="c-value">Blue</span> numbers are values computed by the forward pass. The <span class="c-second">pink</span> {conv === 'row' ? 'row' : 'column'} is the example you follow. The weights of the network are fixed made-up numbers.</p>
</div>

<style>
  .fp { font-size: 0.9rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0 0 0.5rem; }
  .row.ctl { margin-top: 0.6rem; }
  .lab { font-size: 0.8rem; font-weight: 700; color: var(--text-muted); min-width: 6.6rem; }
  .tog { min-width: 2.4rem; }
  .tog[aria-pressed='true'] { background: var(--accent-soft); border-color: var(--accent); font-weight: 700; }
  .btn[aria-disabled='true'] { opacity: 0.5; cursor: not-allowed; }
  .pipe { list-style: none; display: flex; flex-wrap: wrap; gap: 0.35rem; padding: 0; margin: 0.6rem 0; }
  .chip { display: grid; justify-items: center; gap: 0.05rem; min-width: 3.4rem; min-height: 44px; padding: 0.2rem 0.5rem; font: inherit; color: var(--text-muted); background: var(--bg-sunken); border: 1.5px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; touch-action: manipulation; }
  .chip b { font-size: 0.95rem; }
  .chip span { font-family: var(--font-mono); font-size: 0.7rem; }
  .chip.reached { color: var(--c-value); border-color: var(--c-value); }
  .chip.now { background: var(--accent-soft); color: var(--text); border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
  .card { padding: 0.6rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg); margin-bottom: 0.6rem; }
  .card h4 { margin: 0 0 0.3rem; font-size: 0.95rem; }
  .eq { margin: 0 0 0.5rem; font-family: var(--font-mono); font-size: 0.78rem; line-height: 1.5; overflow-wrap: anywhere; color: var(--text-muted); }
  .parts { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem 0.4rem; }
  .unit { display: flex; align-items: center; gap: 0.35rem; max-width: 100%; }
  .op { font-weight: 700; color: var(--text-muted); font-size: 0.85rem; white-space: nowrap; }
  .mat { margin: 0; min-width: 0; max-width: 100%; }
  .mat figcaption { font-size: 0.78rem; margin-bottom: 0.15rem; }
  .shape { font-family: var(--font-mono); color: var(--text-muted); font-size: 0.72rem; }
  .scroll { max-width: 100%; overflow-x: auto; border-left: 2px solid var(--border-strong); border-right: 2px solid var(--border-strong); border-radius: 4px; padding: 2px 3px; }
  .grid { display: grid; gap: 2px; width: max-content; max-width: none; }
  .cell { display: grid; place-items: center; min-height: 1.65rem; padding: 0 0.25rem; font-family: var(--font-mono); font-size: 0.82rem; font-variant-numeric: tabular-nums; color: var(--c-value); border-radius: 3px; }
  .cell.param { color: var(--text); }
  .cell.hi { background: color-mix(in srgb, var(--c-second) 22%, transparent); outline: 1.5px solid var(--c-second); font-weight: 700; }
  .cell.neg { text-decoration: line-through; opacity: 0.75; }
  .hd { display: grid; place-items: center; font-size: 0.64rem; color: var(--text-muted); padding: 0 0.15rem; }
  .hd.hi { color: var(--c-second); font-weight: 700; }
  .text { margin: 0.55rem 0 0; font-size: 0.86rem; line-height: 1.55; }
</style>
