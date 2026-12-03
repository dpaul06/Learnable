<script lang="ts">
  // P6.3 signature widget: train a skip-gram model with negative sampling (2 numbers per word) in the browser and
  // watch the word vectors move. One epoch is one pass over a generated corpus of 300 short sentences. Every epoch
  // is stored, so the slider can go back. Lite Mode and reduced motion show the start and the end only.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import { fmt } from '../kit/math';
  import {
    GROUPS, VOCAB, CORPUS, EPOCHS, DEFAULT_CONFIG, createTrainer, runEpoch, neighbours, groupCosines,
    nearestInGroup, groupIds, type Config, type Trainer,
  } from './w2vFns';

  const ids = groupIds(VOCAB);
  const groupOf = new Map<number, number>();
  GROUPS.forEach((g, gi) => g.words.forEach((w) => groupOf.set(VOCAB.index.get(w)!, gi)));
  const COLORS = ['var(--c-value)', 'var(--c-second)', 'var(--c-good)'];
  const SHAPE_ICON = ['●', '■', '▲'];
  const V = VOCAB.words.length;
  const c2 = (x: number) => x.toFixed(2).replace('-', '\u2212');
  const nContent = ids.length;

  let cfg = $state<Config>({ ...DEFAULT_CONFIG });
  let tr = $state.raw<Trainer>(createTrainer({ ...DEFAULT_CONFIG }));
  let shown = $state(0); // epoch on display (0 to tr.epoch)
  let done = $state(0); // epochs computed
  let playing = $state(false);
  let busy = $state(false);
  let selected = $state(VOCAB.index.get('cat')!);
  let lite = $state(false);
  let reduced = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let runToken = 0;
  let playBtn: HTMLButtonElement | undefined = $state();

  const animOK = $derived(!lite && !reduced);
  const vec = $derived(tr.snaps[Math.min(shown, tr.snaps.length - 1)]);
  const lossShown = $derived(shown > 0 ? tr.loss[shown - 1] : null);
  const gc = $derived(groupCosines(vec, VOCAB));
  const nn = $derived(nearestInGroup(vec, VOCAB));
  const near = $derived(neighbours(vec, selected, ids, 5));
  const extent = $derived.by(() => {
    let m = 0;
    for (let e = 0; e < done + 1 && e < tr.snaps.length; e++) {
      const s = tr.snaps[e];
      for (let i = 0; i < V; i++) m = Math.max(m, Math.abs(s[2 * i]), Math.abs(s[2 * i + 1]));
    }
    return Math.max(1, Math.ceil(m * 1.2 * 2) / 2);
  });
  const path = $derived.by(() => {
    const pts: [number, number][] = [];
    for (let e = 0; e <= shown && e < tr.snaps.length; e++) pts.push([tr.snaps[e][2 * selected], tr.snaps[e][2 * selected + 1]]);
    return pts;
  });
  const posData = $derived(JSON.stringify(ids.map((i) => [VOCAB.words[i], +vec[2 * i].toFixed(4), +vec[2 * i + 1].toFixed(4)])));
  const status = $derived(
    shown === 0 ? 'Epoch 0: the numbers are random, so the words form a small blob.'
      : shown >= EPOCHS ? `Epoch ${EPOCHS}: training is finished.`
      : `Epoch ${shown} of ${EPOCHS}.`);

  function stop() {
    playing = false;
    runToken++;
    if (timer) clearInterval(timer);
    timer = undefined;
  }
  function advance(n = 1) {
    for (let i = 0; i < n && done < EPOCHS; i++) { runEpoch(tr); done = tr.epoch; }
  }
  function fresh(next: Config) {
    stop();
    busy = false;
    cfg = next;
    tr = createTrainer(next);
    done = 0;
    shown = 0;
  }
  function set<K extends keyof Config>(key: K, v: Config[K]) { fresh({ ...cfg, [key]: v }); }
  function step() {
    stop();
    if (shown < done) shown += 1;
    else if (done < EPOCHS) { advance(1); shown = done; }
  }
  function tick() {
    if (shown < done) shown += 1;
    else if (done < EPOCHS) { advance(1); shown = done; }
    if (shown >= EPOCHS) stop();
  }
  function play() {
    if (playing) { stop(); return; }
    if (shown >= EPOCHS) { shown = 0; }
    playing = true;
    timer = setInterval(tick, 90);
  }
  // Compute the remaining epochs in small chunks so that the page stays responsive, then show the last one.
  async function toEnd() {
    stop();
    const mine = ++runToken;
    busy = true;
    while (done < EPOCHS && mine === runToken) {
      advance(5);
      await new Promise((r) => setTimeout(r, 0));
    }
    if (mine === runToken) { shown = done; busy = false; }
  }
  function toStart() { stop(); shown = 0; }
  function onSlide(e: Event) { stop(); shown = Number((e.currentTarget as HTMLInputElement).value); }

  // Label placement: try a few positions next to each marker and skip a label that would cover another one.
  type Box = { x0: number; y0: number; x1: number; y1: number };
  const hit = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  function placeLabels(pts: { id: number; x: number; y: number }[], left: number, right: number, top: number, bottom: number) {
    const marks = pts.map((p) => ({ id: p.id, x0: p.x - 9, y0: p.y - 9, x1: p.x + 9, y1: p.y + 9 }));
    const placed: Box[] = [];
    const out: { id: number; x: number; y: number; anchor: string }[] = [];
    const order = [...pts].sort((a, b) => (a.id === selected ? -1 : b.id === selected ? 1 : 0));
    for (const p of order) {
      const tw = VOCAB.words[p.id].length * 6.8 + 4;
      const tries: [number, number, string][] = [
        [p.x + 11, p.y + 4, 'start'], [p.x - 11, p.y + 4, 'end'], [p.x, p.y - 12, 'middle'], [p.x, p.y + 22, 'middle'],
        [p.x + 9, p.y - 11, 'start'], [p.x - 9, p.y - 11, 'end'], [p.x + 9, p.y + 20, 'start'], [p.x - 9, p.y + 20, 'end'],
      ];
      for (const [x, y, a] of tries) {
        const x0 = a === 'start' ? x : a === 'end' ? x - tw : x - tw / 2;
        const box = { x0, y0: y - 10, x1: x0 + tw, y1: y + 4 };
        if (box.x0 < left || box.x1 > right || box.y0 < top || box.y1 > bottom) continue;
        if (placed.some((t) => hit(box, t)) || marks.some((m) => m.id !== p.id && hit(box, m))) continue;
        placed.push(box);
        out.push({ id: p.id, x, y, anchor: a });
        break;
      }
    }
    return out;
  }

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; };
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; };
    readLite(); readMq();
    window.addEventListener('lml-lite-change', readLite);
    mq.addEventListener('change', readMq);
    return () => { stop(); window.removeEventListener('lml-lite-change', readLite); mq.removeEventListener('change', readMq); };
  });
