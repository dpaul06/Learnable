<script lang="ts">
  // P3.B3: a decision tree cuts the plane into rectangles. 40 made-up points of two classes; the greedy builder adds one
  // split at a time (level by level). Each split is a vertical or horizontal line, the rectangles are shaded by the class
  // the tree predicts, and the tree diagram grows beside the plane (below it on a phone).
  // Lite Mode (or reduced motion) shows the finished tree at once and hides Play and Step.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { X, Y, N, MAX_DEPTH, growTree, partial, layout, majority, splitText, type Criterion } from './treeCutsFns';

  let { initialDepth = 4 }: { initialDepth?: number } = $props();

  let maxDepth = $state(initialDepth);
  let crit = $state<Criterion>('gini');
  let step = $state<number | null>(null); // null: the whole tree is shown; otherwise the number of splits applied
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  let W = $state(360);
  let timer: ReturnType<typeof setInterval> | undefined;
  const animOK = $derived(!lite && !reduced);

  const tree = $derived(growTree(maxDepth, crit));
  const total = $derived(tree.splits.length);
  const shown = $derived(step === null || !animOK ? total : Math.min(step, total));
  const lay = $derived(layout(tree, shown));
  const p = $derived(lay.p);
  const lastId = $derived(shown > 0 ? tree.splits[shown - 1] : -1);
  const last = $derived(lastId >= 0 ? tree.nodes[lastId] : null);
  const unit = $derived(crit === 'gini' ? 'Gini' : 'Entropy');
  const rootImp = $derived(tree.nodes[0].imp);
  const leafImp = $derived(p.leaves.reduce((s, id) => s + (tree.nodes[id].idx.length / N) * tree.nodes[id].imp, 0));

  function stop() { clearInterval(timer); timer = undefined; playing = false; }
  function showAll() { stop(); step = null; }
  function restart() { stop(); step = 0; }
  function next() {
    if (!animOK) return;
    stop();
    const cur = step === null ? total : step;
    step = step === null ? 1 : Math.min(cur + 1, total);
  }
  function play() {
    if (!animOK) return;
    if (playing) { stop(); return; }
    if (step === null || step >= total) step = 0;
    playing = true;
    timer = setInterval(() => {
      if (step === null || step >= total) { stop(); return; }
      step += 1;
    }, 1000);
  }
  const touch = () => { stop(); if (step !== null && step > total) step = null; };

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) showAll(); };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => { window.removeEventListener('lml-lite-change', readLite); clearInterval(timer); };
  });

  // ---------------------------------------------------------------- the plane
  const padL = 34, padB = 28, padT = 8, padR = 8;
  const S = $derived(Math.max(280, Math.min(W > 60 ? W : 360, 460)));
  const pw = $derived(S - padL - padR);
  const ph = $derived(S - padT - padB);
  const px = (v: number) => padL + (v / 10) * pw;
  const py = (v: number) => padT + (1 - v / 10) * ph;
  const wrong = $derived(new Set(p.leaves.flatMap((id) => tree.nodes[id].idx.filter((i) => Y[i] !== majority(tree.nodes[id])))));
  const tri = (cx: number, cy: number, r: number) => `M${cx},${cy - r} L${cx + r * 0.95},${cy + r * 0.7} L${cx - r * 0.95},${cy + r * 0.7} Z`;
  const lineOf = (id: number) => {
    const nd = tree.nodes[id];
    const [x0, x1, y0, y1] = nd.bounds;
    return nd.f === 0 ? { x1: px(nd.t!), x2: px(nd.t!), y1: py(y0), y2: py(y1) } : { x1: px(x0), x2: px(x1), y1: py(nd.t!), y2: py(nd.t!) };
  };

  // ---------------------------------------------------------------- the tree diagram (sideways: root on the left)
  const colW = 64, nodeW = 58, rowH = 24, nodeH = 20;
  const maxD = $derived(Math.max(...tree.nodes.map((n) => n.depth)));
  const TW = $derived(maxD * colW + nodeW + 4);
  const TH = $derived(Math.max(lay.rows, 1) * rowH + 4);
  const nx = (d: number) => 2 + d * colW;
  const ny = (id: number) => 2 + (lay.row.get(id) ?? 0) * rowH + nodeH / 2 + (rowH - nodeH) / 2;
  const nodeLabel = (id: number) => {
    const nd = tree.nodes[id];
    if (p.done.has(id)) return splitText(nd).replace('x1', 'x₁').replace('x2', 'x₂').replace('<=', '≤').replace(/(\d+\.\d)\d$/, '$1');
    return nd.a > 0 && nd.b > 0 ? `A${nd.a} B${nd.b}` : nd.a > 0 ? `A${nd.a}` : `B${nd.b}`;
  };

  const status = $derived.by(() => {
    if (shown === 0) return `Start: one leaf holding all ${N} points. It predicts the majority class (B), so ${p.correct} of ${N} training points are right.`;
    const f = last!.f === 0 ? 'x₁' : 'x₂';
    return `Split ${shown} of ${total}: ask whether ${f} ≤ ${last!.t!.toFixed(2)} at the node holding ${last!.idx.length} points. ${unit} impurity before ${fmt(last!.imp, 3)}, weighted average after ${fmt(last!.weighted!, 3)}, so the gain is ${fmt(last!.gain!, 3)}.`;
  });
  const splitList = $derived(tree.splits.map((id) => splitText(tree.nodes[id])).join('; '));
  const ariaPlane = $derived(`Scatter plot of ${N} points of two classes on a 0 to 10 grid, cut by ${shown} split lines into ${p.leaves.length} rectangles. The tree gets ${p.correct} of ${N} right.`);
