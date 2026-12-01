<script lang="ts">
  // P3.A4: k-fold cross-validation. The 40 examples are grouped into k blocks (folds). Each row is one round: that round's
  // validation fold is outlined and the other folds are used for training. Scores appear as the rotation reaches each row.
  // Lite Mode (or reduced motion) shows every round at once and hides Play and Step.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { N, K_MIN, K_MAX, LABELS, runCV, meanSd } from './splitsKFoldFns';

  let { initialK = 5 }: { initialK?: number } = $props();

  let k = $state(initialK);
  let shuffle = $state(true);
  let stratify = $state(false);
  let seed = $state(1);
  let lite = $state(false);
  let reduced = $state(false);
  let step = $state(0);            // 0: every round shown; 1..k: the rotation has reached this round
  let playing = $state(false);
  let W = $state(360);
  let timer: ReturnType<typeof setInterval> | undefined;
  const animOK = $derived(!lite && !reduced);

  const cv = $derived(runCV(k, shuffle, stratify, seed));
  const shown = $derived(step === 0 || !animOK ? k : step);          // rounds with a score so far
  const stats = $derived(meanSd(cv.folds.slice(0, shown).map((f) => f.acc)));
  const complete = $derived(shown === k);
  // the cells of every fold, in a fixed order inside each fold (common class first)
  const members = $derived(Array.from({ length: k }, (_, f) => cv.assign.map((a, i) => (a === f ? i : -1)).filter((i) => i >= 0)));
  const rareCounts = $derived(cv.folds.map((f) => f.nRare));
  const noRare = $derived(cv.folds.filter((f) => f.missingClass).length);
  const sizes = $derived(cv.folds.map((f) => f.nVal));

  function stop() { clearInterval(timer); timer = undefined; playing = false; }
  function reset() { stop(); step = 0; }
  function next() {
    if (!animOK) return;
    stop();
    step = step === 0 ? 1 : step >= k ? 0 : step + 1;
  }
  function play() {
    if (!animOK) return;
    if (playing) { stop(); return; }
    step = step === 0 || step >= k ? 1 : step;
    playing = true;
    timer = setInterval(() => {
      if (step >= k) { reset(); return; }
      step += 1;
    }, 900);
  }
  const touch = () => reset();

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) reset(); };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => { window.removeEventListener('lml-lite-change', readLite); clearInterval(timer); };
  });

  // ---------------------------------------------------------------- drawing
  const labW = 22, scoreW = 46, gap = 3, rowH = 28, top = 6;
  const Wp = $derived(Math.max(300, Math.min(W > 60 ? W : 360, 640)));
  const inner = $derived(Wp - labW - scoreW - 6);
  const cell = $derived((inner - gap * (k - 1)) / N);
  const blockX = $derived(members.map((_, f) => labW + f * gap + members.slice(0, f).reduce((s, m) => s + m.length, 0) * cell));
  const H = $derived(top * 2 + k * rowH);
  const cellX = (f: number, pos: number) => blockX[f] + pos * cell;
  const rowOpacity = (r: number) => (step !== 0 && animOK && r + 1 > step ? 0.3 : 1);

  const scoreText = $derived(cv.folds.map((f, r) => (r + 1 > shown ? '' : fmt(f.acc, 2))));
  const status = $derived.by(() => {
    if (!complete) return { cls: 'ok', text: `Round ${shown} of ${k}: fold ${shown} is held out (outlined), the model is fitted on the other ${N - sizes[shown - 1]} examples and scored on the ${sizes[shown - 1]} held-out ones. Mean so far ${fmt(stats.mean, 3)}.` };
    const parts = [`Mean accuracy ${fmt(stats.mean, 3)}, sample standard deviation of the ${k} fold scores ${fmt(stats.sd, 3)}.`];
    if (noRare > 0) parts.push(`In ${noRare} round${noRare === 1 ? '' : 's'} the training folds hold no rare-class example or no common-class example at all, so the model can only guess the class it has seen.`);
    else if (!stratify && rareCounts.some((c) => c === 0)) parts.push('At least one validation fold has no rare-class example, so its score says nothing about that class.');
    return { cls: noRare > 0 ? 'bad' : 'good', text: parts.join(' ') };
  });
  const ariaChart = $derived(`Cross-validation with k = ${k} folds of ${N} examples. Fold accuracies: ${cv.folds.slice(0, shown).map((f) => fmt(f.acc, 2)).join(', ')}. Rare-class examples per validation fold: ${rareCounts.join(', ')}.`);
</script>

