<script lang="ts">
  // P3.A11: who is the nearest neighbour of a new person under raw, standardized, min-max and robust features?
  // The scaler is fitted on the five training people; the new person (Alice) is transformed with the same numbers.
  import { compute, QUERY, type Kind } from './featuresScalingFns';

  const kinds: { id: Kind; label: string; note: string }[] = [
    { id: 'raw', label: 'Raw', note: 'No scaling: the numbers are used as they are.' },
    { id: 'standard', label: 'Standardized', note: 'Subtract the training mean, divide by the training standard deviation.' },
    { id: 'minmax', label: 'Min–max', note: 'Subtract the training minimum, divide by the training range.' },
    { id: 'robust', label: 'Robust', note: 'Subtract the training median, divide by the training IQR.' },
  ];
  let kind = $state<Kind>('raw');
  const res = $derived(compute(kind));
  const note = $derived(kinds.find((k) => k.id === kind)!.note);
  const maxD = $derived(Math.max(...res.rows.map((r) => r.d)));

  const nf = (v: number) => {
    const a = Math.abs(v);
    const s = a >= 1000 ? Math.round(a).toLocaleString('en-US') : a >= 100 ? a.toFixed(1) : a.toFixed(2);
    return (v < 0 && Number(s.replace(/,/g, '')) !== 0 ? '−' : '') + s;
  };
  const pair = (p: [number, number]) => `(${nf(p[0])}, ${nf(p[1])})`;
  const stat = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-US') : String(Math.round(v * 100) / 100));
  const learned = $derived(
    kind === 'raw'
      ? 'Nothing is learned from the data.'
      : `Learned from the 5 training rows. Age: (x − ${stat(res.par.center[0])}) / ${stat(res.par.scale[0])}. Income: (x − ${stat(res.par.center[1])}) / ${stat(res.par.scale[1])}.`,
  );
</script>

<div class="widget fsd-widget" data-testid="fsd-widget">
  <p class="widget-title">Who is nearest to {QUERY.name}?</p>
  <p class="widget-hint" style="margin-top:0">
    {QUERY.name} is a new person: age {QUERY.age}, income {QUERY.income.toLocaleString('en-US')}. Five known people are the training rows. Pick how the two features are scaled.
  </p>

  <div role="radiogroup" aria-label="Scaling method" class="seg">
    {#each kinds as k (k.id)}
      <label class:on={kind === k.id}>
        <input type="radio" name="fsd-kind" value={k.id} checked={kind === k.id} onchange={() => (kind = k.id)} data-testid={`fsd-kind-${k.id}`} />
        <span>{k.label}</span>
      </label>
    {/each}
  </div>
  <p class="note" data-testid="fsd-note">{note}</p>
  <p class="note learned" data-testid="fsd-learned">{learned}</p>

  <p class="q">{QUERY.name} becomes <strong data-testid="fsd-query">{pair(res.query)}</strong> (age, income), using the same numbers.</p>

  <ul class="rows" aria-label="Distances from {QUERY.name}">
    {#each res.rows as r (r.name)}
      <li class:near={r.name === res.nearest.name}>
        <div class="top">
          <span class="nm">{r.name}</span>
          <span class="pt">{pair(r.point)}</span>
        </div>
        <div class="bar" aria-hidden="true"><span style={`width:${maxD > 0 ? (100 * r.d) / maxD : 0}%`}></span></div>
        <div class="dist" data-testid={`fsd-d-${r.name}`}>distance {nf(r.d)}{r.name === res.nearest.name ? ' (nearest)' : ''}</div>
      </li>
    {/each}
  </ul>

  <div class="status good" role="status" aria-live="polite" data-testid="fsd-status">
    Nearest to {QUERY.name}: {res.nearest.name} (distance {nf(res.nearest.d)}).
  </div>
</div>

<style>
  .fsd-widget { container-type: inline-size; }
  .seg { display: grid; grid-template-columns: 1fr 1fr; gap: 0.4rem; }
  @container (min-width: 480px) { .seg { grid-template-columns: repeat(4, 1fr); } }
  .seg label {
    display: flex; align-items: center; justify-content: center; min-height: 44px; padding: 0.3rem 0.5rem;
    border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-elev);
    font-weight: 600; font-size: 0.9rem; cursor: pointer; text-align: center;
  }
  .seg label.on { border-color: var(--c-value); background: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); box-shadow: inset 0 0 0 1px var(--c-value); }
  .seg input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .seg label:has(input:focus-visible) { outline: 3px solid var(--focus); outline-offset: 2px; }
  .note { margin: 0.5rem 0.25rem 0; font-size: 0.88rem; color: var(--text-muted); }
  .note.learned { font-family: var(--font-mono); font-size: 0.8rem; overflow-wrap: anywhere; }
  .q { margin: 0.7rem 0.25rem 0.4rem; font-size: 0.92rem; }
  .q strong { font-family: var(--font-mono); color: var(--c-value); font-variant-numeric: tabular-nums; }
  .rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.45rem; }
  .rows li { padding: 0.45rem 0.6rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-sunken); }
  .rows li.near { border-color: var(--c-good); box-shadow: inset 0 0 0 1px var(--c-good); }
  .top { display: flex; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; font-size: 0.9rem; }
  .nm { font-weight: 700; }
  .pt { font-family: var(--font-mono); font-size: 0.82rem; font-variant-numeric: tabular-nums; }
  .bar { height: 8px; margin: 0.3rem 0 0.2rem; background: var(--c-grid); border-radius: 4px; overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--c-second); }
  li.near .bar span { background: var(--c-good); }
  .dist { font-family: var(--font-mono); font-size: 0.82rem; font-variant-numeric: tabular-nums; color: var(--text-muted); }
  li.near .dist { color: var(--c-good); font-weight: 700; }
</style>
