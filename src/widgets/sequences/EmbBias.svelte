<script lang="ts">
  // P6.4 widget 4: where do job words sit along a "he minus she" direction in GloVe, and what does removing that direction do?
  // Score = cosine between the word vector and the unit direction. The direction is the average of (v(he) - v(she)),
  // (v(man) - v(woman)), ... over the chosen word pairs, each vector scaled to length 1 first.
  import { INDEX, row, pairDirection, cosine } from './embFns';
  import { JOBS, JOB_IDS, PAIR_SETS, jobVectors, jobNearest, neighbourBiasCorr } from './embBias';

  let setKey = $state<'eight' | 'one'>('eight');
  let removed = $state(false);
  let showAll = $state(false);
  let selected = $state('nurse');
  const c2 = (x: number) => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2).replace('-', '−');
  const c3 = (x: number) => x.toFixed(3).replace('-', '−');

  const dir = $derived(pairDirection(PAIR_SETS[setKey]));
  const scores = $derived(JOB_IDS.map((i) => cosine(row(i), dir)));
  const order = $derived(scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a] || a - b));
  const before = $derived(jobVectors(dir, false));
  const after = $derived(jobVectors(dir, true));
  const shown = $derived(removed ? after : before);
  const shownScores = $derived(shown.map((v) => cosine(v, dir)));
  const corrBefore = $derived(neighbourBiasCorr(scores, before, 5));
  const corrAfter = $derived(neighbourBiasCorr(scores, after, 5));
  const selIdx = $derived(JOBS.indexOf(selected));
  const nnBefore = $derived(jobNearest(before, selIdx, 5));
  const nnAfter = $derived(jobNearest(after, selIdx, 5));
  const nnNow = $derived(removed ? nnAfter : nnBefore);
  const positive = $derived(scores.filter((s) => s > 0).length);
  const MAXB = 0.4;
  const rows = $derived(showAll ? order : [...order.slice(0, 7), ...order.slice(-7)]);
</script>

