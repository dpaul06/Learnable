<script lang="ts">
  // P6.4 widget 3: a 2D picture (PCA) of a chosen set of words, with honest numbers about what the picture keeps.
  import Plot from '../kit/Plot.svelte';
  import { GROUPS, WORDS, INDEX, V, pca, neighbourhoodKept, cosine, row, type Pca } from './embFns';

  const g = (key: string) => GROUPS.find((x) => x.key === key)!.words;
  const even = (ws: string[]) => ws.filter((_, i) => i % 2 === 0);
  const odd = (ws: string[]) => ws.filter((_, i) => i % 2 === 1);
  type View = { key: string; label: string; groups: { label: string; words: string[] }[] };
  const VIEWS: View[] = [
    { key: 'countries', label: 'Countries and capitals', groups: [{ label: 'countries', words: even(g('countries')) }, { label: 'capitals', words: odd(g('countries')) }] },
    { key: 'abc', label: 'Animals, foods, colours', groups: [{ label: 'animals', words: g('animals') }, { label: 'foods', words: g('foods') }, { label: 'colours', words: g('colours') }] },
    { key: 'gender', label: 'Gender pairs', groups: [{ label: 'he, man, king, …', words: even(g('gender')) }, { label: 'she, woman, queen, …', words: odd(g('gender')) }] },
    { key: 'verbs', label: 'Verb tenses', groups: [{ label: 'base form', words: even(g('verbs')) }, { label: 'past form', words: odd(g('verbs')) }] },
  ];
  const COLORS = ['var(--c-value)', 'var(--c-second)', 'var(--c-good)'];
  const ICON = ['●', '■', '▲'];
  const ALL = Array.from({ length: V }, (_, i) => i);
  const c2 = (x: number) => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2).replace('-', '−');

  let viewKey = $state('countries');
  let fitAll = $state(false);
  let selected = $state('paris');
  const view = $derived(VIEWS.find((v) => v.key === viewKey)!);
  const items = $derived(view.groups.flatMap((gr, gi) => gr.words.map((w) => ({ w, id: INDEX.get(w)!, gi }))));
  const ids = $derived(items.map((it) => it.id));
  const res: Pca = $derived(pca(fitAll ? ALL : ids, ids));
  const kept = $derived(neighbourhoodKept(ids, res.xy, 5));
  const extent = $derived(Math.max(0.5, Math.ceil(Math.max(...res.xy.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1])))) * 1.15 * 4) / 4));
  const selIdx = $derived(Math.max(0, items.findIndex((it) => it.w === selected)));
  const near = $derived.by(() => {
    const r = selIdx;
    const real = items.map((it, c) => ({ w: it.w, c, s: c === r ? -9 : cosine(row(items[r].id), row(it.id)) })).sort((a, b) => b.s - a.s || a.c - b.c).slice(0, 5);
    const flat = items.map((it, c) => ({ w: it.w, c, d: c === r ? 1e9 : Math.hypot(res.xy[c][0] - res.xy[r][0], res.xy[c][1] - res.xy[r][1]) })).sort((a, b) => a.d - b.d || a.c - b.c).slice(0, 5);
    return { real, flat, both: real.filter((x) => flat.some((y) => y.c === x.c)).length };
  });
  function setView(k: string) { viewKey = k; selected = VIEWS.find((v) => v.key === k)!.groups[0].words[0]; }

  type Box = { x0: number; y0: number; x1: number; y1: number };
  const hit = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  function placeLabels(pts: { w: string; x: number; y: number }[], left: number, right: number, top: number, bottom: number) {
    const marks = pts.map((p) => ({ w: p.w, x0: p.x - 9, y0: p.y - 9, x1: p.x + 9, y1: p.y + 9 }));
    const placed: Box[] = [];
    const out: { w: string; x: number; y: number; anchor: string }[] = [];
    const order = [...pts].sort((a, b) => (a.w === selected ? -1 : b.w === selected ? 1 : 0));
    for (const p of order) {
      const tw = p.w.length * 6.8 + 4;
      const tries: [number, number, string][] = [
        [p.x + 11, p.y + 4, 'start'], [p.x - 11, p.y + 4, 'end'], [p.x, p.y - 12, 'middle'], [p.x, p.y + 22, 'middle'],
        [p.x + 9, p.y - 11, 'start'], [p.x - 9, p.y - 11, 'end'], [p.x + 9, p.y + 20, 'start'], [p.x - 9, p.y + 20, 'end'],
      ];
      for (const [x, y, a] of tries) {
        const x0 = a === 'start' ? x : a === 'end' ? x - tw : x - tw / 2;
        const box = { x0, y0: y - 10, x1: x0 + tw, y1: y + 4 };
        if (box.x0 < left || box.x1 > right || box.y0 < top || box.y1 > bottom) continue;
        if (placed.some((t) => hit(box, t)) || marks.some((m) => m.w !== p.w && hit(box, m))) continue;
        placed.push(box);
        out.push({ w: p.w, x, y, anchor: a });
        break;
      }
    }
    return out;
  }
  const pct = (x: number) => `${Math.round(x * 100)}%`;