</script>

<div class="widget w2v" data-testid="w2v-root" data-epoch={shown} data-done={done} data-playing={playing} data-lite={lite} data-window={cfg.window} data-k={cfg.k} data-sub={cfg.subsample} data-start={cfg.start} data-selected={VOCAB.words[selected]} data-loss={lossShown === null ? '' : lossShown.toFixed(4)} data-same={gc.same.toFixed(4)} data-diff={gc.diff.toFixed(4)} data-nn={nn.toFixed(4)} data-pairs={shown > 0 ? tr.pairs[shown - 1] : ''} data-pos={posData}>
  <Plot x={[-extent, extent]} y={[-extent, extent]} aspect={1} minHeight={260} maxHeight={430} pad={{ top: 10, right: 12, bottom: 24, left: 34 }} axesAtZero grid label={`Each of 15 words is a point at its two numbers. Animals are circles, foods squares and places triangles. Epoch ${shown}: the nearest word to ${VOCAB.words[selected]} is ${VOCAB.words[near[0].id]}.`}>
    {#snippet children(s)}
      {@const pts = ids.map((i) => ({ id: i, x: s.sx(vec[2 * i]), y: s.sy(vec[2 * i + 1]) }))}
      {@const labels = placeLabels(pts, s.box.left, s.box.right, s.box.top, s.box.bottom)}
      {#if path.length > 1}
        <polyline class="trail" points={path.map(([a, b]) => `${s.sx(a)},${s.sy(b)}`).join(' ')} />
      {/if}
      {#each Array(V) as _, i (i)}
        {#if !groupOf.has(i)}<circle class="fn" cx={s.sx(vec[2 * i])} cy={s.sy(vec[2 * i + 1])} r="2.5" />{/if}
      {/each}
      {#each pts as p (p.id)}
        {@const g = groupOf.get(p.id)!}
        {@const sel = p.id === selected}
        {@const r = sel ? 7 : 5}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <g class="mk" class:sel onclick={() => (selected = p.id)} style={`color:${COLORS[g]}`} data-testid="w2v-pt" data-word={VOCAB.words[p.id]}>
          {#if g === 0}<circle cx={p.x} cy={p.y} {r} />
          {:else if g === 1}<rect x={p.x - r} y={p.y - r} width={2 * r} height={2 * r} />
          {:else}<polygon points={`${p.x},${p.y - r - 1} ${p.x - r - 1},${p.y + r} ${p.x + r + 1},${p.y + r}`} />{/if}
          <circle class="hit" cx={p.x} cy={p.y} r="14" />
        </g>
      {/each}
      {#each labels as l (l.id)}
        <text class="lbl" class:sel={l.id === selected} x={l.x} y={l.y} text-anchor={l.anchor} data-testid="w2v-lbl">{VOCAB.words[l.id]}</text>
      {/each}
    {/snippet}
  </Plot>
  <p class="legend" aria-hidden="true">
    {#each GROUPS as g, gi (g.key)}<span style={`color:${COLORS[gi]}`}>{SHAPE_ICON[gi]}</span> {g.label}{' '}{/each}
    <span class="grey">• other words (not labelled)</span>
  </p>

  <div class="widget-row" role="group" aria-label="Training controls">
    {#if animOK}
      <button type="button" class="btn btn-small btn-primary" data-testid="w2v-play" bind:this={playBtn} onclick={play} disabled={busy}>{playing ? 'Pause' : shown >= EPOCHS ? 'Play again' : 'Play'}</button>
      <button type="button" class="btn btn-small" data-testid="w2v-step" onclick={step} disabled={busy || (shown >= EPOCHS)}>Step (1 epoch)</button>
    {/if}
    <button type="button" class="btn btn-small" class:btn-primary={!animOK} data-testid="w2v-end" onclick={toEnd} disabled={busy || shown >= EPOCHS && done >= EPOCHS}>{busy ? 'Training…' : animOK ? 'Train to the end' : `Show epoch ${EPOCHS}`}</button>
    {#if !animOK}<button type="button" class="btn btn-small" data-testid="w2v-start" onclick={toStart} disabled={shown === 0}>Show epoch 0</button>{/if}
    <button type="button" class="btn btn-small" data-testid="w2v-reset" onclick={() => fresh({ ...cfg })}>Reset</button>
  </div>
  <label class="slide">Epoch shown
    <input type="range" min="0" max={done} step="1" value={shown} data-testid="w2v-slide" aria-valuetext={`epoch ${shown} of ${done} trained`} oninput={onSlide} disabled={done === 0 || busy} />
    <b>{shown}</b>
  </label>
  <p class="status" aria-live="polite" data-testid="w2v-status">{status}</p>

  <div class="widget-row" role="group" aria-label="Window size (words on each side)">
    <span class="lab">Window</span>
    {#each [1, 2, 3] as n (n)}<button type="button" class="btn btn-small" class:active={cfg.window === n} aria-pressed={cfg.window === n} data-testid={`w2v-win-${n}`} onclick={() => set('window', n)}>{n}</button>{/each}
    <span class="lab">Negatives k</span>
    {#each [1, 5, 10] as n (n)}<button type="button" class="btn btn-small" class:active={cfg.k === n} aria-pressed={cfg.k === n} data-testid={`w2v-k-${n}`} onclick={() => set('k', n)}>{n}</button>{/each}
  </div>
  <div class="widget-row" role="group" aria-label="Subsampling and starting point">
    <span class="lab">Subsampling</span>
    <button type="button" class="btn btn-small" class:active={cfg.subsample} aria-pressed={cfg.subsample} data-testid="w2v-sub-on" onclick={() => set('subsample', true)}>On</button>
    <button type="button" class="btn btn-small" class:active={!cfg.subsample} aria-pressed={!cfg.subsample} data-testid="w2v-sub-off" onclick={() => set('subsample', false)}>Off</button>
    <span class="lab">Random start</span>
    {#each [0, 1, 2] as n (n)}<button type="button" class="btn btn-small" class:active={cfg.start === n} aria-pressed={cfg.start === n} data-testid={`w2v-start-${n}`} onclick={() => set('start', n)}>{'ABC'[n]}</button>{/each}
  </div>

  <dl class="read" data-testid="w2v-read">
    <div><dt>Loss per pair</dt><dd data-testid="w2v-loss">{lossShown === null ? '–' : fmt(lossShown, 2)}</dd></div>
    <div><dt>Pairs this epoch</dt><dd data-testid="w2v-pairs">{shown > 0 ? tr.pairs[shown - 1] : '–'}</dd></div>
    <div><dt>Mean cosine, same group</dt><dd data-testid="w2v-same">{c2(gc.same)}</dd></div>
    <div><dt>Mean cosine, different groups</dt><dd data-testid="w2v-diff">{c2(gc.diff)}</dd></div>
    <div><dt>Nearest word in the same group</dt><dd data-testid="w2v-nn">{Math.round(nn * nContent)} of {nContent}</dd></div>
  </dl>

  <label class="pick">Nearest words to
    <select data-testid="w2v-select" value={selected} onchange={(e) => (selected = Number(e.currentTarget.value))}>
      {#each GROUPS as g, gi (g.key)}
        <optgroup label={g.label}>{#each g.words as w (w)}<option value={VOCAB.index.get(w)}>{SHAPE_ICON[gi]} {w}</option>{/each}</optgroup>
      {/each}
    </select>
  </label>
  <ol class="near" data-testid="w2v-near" aria-label={`Nearest of the 15 words to ${VOCAB.words[selected]} by cosine`}>
    {#each near as n (n.id)}
      <li data-word={VOCAB.words[n.id]} data-cos={n.cos.toFixed(4)}><span style={`color:${COLORS[groupOf.get(n.id)!]}`} aria-hidden="true">{SHAPE_ICON[groupOf.get(n.id)!]}</span> <b>{VOCAB.words[n.id]}</b> <span class="cs">{c2(n.cos)}</span></li>
    {/each}
  </ol>
  <p class="widget-hint">{VOCAB.words.length} words and {CORPUS.length} sentences ({VOCAB.total} tokens), 2 numbers per word, the same seed gives the same run. Only the 15 words of the three groups can be labelled, and a label that would cover another is left out (pick the word to see it); the other {V - nContent} words are trained too and drawn as grey dots. The picture shows the centre vectors. The neighbour list ranks the 15 group words by cosine.</p>
</div>

<style>
  .w2v .lab { font-size: 0.85rem; font-weight: 600; color: var(--text-muted); }
  .w2v .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .w2v .btn:focus-visible, .w2v select:focus-visible, .w2v input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .mk { cursor: pointer; }
  .mk circle:not(.hit), .mk rect, .mk polygon { fill: currentColor; stroke: var(--bg); stroke-width: 1; }
  .mk.sel circle:not(.hit), .mk.sel rect, .mk.sel polygon { stroke: var(--text); stroke-width: 2; }
  .hit { fill: transparent; stroke: none !important; }
  .fn { fill: var(--c-neutral); opacity: 0.8; }
  .trail { fill: none; stroke: var(--text-muted); stroke-width: 1.2; stroke-dasharray: 3 3; }
  .lbl { fill: var(--text); font-size: 11.5px; paint-order: stroke; stroke: var(--bg); stroke-width: 3px; stroke-linejoin: round; }
  .lbl.sel { font-weight: 700; }
  .legend { margin: 0.2rem 0 0.5rem; font-size: 0.85rem; }
  .grey { color: var(--text-muted); }
  .slide { display: grid; grid-template-columns: auto 1fr 2rem; align-items: center; gap: 0.5rem; margin: 0.4rem 0; font-size: 0.85rem; font-weight: 600; }
  .slide input { width: 100%; min-height: 44px; }
  .slide b { font-variant-numeric: tabular-nums; text-align: right; }
  .status { margin: 0.3rem 0; font-size: 0.9rem; }
  .read { display: grid; grid-template-columns: 1fr 1fr; gap: 0.3rem 0.8rem; margin: 0.5rem 0; }
  .read div { display: flex; justify-content: space-between; gap: 0.4rem; font-size: 0.85rem; border-bottom: 1px solid var(--border); padding-bottom: 2px; }
  .read dt { color: var(--text-muted); }
  .read dd { margin: 0; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .pick { display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; font-weight: 600; margin: 0.4rem 0; }
  .pick select { min-height: 40px; font: inherit; padding: 0 0.4rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text); }
  .near { margin: 0; padding-left: 1.4rem; font-size: 0.9rem; columns: 1; }
  .near li { margin: 0.15rem 0; }
  .cs { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-size: 0.8rem; color: var(--text-muted); margin-left: 0.3rem; }
  @media (max-width: 480px) { .read { grid-template-columns: 1fr; } }
  :global(html[data-lite='true']) .w2v * { transition: none; animation: none; }
</style>