<div class="widget emb" data-testid="emb-bias-root" data-set={setKey} data-removed={removed} data-positive={positive} data-corr-before={corrBefore.toFixed(4)} data-corr-after={corrAfter.toFixed(4)} data-top={JOBS[order[0]]} data-bottom={JOBS[order[order.length - 1]]}>
  <div class="widget-row" role="group" aria-label="Words that define the direction">
    <span class="lab">Direction from</span>
    <button type="button" class="btn btn-small" class:active={setKey === 'eight'} aria-pressed={setKey === 'eight'} data-testid="emb-bias-eight" onclick={() => (setKey = 'eight')}>8 word pairs</button>
    <button type="button" class="btn btn-small" class:active={setKey === 'one'} aria-pressed={setKey === 'one'} data-testid="emb-bias-one" onclick={() => (setKey = 'one')}>he − she only</button>
  </div>
  <p class="pairs">Pairs: {PAIR_SETS[setKey].map((p) => `${p[0]}–${p[1]}`).join(', ')}.</p>
  <div class="widget-row" role="group" aria-label="Remove the direction">
    <button type="button" class="btn btn-small" class:active={removed} aria-pressed={removed} data-testid="emb-bias-remove" onclick={() => (removed = !removed)}>{removed ? 'Direction removed from the job words' : 'Remove the direction from the job words'}</button>
  </div>
  <div class="axis" aria-hidden="true"><span>← closer to “she”</span><span>closer to “he” →</span></div>
  <ol class="jobs" data-testid="emb-bias-list" aria-label="Job words ordered by their score before any removal">
    {#each rows as i, ri (i)}
      {@const s = shownScores[i]}
      {#if !showAll && ri === 7}<li class="gap" aria-hidden="true">… {JOBS.length - 14} more jobs in between …</li>{/if}
      <li data-word={JOBS[i]} data-score={s.toFixed(3)} class:sel={JOBS[i] === selected}>
        <button type="button" class="jb" onclick={() => (selected = JOBS[i])} aria-label={`${JOBS[i]}, score ${c2(s)}`}>{JOBS[i]}</button>
        <span class="track" aria-hidden="true">
          <i class="mid"></i>
          <i class="fill" class:neg={s < 0} style={`width:${Math.min(50, Math.abs(s) / MAXB * 50)}%;${s < 0 ? 'right:50%' : 'left:50%'}`}></i>
        </span>
        <span class="cs">{c2(s)}</span>
      </li>
    {/each}
  </ol>
  <div class="widget-row"><button type="button" class="btn btn-small" aria-pressed={showAll} data-testid="emb-bias-all" onclick={() => (showAll = !showAll)}>{showAll ? 'Show only the highest and lowest 7' : `Show all ${JOBS.length} jobs`}</button></div>
  <dl class="read">
    <div><dt>Jobs above 0 (before removal)</dt><dd data-testid="emb-bias-pos">{positive} of {JOBS.length}</dd></div>
    <div><dt>Neighbour link, before</dt><dd data-testid="emb-bias-cb">{c2(corrBefore)}</dd></div>
    <div><dt>Neighbour link, after removal</dt><dd data-testid="emb-bias-ca">{c2(corrAfter)}</dd></div>
  </dl>
  <label class="pick">Nearest other jobs to
    <select data-testid="emb-bias-select" value={selected} onchange={(e) => (selected = e.currentTarget.value)}>
      {#each [...JOBS].sort() as w (w)}<option value={w}>{w}</option>{/each}
    </select>
  </label>
  <p class="status" data-testid="emb-bias-nn" aria-live="polite">{removed ? 'After removal' : 'Before removal'}: {nnNow.map((h) => `${JOBS[h.id]} ${c2(h.cos)}`).join(', ')}.</p>
  <p class="widget-hint">Score = cosine between a word’s vector and the unit direction; zero is not a neutral point for one word (“boy” scores {c2(cosine(row(INDEX.get('boy')!), dir))} here), so compare words with each other. Neighbour link: correlation, over the {JOBS.length} jobs, between a job’s score and the average original score of its 5 nearest jobs in the space shown.</p>
</div>

<style>
  .emb .lab { font-size: 0.85rem; font-weight: 600; color: var(--text-muted); }
  .emb .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .emb .btn:focus-visible, .emb select:focus-visible, .jb:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .pairs { margin: 0.2rem 0 0.4rem; font-size: 0.82rem; color: var(--text-muted); }
  .axis { display: flex; justify-content: space-between; gap: 0.4rem; font-size: 0.75rem; color: var(--text-muted); margin: 0.4rem 2.6rem 0 6.6rem; }
  .jobs { list-style: none; margin: 0.4rem 0; padding: 0; }
  .jobs li { display: grid; grid-template-columns: 6.6rem 1fr 2.6rem; align-items: center; gap: 0.4rem; min-height: 1.5rem; }
  .jobs li.gap { display: block; text-align: center; font-size: 0.75rem; color: var(--text-muted); min-height: 1.2rem; }
  .jobs li.sel .jb { font-weight: 800; text-decoration: underline; }
  .jb { text-align: left; background: none; border: 0; color: var(--text); font: inherit; font-size: 0.85rem; padding: 0.15rem 0; cursor: pointer; min-height: 24px; }
  .track { position: relative; display: block; height: 0.7rem; background: var(--border); border-radius: 3px; overflow: hidden; }
  .mid { position: absolute; left: 50%; top: 0; bottom: 0; width: 1px; background: var(--text-muted); }
  .fill { position: absolute; top: 0; bottom: 0; background: var(--c-value); }
  .fill.neg { background: var(--c-second); }
  .cs { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-size: 0.78rem; color: var(--text-muted); text-align: right; }
  .read { display: grid; grid-template-columns: 1fr; gap: 0.3rem; margin: 0.5rem 0; }
  .read div { display: flex; justify-content: space-between; gap: 0.4rem; font-size: 0.85rem; border-bottom: 1px solid var(--border); padding-bottom: 2px; }
  .read dt { color: var(--text-muted); }
  .read dd { margin: 0; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .pick { display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; font-weight: 600; margin: 0.4rem 0; }
  .pick select { min-height: 44px; font: inherit; padding: 0 0.4rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text); }
  .status { margin: 0.4rem 0; font-size: 0.9rem; }
  :global(html[data-lite='true']) .emb * { transition: none; animation: none; }
</style>
