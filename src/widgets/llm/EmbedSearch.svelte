<script lang="ts">
  // P10.E4: search a small corpus of 84 passages with 22 prepared queries. Every score was computed ahead of time
  // (scripts/p10-e4/build.py); the page only sorts them. Left list: a meaning method; right list: BM25 keywords.
  import { DATA, KIND_LABEL, METHOD_LABEL, fmtScore, firstRelevantRank, ranking, scoresOf, summarise, type Method } from './embedSearchFns';

  const K = 5;
  let qi = $state(0);
  let left = $state<Exclude<Method, 'bm25'>>('mini');
  let view = $state<'lists' | 'map'>('lists');
  let sel = $state(8); // selected passage on the map

  const q = $derived(DATA.queries[qi]);
  const leftRank = $derived(ranking(left, qi));
  const bmRank = $derived(ranking('bm25', qi));
  const leftTop = $derived(leftRank.slice(0, K));
  const bmTop = $derived(bmRank.slice(0, K));
  const leftScores = $derived(scoresOf(left, qi));
  const bmScores = $derived(scoresOf('bm25', qi));
  const leftFirst = $derived(firstRelevantRank(left, qi));
  const bmFirst = $derived(firstRelevantRank('bm25', qi));
  const sumLeft = $derived(summarise(left));
  const sumBm = $derived(summarise('bm25'));
  const nQ = DATA.queries.length;

  const rankText = (r: number | null) => (r === null ? 'not returned' : `#${r}`);
  const f3 = (x: number) => x.toFixed(3);

  // ---- the map
  const MW = 320, MH = 300;
  const mx = (v: number) => MW / 2 + v * 138;
  const my = (v: number) => MH / 2 - v * 128;
  const hue = (t: number) => Math.round((t * 360) / DATA.topics.length);
  const colour = (t: number) => `hsl(${hue(t)} 62% 50%)`;
  const rel = $derived(new Set(q.rel));
  const leftSet = $derived(new Set(leftTop));
  const qpos = $derived(DATA.pca.queries[qi]);

  function pick(ev: PointerEvent) {
    const svg = ev.currentTarget as SVGSVGElement;
    const b = svg.getBoundingClientRect();
    const sx = ((ev.clientX - b.left) / b.width) * MW;
    const sy = ((ev.clientY - b.top) / b.height) * MH;
    let best = -1, bd = 1e9;
    DATA.pca.passages.forEach((p, i) => {
      const d = (mx(p[0]) - sx) ** 2 + (my(p[1]) - sy) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    if (best >= 0 && bd < 22 * 22) sel = best;
  }
  const step = (d: number) => { qi = (qi + d + nQ) % nQ; };
</script>

<div class="es" data-testid="es-root" data-query={qi} data-left={left} data-view={view}>
  <div class="es-q">
    <label for="es-qsel">Query</label>
    <div class="es-qrow">
      <button type="button" class="es-btn" data-testid="es-prev" aria-label="Previous query" onclick={() => step(-1)}>‹</button>
      <select id="es-qsel" class="es-sel" data-testid="es-query" bind:value={qi}>
        {#each DATA.queries as qq, i (i)}<option value={i}>{qq.q}</option>{/each}
      </select>
      <button type="button" class="es-btn" data-testid="es-next" aria-label="Next query" onclick={() => step(1)}>›</button>
    </div>
    <p class="es-kind" data-testid="es-kind">Type: {KIND_LABEL[q.kind]}.</p>
    <p class="es-ans" data-testid="es-answer">Right answer: passage{q.rel.length > 1 ? 's' : ''} {q.rel.join(' and ')} (marked ✓ below).</p>
  </div>

  <div class="es-row" role="group" aria-label="Method on the first list">
    {#each ['mini', 'gpt2', 'hybrid'] as m (m)}
      <button type="button" class="es-pill" aria-pressed={left === m} data-testid={`es-left-${m}`} onclick={() => (left = m as typeof left)}>
        {m === 'mini' ? 'MiniLM' : m === 'gpt2' ? 'GPT-2 mean-pooled' : 'Hybrid'}
      </button>
    {/each}
  </div>
  <div class="es-row" role="group" aria-label="View">
    <button type="button" class="es-pill" aria-pressed={view === 'lists'} data-testid="es-view-lists" onclick={() => (view = 'lists')}>Top {K} lists</button>
    <button type="button" class="es-pill" aria-pressed={view === 'map'} data-testid="es-view-map" onclick={() => (view = 'map')}>2-D map</button>
  </div>

  {#if view === 'lists'}
    <section class="es-list" data-testid="es-list-left" aria-label={`Top ${K} by ${METHOD_LABEL[left]}`}>
      <h4>{METHOD_LABEL[left]}</h4>
      <ol>
        {#each leftTop as p, i (p)}
          <li class:ans={rel.has(p)} class:both={bmTop.includes(p)} data-testid={`es-left-row-${i}`} data-p={p}>
            <span class="rk">{i + 1}</span><span class="sc">{fmtScore(left, leftScores[p])}</span>
            <span class="tags">
              <span class="t-id">#{p}</span>
              {#if rel.has(p)}<b class="t-ans">✓ answer</b>{/if}
              <span class="t-both">{bmTop.includes(p) ? 'in both lists' : 'only here'}</span>
            </span>
            <span class="tx">{DATA.passages[p]}</span>
          </li>
        {/each}
      </ol>
      <p class="es-note" data-testid="es-left-rank">Best answer in this method's full ranking: <b>{rankText(leftFirst)}</b> of {DATA.passages.length}.</p>
    </section>

    <section class="es-list" data-testid="es-list-bm" aria-label={`Top ${K} by BM25 keywords`}>
      <h4>{METHOD_LABEL.bm25}</h4>
      {#if bmTop.length === 0}
        <p class="es-none" data-testid="es-bm-none">No passage shares a word with this query, so BM25 returns nothing.</p>
      {:else}
        <ol>
          {#each bmTop as p, i (p)}
            <li class:ans={rel.has(p)} class:both={leftTop.includes(p)} data-testid={`es-bm-row-${i}`} data-p={p}>
              <span class="rk">{i + 1}</span><span class="sc">{f3(bmScores[p])}</span>
              <span class="tags">
                <span class="t-id">#{p}</span>
                {#if rel.has(p)}<b class="t-ans">✓ answer</b>{/if}
                <span class="t-both">{leftTop.includes(p) ? 'in both lists' : 'only here'}</span>
              </span>
              <span class="tx">{DATA.passages[p]}</span>
            </li>
          {/each}
        </ol>
        {#if bmRank.length < K}<p class="es-note">Only {bmRank.length} passage{bmRank.length === 1 ? '' : 's'} share a word with the query.</p>{/if}
      {/if}
      <p class="es-note" data-testid="es-bm-rank">Best answer in BM25's ranking: <b>{rankText(bmFirst)}</b>{bmFirst === null ? ' (it shares no word with the query)' : ` of ${bmRank.length} passages that match`}.</p>
    </section>
  {:else}
    <section class="es-map" data-testid="es-map-box">
      <svg viewBox={`0 0 ${MW} ${MH}`} class="es-svg" role="img" data-testid="es-map" onpointerdown={pick}
        aria-label="Map of the 84 passages: a PCA projection of their 384 numbers to two. Colour is the topic. The pink diamond is the query, rings mark the top 5 of the first list, squares the right answers.">
        <rect x="0.5" y="0.5" width={MW - 1} height={MH - 1} class="es-frame" />
        {#each DATA.pca.passages as p, i (i)}
          <circle cx={mx(p[0])} cy={my(p[1])} r="4.2" fill={colour(DATA.topic_of[i])} class="es-pt" data-testid={`es-pt-${i}`} />
        {/each}
        {#each leftTop as p (p)}
          <circle cx={mx(DATA.pca.passages[p][0])} cy={my(DATA.pca.passages[p][1])} r="8" class="es-ring" />
        {/each}
        {#each q.rel as p (p)}
          <rect x={mx(DATA.pca.passages[p][0]) - 7} y={my(DATA.pca.passages[p][1]) - 7} width="14" height="14" class="es-sq" />
        {/each}
        <circle cx={mx(DATA.pca.passages[sel][0])} cy={my(DATA.pca.passages[sel][1])} r="11" class="es-selring" />
        <polygon class="es-qd" points={`${mx(qpos[0])},${my(qpos[1]) - 8} ${mx(qpos[0]) + 8},${my(qpos[1])} ${mx(qpos[0])},${my(qpos[1]) + 8} ${mx(qpos[0]) - 8},${my(qpos[1])}`} />
      </svg>
      <ul class="es-legend" aria-label="Topics">
        {#each DATA.topics as t, i (t)}<li><span class="sw" style={`background:${colour(i)}`}></span>{t}</li>{/each}
      </ul>
      <div class="es-sl">
        <label for="es-msl"><span>Passage</span><output for="es-msl" data-testid="es-map-sel">{sel}</output></label>
        <input id="es-msl" type="range" min="0" max={DATA.passages.length - 1} step="1" bind:value={sel} data-testid="es-map-slider" aria-valuetext={`passage ${sel}`} />
      </div>
      <p class="es-read" data-testid="es-map-readout">
        <b>Passage {sel}</b> ({DATA.topics[DATA.topic_of[sel]]}), score {fmtScore(left, leftScores[sel])}, rank {leftRank.indexOf(sel) + 1}: {DATA.passages[sel]}
      </p>
      {#if left !== 'mini'}<p class="es-note" data-testid="es-map-caveat">The positions are always MiniLM's. Only the rings, squares and scores belong to {METHOD_LABEL[left]}.</p>{/if}
      <p class="es-note">Two numbers keep only {(100 * (DATA.pca.var[0] + DATA.pca.var[1])).toFixed(1)}% of the variance of the 384, so the map is a distorted picture: two points that look close here can have a low cosine, and the reverse.</p>
    </section>
  {/if}

  <p class="es-sum" data-testid="es-sum">
    All {nQ} queries: <b>{METHOD_LABEL[left].split(' (')[0].split(':')[0]}</b> recall@5 {f3(sumLeft.recall5)}, MRR {f3(sumLeft.mrr)};
    <b>BM25</b> recall@5 {f3(sumBm.recall5)}, MRR {f3(sumBm.mrr)}.
  </p>
</div>

<style>
  .es { max-width: 36rem; margin-inline: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; font-size: 0.84rem; }
  .es > * { min-width: 0; }
  .es button:focus-visible, .es select:focus-visible, .es input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .es label { font-weight: 600; font-size: 0.9rem; }
  .es-qrow { display: flex; gap: 0.3rem; align-items: stretch; }
  .es-sel { flex: 1; min-width: 0; min-height: 44px; padding: 0.2rem 0.4rem; font: inherit; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); }
  .es-btn { width: 44px; min-height: 44px; font-size: 1.4rem; line-height: 1; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .es-kind, .es-ans, .es-note, .es-none, .es-read, .es-sum { margin: 0; }
  .es-kind { color: var(--text-muted); }
  .es-ans { color: var(--c-good); font-weight: 600; }
  .es-row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .es-pill { min-height: 44px; padding: 0.2rem 0.7rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .es-pill[aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .es-list h4 { margin: 0.2rem 0 0.2rem; font-size: 0.88rem; }
  .es-list ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
  .es-list li { display: grid; grid-template-columns: 1.2rem 3.4rem 1fr; gap: 0 0.4rem; padding: 0.25rem 0.45rem; border: 1px solid var(--border); border-left: 4px dashed var(--c-neutral); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .es-list li.both { border-left: 4px solid var(--c-value); }
  .es-list li.ans { background: color-mix(in srgb, var(--c-good) 14%, var(--bg-elev)); }
  .rk { font-weight: 700; color: var(--text-muted); }
  .sc { font-family: var(--font-mono); color: var(--c-value); }
  .tx { grid-column: 1 / -1; line-height: 1.3; overflow-wrap: anywhere; }
  .tags { display: flex; flex-wrap: wrap; gap: 0 0.5rem; font-size: 0.76rem; align-self: center; }
  .t-ans { color: var(--c-good); }
  .t-both { color: var(--text-muted); }
  .t-id { color: var(--text-muted); font-weight: 600; }
  .es-note { color: var(--text-muted); font-size: 0.82rem; }
  .es-svg { width: 100%; height: auto; touch-action: manipulation; }
  .es-frame { fill: var(--bg-elev); stroke: var(--border); }
  .es-pt { stroke: var(--bg); stroke-width: 0.8; }
  .es-ring { fill: none; stroke: var(--text); stroke-width: 2; }
  .es-sq { fill: none; stroke: var(--c-good); stroke-width: 2.4; }
  .es-selring { fill: none; stroke: var(--accent); stroke-width: 2; stroke-dasharray: 3 2; }
  .es-qd { fill: var(--c-second); stroke: var(--bg); stroke-width: 1.2; }
  .es-legend { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.15rem 0.7rem; font-size: 0.78rem; }
  .es-legend .sw { display: inline-block; width: 0.7rem; height: 0.7rem; border-radius: 50%; margin-right: 0.25rem; vertical-align: -1px; }
  .es-sl { display: grid; gap: 0.1rem; }
  .es-sl label { display: flex; justify-content: space-between; }
  .es-sl output { font-family: var(--font-mono); color: var(--accent); }
  .es-sl input { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); touch-action: pan-y; }
  .es-sum { padding-top: 0.2rem; border-top: 1px solid var(--border); }
</style>