</script>

<div class="widget emb" data-testid="emb-map-root" data-view={viewKey} data-fit={fitAll ? 'all' : 'these'} data-selected={selected} data-kept={res.keptTotal.toFixed(4)} data-near={kept.toFixed(4)} data-pos={JSON.stringify(items.map((it, i) => [it.w, +res.xy[i][0].toFixed(4), +res.xy[i][1].toFixed(4)]))}>
  <div class="widget-row" role="group" aria-label="Which words to draw">
    {#each VIEWS as v (v.key)}
      <button type="button" class="btn btn-small" class:active={viewKey === v.key} aria-pressed={viewKey === v.key} data-testid={`emb-map-view-${v.key}`} onclick={() => setView(v.key)}>{v.label}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Which words the projection is fitted on">
    <span class="lab">Fit the 2D plane on</span>
    <button type="button" class="btn btn-small" class:active={!fitAll} aria-pressed={!fitAll} data-testid="emb-map-fit-these" onclick={() => (fitAll = false)}>the {items.length} drawn words</button>
    <button type="button" class="btn btn-small" class:active={fitAll} aria-pressed={fitAll} data-testid="emb-map-fit-all" onclick={() => (fitAll = true)}>all {V} words</button>
  </div>
  <Plot x={[-extent, extent]} y={[-extent, extent]} aspect={1} minHeight={280} maxHeight={430} pad={{ top: 10, right: 12, bottom: 30, left: 30 }} grid={false} xLabel="axis 1" yLabel="axis 2" label={`${items.length} words from 50 numbers each, drawn on two PCA axes. ${view.groups.map((gr, gi) => `${ICON[gi]} ${gr.label}`).join(', ')}.`}>
    {#snippet children(s)}
      {@const pts = items.map((it, i) => ({ w: it.w, x: s.sx(res.xy[i][0]), y: s.sy(res.xy[i][1]), gi: it.gi }))}
      {@const labels = placeLabels(pts, s.box.left, s.box.right, s.box.top, s.box.bottom)}
      {#each pts as p (p.w)}
        {@const sel = p.w === selected}
        {@const r = sel ? 7 : 5}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <g class="mk" class:sel onclick={() => (selected = p.w)} style={`color:${COLORS[p.gi]}`} data-testid="emb-map-pt" data-word={p.w}>
          {#if p.gi === 0}<circle cx={p.x} cy={p.y} {r} />
          {:else if p.gi === 1}<rect x={p.x - r} y={p.y - r} width={2 * r} height={2 * r} />
          {:else}<polygon points={`${p.x},${p.y - r - 1} ${p.x - r - 1},${p.y + r} ${p.x + r + 1},${p.y + r}`} />{/if}
          <circle class="hit" cx={p.x} cy={p.y} r="14" />
        </g>
      {/each}
      {#each labels as l (l.w)}
        <text class="lbl" class:sel={l.w === selected} x={l.x} y={l.y} text-anchor={l.anchor} data-testid="emb-map-lbl">{l.w}</text>
      {/each}
    {/snippet}
  </Plot>
  <p class="legend" aria-hidden="true">
    {#each view.groups as gr, gi (gr.label)}<span style={`color:${COLORS[gi]}`}>{ICON[gi]}</span> {gr.label}{' '}{/each}
  </p>
  <dl class="read">
    <div><dt>Spread kept by the two axes</dt><dd data-testid="emb-map-kept">{pct(res.keptTotal)}</dd></div>
    <div><dt>Neighbours kept (5 nearest)</dt><dd data-testid="emb-map-near">{pct(kept)}</dd></div>
  </dl>
  <label class="pick">Look at the word
    <select data-testid="emb-map-select" value={selected} onchange={(e) => (selected = e.currentTarget.value)}>
      {#each view.groups as gr, gi (gr.label)}
        <optgroup label={gr.label}>{#each gr.words as w (w)}<option value={w}>{ICON[gi]} {w}</option>{/each}</optgroup>
      {/each}
    </select>
  </label>
  <div class="two" data-testid="emb-map-compare" data-both={near.both}>
    <div><p class="h">Nearest 5 in the real 50 numbers</p><p class="ws" data-testid="emb-map-real">{near.real.map((x) => x.w).join(', ')}</p></div>
    <div><p class="h">Nearest 5 in the picture</p><p class="ws" data-testid="emb-map-flat">{near.flat.map((x) => x.w).join(', ')}</p></div>
  </div>
  <p class="status" aria-live="polite">{near.both} of {selected}’s 5 nearest words are the same in both lists.</p>
  <p class="widget-hint">PCA (P3.C3) of the 50-number vectors. “Spread kept”: share of the drawn words’ squared spread that lies in the picture. A label with no free space is left out; tap a marker or use the menu.</p>
</div>

<style>
  .emb .lab { font-size: 0.85rem; font-weight: 600; color: var(--text-muted); }
  .emb .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .emb .btn:focus-visible, .emb select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .mk { cursor: pointer; }
  .mk circle:not(.hit), .mk rect, .mk polygon { fill: currentColor; stroke: var(--bg); stroke-width: 1; }
  .mk.sel circle:not(.hit), .mk.sel rect, .mk.sel polygon { stroke: var(--text); stroke-width: 2; }
  .hit { fill: transparent; stroke: none !important; }
  .lbl { fill: var(--text); font-size: 11.5px; paint-order: stroke; stroke: var(--bg); stroke-width: 3px; stroke-linejoin: round; }
  .lbl.sel { font-weight: 700; }
  .legend { margin: 0.2rem 0 0.5rem; font-size: 0.85rem; }
  .read { display: grid; grid-template-columns: 1fr 1fr; gap: 0.3rem 0.8rem; margin: 0.5rem 0; }
  .read div { display: flex; justify-content: space-between; gap: 0.4rem; font-size: 0.85rem; border-bottom: 1px solid var(--border); padding-bottom: 2px; }
  .read dt { color: var(--text-muted); }
  .read dd { margin: 0; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .pick { display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; font-weight: 600; margin: 0.4rem 0; }
  .pick select { min-height: 44px; font: inherit; padding: 0 0.4rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text); max-width: 60%; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; }
  .h { margin: 0; font-size: 0.8rem; font-weight: 700; color: var(--text-muted); }
  .ws { margin: 0.1rem 0 0; font-size: 0.9rem; overflow-wrap: anywhere; }
  .status { margin: 0.4rem 0; font-size: 0.9rem; }
  @media (max-width: 480px) { .read { grid-template-columns: 1fr; } .two { grid-template-columns: 1fr; } }
  :global(html[data-lite='true']) .emb * { transition: none; animation: none; }
</style>
