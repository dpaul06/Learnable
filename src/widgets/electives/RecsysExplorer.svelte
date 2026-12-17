<script lang="ts">
  // P11.3: movie embedding explorer. 48 invented movies and 100 invented users (SYNTHETIC data, see recsysData.json),
  // factorised with ALS into 2-D vectors. Pick a dataset user, or switch to "You" and rate movies: your vector is the
  // ridge least-squares solution given the fixed movie vectors (one ALS user step, computed here in the browser).
  import Slider from '../kit/Slider.svelte';
  import {
    MU, GENRES, MOVIES, USERS, N_MOVIES, N_USERS, TOP_K, fitUser, score, interaction, recommend, neighbours, mean, type Fit,
  } from './recsys';

  const SHAPES = ['circle', 'square', 'triangle', 'diamond'];
  const GCOL = ['var(--c-value)', 'var(--c-second)', 'var(--rec-g2)', 'var(--c-neutral)'];
  const PRESET_LABEL = { space: 'Fan of space adventures', comedy: 'Fan of cosy comedies' } as const;
  const PRESET_DATA: Record<keyof typeof PRESET_LABEL, [number, number][]> = {
    space: [[0, 5], [1, 5], [2, 4], [20, 1], [30, 1], [40, 2]],
    comedy: [[24, 5], [25, 5], [26, 4], [0, 2], [12, 1], [36, 2]],
  };

  let mode = $state<'user' | 'you'>('user');
  let uid = $state(0);
  let sel = $state(29);
  let mine = $state<Record<number, number>>({});
  let els: (SVGGElement | null)[] = $state(Array(N_MOVIES).fill(null));

  const ratingsOf = $derived<[number, number][]>(mode === 'user' ? USERS[uid].r : Object.entries(mine).map(([i, r]) => [Number(i), r]));
  const ratedMap = $derived(new Map(ratingsOf));
  const fit = $derived<Fit>(mode === 'user' ? { b: USERS[uid].b, p: USERS[uid].p } : fitUser(ratingsOf));
  const top = $derived(recommend(fit, new Set(ratedMap.keys()), TOP_K));
  const nn = $derived(neighbours(sel, 3));
  const m = $derived(MOVIES[sel]);

  const SC = 70, C0 = 163, W = 326;
  const px = (v: number) => C0 + v * SC;
  const py = (v: number) => C0 - v * SC;
  const f2 = (x: number) => (Math.round(x * 100) / 100).toFixed(2).replace('-', '\u2212');
  const f3 = (x: number) => (Math.round(x * 1000) / 1000).toFixed(3).replace('-', '\u2212');

  function marker(g: number, x: number, y: number, r: number) {
    if (g === 0) return '';
    if (g === 1) return `${x - r},${y - r} ${x + r},${y - r} ${x + r},${y + r} ${x - r},${y + r}`;
    if (g === 2) return `${x},${y - r * 1.2} ${x + r * 1.15},${y + r * 0.9} ${x - r * 1.15},${y + r * 0.9}`;
    return `${x},${y - r * 1.25} ${x + r * 1.25},${y} ${x},${y + r * 1.25} ${x - r * 1.25},${y}`;
  }
  function move(d: number) {
    sel = (sel + d + N_MOVIES) % N_MOVIES;
    queueMicrotask(() => els[sel]?.focus());
  }
  function onkey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
  }
  function rate(i: number, r: number | null) {
    const next = { ...mine };
    if (r === null || next[i] === r) delete next[i]; else next[i] = r;
    mine = next;
  }
  function preset(k: keyof typeof PRESET_LABEL) { mine = Object.fromEntries(PRESET_DATA[k]); mode = 'you'; }
  const rankOf = (i: number) => top.indexOf(i) + 1;
  const myRating = $derived(ratedMap.get(sel));
  const avg = $derived(mean(ratingsOf.map(([, r]) => r)));
</script>