<div class="widget kfold" data-k={k} data-lite={lite} data-step={step} data-playing={playing}>
  <div class="stage" bind:clientWidth={W}>
    <svg viewBox={`0 0 ${Wp} ${H}`} width={Wp} height={H} role="img" aria-label={ariaChart} data-testid="kf-chart">
      {#each cv.folds as f, r (f.fold)}
        <g class="row" opacity={rowOpacity(r)} data-testid={`kf-row-${r + 1}`} data-active={step === r + 1 && animOK}>
          {#if step === r + 1 && animOK}<rect class="active-band" x="0" y={top + r * rowH + 1} width={Wp} height={rowH - 2} rx="4" />{/if}
          <text class="lab" x={labW - 5} y={top + r * rowH + rowH / 2 + 4} text-anchor="end">{r + 1}</text>
          {#each members as m, fi (fi)}
            {#each m as ex, pos (ex)}
              {@const rare = LABELS[ex] === 1}
              <rect class={`cell ${rare ? 'rare' : 'common'} ${fi === r ? 'is-val' : 'is-train'}`}
                x={cellX(fi, pos)} y={top + r * rowH + (rare ? 5 : 9)} width={Math.max(cell - 0.8, 1.4)} height={rare ? 18 : 10} />
            {/each}
          {/each}
          <rect class="val-box" x={blockX[r] - 1.5} y={top + r * rowH + 2.5} width={members[r].length * cell + 1} height={rowH - 5} rx="3" />
          <text class="score" x={Wp - 2} y={top + r * rowH + rowH / 2 + 4} text-anchor="end" data-testid={`kf-score-${r + 1}`}>{scoreText[r]}</text>
        </g>
      {/each}
    </svg>
  </div>
  <div class="legend">
    <span class="sw"><svg width="14" height="16" aria-hidden="true"><rect x="3" y="3" width="8" height="10" class="cell common is-val" /></svg> common class</span>
    <span class="sw"><svg width="14" height="22" aria-hidden="true"><rect x="3" y="2" width="8" height="18" class="cell rare is-val" /></svg> rare class (tall)</span>
    <span class="sw"><svg width="24" height="18" aria-hidden="true"><rect x="2" y="2" width="20" height="14" rx="3" class="val-box" /></svg> validation fold</span>
    <span class="sw"><svg width="14" height="16" aria-hidden="true"><rect x="3" y="3" width="8" height="10" class="cell common is-train" /></svg> training (faded)</span>
  </div>

  <p class={`status ${status.cls}`} aria-live="polite" data-testid="kf-status">{status.text}</p>

  <div class="widget-controls two">
    <Slider label="Number of folds k" bind:value={k} min={K_MIN} max={K_MAX} step={1} digits={0} oninput={touch} />
    <Slider label={shuffle ? 'Seed (which random shuffle)' : 'Seed (used only when shuffling)'} bind:value={seed} min={1} max={20} step={1} digits={0} oninput={touch} />
  </div>
  <div class="widget-row opts" role="group" aria-label="Options">
    <label class="chk"><input type="checkbox" bind:checked={shuffle} data-testid="kf-shuffle" onchange={touch} /> Shuffle first</label>
    <label class="chk"><input type="checkbox" bind:checked={stratify} data-testid="kf-stratify" onchange={touch} /> Stratify by class</label>
  </div>
  {#if animOK}
    <div class="widget-row" role="group" aria-label="Rotation controls">
      <button type="button" class="btn btn-small" data-testid="kf-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>
      <button type="button" class="btn btn-small" data-testid="kf-step" onclick={next}>Step</button>
      <button type="button" class="btn btn-small" data-testid="kf-all" onclick={reset} disabled={step === 0}>Show all rounds</button>
    </div>
  {:else}
    <p class="widget-hint" data-testid="kf-lite-note">Lite Mode or reduced motion is on, so every round is shown at once and there is no Play button.</p>
  {/if}

  <div class="readouts two" data-testid="kf-readouts">
    <div>mean accuracy = <b data-testid="kf-mean">{fmt(stats.mean, 3)}</b></div>
    <div>standard deviation = <b data-testid="kf-sd">{fmt(stats.sd, 3)}</b></div>
    <div class="full">fold scores: <b data-testid="kf-list">{cv.folds.slice(0, shown).map((f) => fmt(f.acc, 2)).join(', ')}</b></div>
    <div class="full">fold sizes: {sizes.join(', ')}</div>
    <div class="full">rare-class examples in each validation fold (12 in all): <b data-testid="kf-rare">{rareCounts.join(', ')}</b></div>
  </div>
  <p class="widget-hint">The data are 40 made-up points with two features: 28 of the common class and 12 of the rare class, stored with the common class first, as in a file sorted by label. The model is a nearest-centroid classifier and the score is accuracy. The standard deviation divides by k − 1.</p>
</div>

<style>
  .stage { max-width: 640px; margin: 0.2rem auto 0; }
  svg { display: block; margin: 0 auto; max-width: 100%; font-family: var(--font-sans); }
  .lab { fill: var(--text-muted); font-size: 12px; font-weight: 700; }
  .score { fill: var(--text); font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .cell.common { fill: var(--c-value); }
  .cell.rare { fill: var(--c-second); }
  .cell.is-train { opacity: 0.32; }
  .cell.is-val { opacity: 1; }
  .val-box { fill: none; stroke: var(--text); stroke-width: 2; }
  .active-band { fill: color-mix(in srgb, var(--accent) 14%, transparent); }
  .legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.3rem 0.9rem; font-size: 0.8rem; color: var(--text-muted); margin-top: 0.4rem; }
  .sw { display: inline-flex; align-items: center; gap: 0.35rem; }
  .sw svg { flex: none; margin: 0; }
  .opts { gap: 0.4rem 1.2rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.9rem; min-height: 44px; }
  .chk input { width: 20px; height: 20px; accent-color: var(--accent); }
  .readouts div { overflow-wrap: anywhere; }
</style>