</script>

<div class="widget tcr" data-maxdepth={maxDepth} data-crit={crit} data-shown={shown} data-total={total} data-lite={lite} data-splits={splitList}>
  <div class="panes">
    <div class="stage" bind:clientWidth={W}>
      <svg viewBox={`0 0 ${S} ${S}`} width={S} height={S} role="img" aria-label={ariaPlane} data-testid="tc-plane">
        {#each p.leaves as id (id)}
          {@const nd = tree.nodes[id]}
          <rect class={`region ${majority(nd) === 0 ? 'ra' : 'rb'}`} x={px(nd.bounds[0])} y={py(nd.bounds[3])}
            width={px(nd.bounds[1]) - px(nd.bounds[0])} height={py(nd.bounds[2]) - py(nd.bounds[3])} />
        {/each}
        <rect class="frame" x={padL} y={padT} width={pw} height={ph} />
        {#each [0, 5, 10] as v (v)}
          <text class="tick" x={px(v)} y={S - padB + 14} text-anchor="middle">{v}</text>
          <text class="tick" x={padL - 6} y={py(v) + 4} text-anchor="end">{v}</text>
        {/each}
        <text class="axis" x={padL + pw / 2} y={S - 3} text-anchor="middle">x₁</text>
        <text class="axis" x="10" y={padT + ph / 2} text-anchor="middle" transform={`rotate(-90 10 ${padT + ph / 2})`}>x₂</text>
        {#each p.exists as id (id)}
          {#if p.done.has(id)}
            {@const ln = lineOf(id)}
            <line class={`cut ${id === lastId ? 'newest' : ''}`} {...ln} data-testid={id === lastId ? 'tc-newest-cut' : undefined} />
          {/if}
        {/each}
        {#each X as pt, i (i)}
          {#if Y[i] === 0}
            <circle class="pt a" cx={px(pt[0])} cy={py(pt[1])} r="4.2" />
          {:else}
            <path class="pt b" d={tri(px(pt[0]), py(pt[1]), 5.4)} />
          {/if}
          {#if wrong.has(i)}<circle class="ring" cx={px(pt[0])} cy={py(pt[1])} r="8" />{/if}
        {/each}
      </svg>
    </div>

    <div class="treebox">
      <svg viewBox={`0 0 ${TW} ${TH}`} width={TW} height={TH} role="img" aria-label={`Tree diagram with ${p.leaves.length} leaves. Splits: ${splitList.split('; ').slice(0, shown).join('; ') || 'none yet'}.`} data-testid="tc-tree">
        {#each p.exists as id (id)}
          {#if p.done.has(id)}
            {#each [tree.nodes[id].left!, tree.nodes[id].right!] as c (c)}
              <path class="edge" d={`M${nx(tree.nodes[id].depth) + nodeW},${ny(id)} H${nx(tree.nodes[id].depth) + nodeW + (colW - nodeW) / 2} V${ny(c)} H${nx(tree.nodes[c].depth)}`} />
            {/each}
          {/if}
        {/each}
        {#each p.exists as id (id)}
          {@const nd = tree.nodes[id]}
          {@const isSplit = p.done.has(id)}
          <g data-testid={`tc-node-${id}`}>
            <rect class={`node ${isSplit ? 'inner' : majority(nd) === 0 ? 'ra' : 'rb'} ${id === lastId ? 'newest' : ''}`} x={nx(nd.depth)} y={ny(id) - nodeH / 2} width={nodeW} height={nodeH} rx="4" />
            {#if !isSplit}
              {#if majority(nd) === 0}<circle class="pt a" cx={nx(nd.depth) + 7} cy={ny(id)} r="3" />{:else}<path class="pt b" d={tri(nx(nd.depth) + 7, ny(id), 4)} />{/if}
              <text class="nl" x={nx(nd.depth) + 13} y={ny(id) + 3.6}>{nodeLabel(id)}</text>
            {:else}
              <text class="nl" x={nx(nd.depth) + nodeW / 2} y={ny(id) + 3.6} text-anchor="middle">{nodeLabel(id)}</text>
            {/if}
          </g>
        {/each}
      </svg>
      <p class="widget-hint tiny">Upper branch: the answer is yes (≤). Lower branch: no. A is the circle class and B the triangle class; counts are training points.</p>
    </div>
  </div>

  <div class="legend">
    <span class="sw"><svg width="14" height="14" aria-hidden="true"><circle class="pt a" cx="7" cy="7" r="4.2" /></svg> class A</span>
    <span class="sw"><svg width="16" height="14" aria-hidden="true"><path class="pt b" d={tri(8, 7, 5.4)} /></svg> class B</span>
    <span class="sw"><svg width="18" height="18" aria-hidden="true"><circle class="ring" cx="9" cy="9" r="7" /></svg> wrong in the current tree</span>
    <span class="sw"><svg width="22" height="14" aria-hidden="true"><line class="cut newest" x1="2" y1="7" x2="20" y2="7" /></svg> newest cut</span>
  </div>

  <p class={`status ${shown === total ? 'good' : 'ok'}`} aria-live="polite" data-testid="tc-status">{status}</p>

  <div class="widget-controls two">
    <Slider label="Maximum depth" bind:value={maxDepth} min={1} max={MAX_DEPTH} step={1} digits={0} oninput={touch} />
    <div class="crit" role="radiogroup" aria-label="Impurity measure">
      <span class="clabel">Impurity measure</span>
      <label class="chk"><input type="radio" name="crit" value="gini" bind:group={crit} data-testid="tc-gini" onchange={touch} /> Gini</label>
      <label class="chk"><input type="radio" name="crit" value="entropy" bind:group={crit} data-testid="tc-entropy" onchange={touch} /> Entropy</label>
    </div>
  </div>
  {#if animOK}
    <div class="widget-row" role="group" aria-label="Growing controls">
      <button type="button" class="btn btn-small" data-testid="tc-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>
      <button type="button" class="btn btn-small" data-testid="tc-step" onclick={next} disabled={step !== null && step >= total}>Step</button>
      <button type="button" class="btn btn-small" data-testid="tc-restart" onclick={restart} disabled={step === 0}>Start over</button>
      <button type="button" class="btn btn-small" data-testid="tc-all" onclick={showAll} disabled={step === null}>Show the whole tree</button>
    </div>
  {:else}
    <p class="widget-hint" data-testid="tc-lite-note">Lite Mode or reduced motion is on, so the finished tree is shown at once and there is no Play button.</p>
  {/if}

  <div class="readouts two" data-testid="tc-readouts">
    <div>splits so far = <b data-testid="tc-nsplits">{shown}</b> of {total}</div>
    <div>leaves = <b data-testid="tc-leaves">{p.leaves.length}</b></div>
    <div>{unit} impurity of the root = <b>{fmt(rootImp, 3)}</b></div>
    <div>weighted impurity of the leaves = <b data-testid="tc-leafimp">{fmt(leafImp, 3)}</b></div>
    <div class="full">training accuracy = <b data-testid="tc-acc">{fmt(p.accuracy, 3)}</b> ({p.correct} of {N})</div>
  </div>
  <p class="widget-hint">The 40 points are made up. Class B is mostly where x₁ + x₂ is above 10, but 2 labels were flipped at random. Training accuracy is measured on these same points. Each split looks at one feature, so every cut is a straight horizontal or vertical line.</p>
</div>

<style>
  .panes { display: grid; gap: 0.7rem; align-items: start; }
  @media (min-width: 50rem) { .panes { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
  .stage { max-width: 460px; margin: 0.2rem auto 0; width: 100%; }
  .treebox { max-width: 460px; margin: 0 auto; width: 100%; }
  svg { display: block; margin: 0 auto; max-width: 100%; height: auto; font-family: var(--font-sans); }
  .frame { fill: none; stroke: var(--text-muted); stroke-width: 1; }
  .region.ra, .node.ra { fill: color-mix(in srgb, var(--c-value) 20%, var(--bg-elev)); }
  .region.rb, .node.rb { fill: color-mix(in srgb, var(--c-second) 20%, var(--bg-elev)); }
  .node { stroke: var(--text-muted); stroke-width: 1; }
  .node.inner { fill: var(--bg-sunken); }
  .node.newest { stroke: var(--text); stroke-width: 2.6; }
  .edge { fill: none; stroke: var(--text-muted); stroke-width: 1.2; }
  .pt.a { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1; }
  .pt.b { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1; }
  .ring { fill: none; stroke: var(--text); stroke-width: 1.6; }
  .cut { stroke: var(--text); stroke-width: 1.6; }
  .cut.newest { stroke-width: 3.6; }
  .tick { fill: var(--text-muted); font-size: 11px; font-variant-numeric: tabular-nums; }
  .axis { fill: var(--text); font-size: 13px; font-style: italic; font-weight: 700; }
  .nl { fill: var(--text); font-size: 10.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.3rem 0.9rem; font-size: 0.8rem; color: var(--text-muted); margin-top: 0.4rem; }
  .sw { display: inline-flex; align-items: center; gap: 0.35rem; }
  .sw svg { flex: none; margin: 0; }
  .tiny { text-align: center; }
  .crit { display: flex; flex-wrap: wrap; align-items: center; gap: 0.1rem 1rem; }
  .clabel { font-size: 0.9rem; font-weight: 600; flex-basis: 100%; }
  .chk { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.9rem; min-height: 44px; }
  .chk input { width: 20px; height: 20px; accent-color: var(--accent); }
  .readouts div { overflow-wrap: anywhere; }
</style>