<div class="widget re" data-testid="re-root" data-mode={mode} data-user={uid} data-sel={sel} data-n={ratingsOf.length}
  data-top={top.join(',')} data-bu={fit.b.toFixed(4)} data-p={fit.p.map((v) => v.toFixed(4)).join(',')}>
  <div class="widget-row" role="group" aria-label="Whose taste">
    <button type="button" class="btn btn-small" class:active={mode === 'user'} aria-pressed={mode === 'user'} data-testid="re-mode-user" onclick={() => (mode = 'user')}>A user in the data</button>
    <button type="button" class="btn btn-small" class:active={mode === 'you'} aria-pressed={mode === 'you'} data-testid="re-mode-you" onclick={() => (mode = 'you')}>You</button>
  </div>

  {#if mode === 'user'}
    <div class="sl"><Slider label="User" bind:value={uid} min={0} max={N_USERS - 1} step={1} digits={0} /></div>
    <p class="status" data-testid="re-who">User {uid} rated {ratingsOf.length} of {N_MOVIES} movies, mean {f2(avg)}.</p>
  {:else}
    <div class="widget-row" role="group" aria-label="Example tastes">
      {#each Object.keys(PRESET_LABEL) as k (k)}
        <button type="button" class="btn btn-small" data-testid={`re-preset-${k}`} onclick={() => preset(k as keyof typeof PRESET_LABEL)}>{PRESET_LABEL[k as keyof typeof PRESET_LABEL]}</button>
      {/each}
      <button type="button" class="btn btn-small" data-testid="re-clear" disabled={ratingsOf.length === 0} onclick={() => (mine = {})}>Clear</button>
    </div>
    <p class="status" data-testid="re-who">
      {#if ratingsOf.length === 0}You have rated 0 movies: your vector is zero, so the scores are the plain averages. Pick a movie below and press a number of stars.
      {:else}You rated {ratingsOf.length} movie{ratingsOf.length === 1 ? '' : 's'}, mean {f2(avg)}.{/if}
    </p>
  {/if}

  <svg class="map" viewBox={`0 0 ${W} ${W}`} role="group" aria-label="Map of the 48 movies in the 2-D factor space. Arrow keys move the selected movie.">
    <line class="ax" x1="6" y1={C0} x2={W - 6} y2={C0} />
    <line class="ax" x1={C0} y1="6" x2={C0} y2={W - 6} />
    <text class="tk" x={W - 8} y={W - 6} text-anchor="end">→ factor 1</text>
    <text class="tk" x={C0 + 5} y="16">↑ factor 2</text>
    {#if fit.p[0] !== 0 || fit.p[1] !== 0}
      <line class="uvec" x1={C0} y1={C0} x2={px(fit.p[0])} y2={py(fit.p[1])} />
    {/if}
    {#each MOVIES as mv, i (i)}
      {@const x = px(mv.q[0])}
      {@const y = py(mv.q[1])}
      {@const rr = i === sel ? 8 : 6}
      {@const rated = ratedMap.has(i)}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <g bind:this={els[i]} class="pt" class:sel={i === sel} role="button" tabindex={i === sel ? 0 : -1} aria-pressed={i === sel}
        aria-label={`${mv.t}, ${GENRES[mv.g]}${rated ? `, rated ${ratedMap.get(i)}` : ''}${rankOf(i) ? `, recommendation number ${rankOf(i)}` : ''}`}
        data-testid={`re-pt-${i}`} onclick={() => (sel = i)} onkeydown={onkey} onfocus={() => (sel = i)}>
        <circle class="hit" cx={x} cy={y} r="10" />
        {#if mv.g === 0}
          <circle cx={x} cy={y} r={rr} fill={GCOL[0]} class:rated />
        {:else}
          <polygon points={marker(mv.g, x, y, rr)} fill={GCOL[mv.g]} class:rated />
        {/if}
        {#if i === sel}<circle class="selring" cx={x} cy={y} r={rr + 5} />{/if}
        {#if rankOf(i)}<text class="rank" x={x + 14} y={y - 11}>{rankOf(i)}</text>{/if}
      </g>
    {/each}
    <g class="you" aria-hidden="true">
      <polygon class="star" points={`${px(fit.p[0])},${py(fit.p[1]) - 9} ${px(fit.p[0]) + 3},${py(fit.p[1]) - 3} ${px(fit.p[0]) + 9},${py(fit.p[1]) - 3} ${px(fit.p[0]) + 4},${py(fit.p[1]) + 2} ${px(fit.p[0]) + 6},${py(fit.p[1]) + 9} ${px(fit.p[0])},${py(fit.p[1]) + 5} ${px(fit.p[0]) - 6},${py(fit.p[1]) + 9} ${px(fit.p[0]) - 4},${py(fit.p[1]) + 2} ${px(fit.p[0]) - 9},${py(fit.p[1]) - 3} ${px(fit.p[0]) - 3},${py(fit.p[1]) - 3}`} />
    </g>
  </svg>
  <ul class="legend" aria-label="Legend">
    {#each GENRES as g, gi (g)}
      <li><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        {#if gi === 0}<circle cx="7" cy="7" r="5.5" fill={GCOL[0]} />{:else}<polygon points={marker(gi, 7, 7, 5)} fill={GCOL[gi]} />{/if}
      </svg>{g}</li>
    {/each}
    <li><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><polygon class="star" points="7,1 8.8,5 13,5.3 9.8,8 10.8,12.5 7,10 3.2,12.5 4.2,8 1,5.3 5.2,5" /></svg>{mode === 'you' ? 'you' : `user ${uid}`}</li>
    <li><span class="ringkey"></span>rated</li>
    <li><b>1</b> to <b>{TOP_K}</b>: top picks</li>
  </ul>

  <div class="panel" data-testid="re-movie">
    <div class="widget-row">
      <button type="button" class="btn btn-small" aria-label="Previous movie" data-testid="re-prev" onclick={() => (sel = (sel + N_MOVIES - 1) % N_MOVIES)}>◀</button>
      <div class="selw">
        <select aria-label="Movie" data-testid="re-select" bind:value={sel}>
          {#each GENRES as g, gi (g)}
            <optgroup label={g}>
              {#each MOVIES as mv, i (i)}{#if mv.g === gi}<option value={i}>{mv.t}</option>{/if}{/each}
            </optgroup>
          {/each}
        </select>
      </div>
      <button type="button" class="btn btn-small" aria-label="Next movie" data-testid="re-next" onclick={() => (sel = (sel + 1) % N_MOVIES)}>▶</button>
    </div>
    <p class="ph"><b>{m.t}</b> ({GENRES[m.g]}), rated by {m.n} of {N_USERS} users</p>
    <p class="eq" data-testid="re-eq">
      Score for {mode === 'you' ? 'you' : `user ${uid}`}: {f2(MU)} + {f2(m.b)} + {f2(fit.b)} + ({f2(fit.p[0])}·{f2(m.q[0])} + {f2(fit.p[1])}·{f2(m.q[1])}) = <b data-testid="re-score">{f2(score(fit, sel))}</b>
    </p>
    <p class="note">average + movie bias + user bias + dot product ({f2(interaction(fit, sel))})</p>
    {#if mode === 'you'}
      <div class="widget-row" role="group" aria-label={`Your rating of ${m.t}`}>
        <span class="lbl">Your rating:</span>
        {#each [1, 2, 3, 4, 5] as r (r)}
          <button type="button" class="btn btn-small star-btn" class:active={myRating === r} aria-pressed={myRating === r} data-testid={`re-rate-${r}`} onclick={() => rate(sel, r)}>{r}</button>
        {/each}
        <button type="button" class="btn btn-small" data-testid="re-unrate" disabled={myRating === undefined} onclick={() => rate(sel, null)}>None</button>
      </div>
    {:else}
      <p class="note" data-testid="re-actual">{myRating === undefined ? `User ${uid} has not rated this movie.` : `User ${uid} gave it ${myRating}; the model fits ${f2(score(fit, sel))}.`}</p>
    {/if}
    <p class="ph">Nearest movies by angle (cosine of the factor vectors)</p>
    <ol class="nn" data-testid="re-nn">
      {#each nn as { j, cos } (j)}
        <li><button type="button" class="link" onclick={() => (sel = j)}>{MOVIES[j].t}</button> <span class="mut">{GENRES[MOVIES[j].g]}, cos {f3(cos)}</span></li>
      {/each}
    </ol>
  </div>

  <div class="panel" data-testid="re-top">
    <p class="ph">Top {TOP_K} for {mode === 'you' ? 'you' : `user ${uid}`}, among movies not yet rated</p>
    <ol class="tops">
      {#each top as i, k (i)}
        <li data-testid={`re-top-${k}`}><button type="button" class="link" onclick={() => (sel = i)}>{MOVIES[i].t}</button> <span class="mut">score {f2(score(fit, i))}</span></li>
      {/each}
    </ol>
  </div>
</div>

<style>
  .re { --rec-g2: #7b4bd1; }
  :global([data-theme='dark']) .re { --rec-g2: #b79bff; }
  .re :global(.btn-small) { min-height: 44px; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .sl { margin-top: 0.4rem; max-width: 30rem; }
  .status { margin: 0.4rem 0.1rem 0.2rem; font-size: 0.9rem; font-weight: 600; }
  .map { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.2rem auto 0; touch-action: manipulation; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 8px; }
  .ax { stroke: var(--border-strong); stroke-width: 1.2; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .uvec { stroke: var(--text); stroke-width: 1.8; stroke-dasharray: 5 3; }
  .star { fill: var(--text); stroke: var(--bg-elev); stroke-width: 1.2; stroke-linejoin: round; }
  .pt { cursor: pointer; outline: none; }
  .hit { fill: transparent; }
  .pt polygon, .pt circle:not(.hit):not(.selring) { stroke: var(--bg-elev); stroke-width: 1.2; }
  .pt .rated { stroke: var(--text); stroke-width: 2.4; }
  .selring { fill: none; stroke: var(--accent); stroke-width: 2.5; }
  .pt:focus-visible .hit { stroke: var(--accent); stroke-width: 2; stroke-dasharray: 3 2; }
  .rank { font-size: 12px; font-weight: 800; fill: var(--text); paint-order: stroke; stroke: var(--bg-elev); stroke-width: 3px; }
  .legend { list-style: none; margin: 0.3rem 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.1rem 0.8rem; font-size: 0.78rem; }
  .legend li { display: inline-flex; align-items: center; gap: 0.3rem; }
  .ringkey { display: inline-block; width: 0.8rem; height: 0.8rem; border: 2.4px solid var(--text); border-radius: 50%; }
  .panel { margin-top: 0.5rem; padding: 0.45rem 0.55rem; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 8px; }
  .ph { margin: 0.3rem 0 0.25rem; font-size: 0.85rem; }
  .eq { margin: 0.2rem 0; font-size: 0.84rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .eq b { color: var(--c-value); }
  .note { margin: 0.15rem 0; font-size: 0.8rem; color: var(--text-muted); }
  .lbl { font-size: 0.85rem; font-weight: 600; }
  .star-btn { min-width: 2.4rem; }
  .selw { flex: 1 1 8rem; min-width: 0; }
  select { width: 100%; min-height: 44px; font: inherit; font-size: 0.9rem; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border-strong); border-radius: 6px; padding: 0 0.4rem; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .nn, .tops { margin: 0; padding-left: 1.3rem; font-size: 0.85rem; }
  .nn li, .tops li { margin: 0.1rem 0; }
  .mut { color: var(--text-muted); font-size: 0.78rem; }
  .link { background: none; border: 0; padding: 0; min-height: 44px; display: inline-flex; align-items: center; font: inherit; color: var(--accent); text-decoration: underline; cursor: pointer; text-align: left; }
</style>
