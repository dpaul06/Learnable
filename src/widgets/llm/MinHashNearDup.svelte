<script lang="ts">
  // P10.B1: a tiny near-duplicate detector. Part 1: shingles, exact Jaccard similarity and the MinHash estimate for two short
  // texts (written for this lesson; you can edit both). Part 2: the banding (LSH) curve with the settings published by
  // RefinedWeb (450 groups of 20 hashes) and FineWeb (14 groups of 8).
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { shingles, jaccard, signature, seeds, matches, matchProb } from './minHashFns';

  const A0 = 'Our shop ships to every country in the world. Orders over 50 dollars get free delivery. Contact us by email if your parcel is late.';
  const PRESETS: { id: string; label: string; text: string }[] = [
    { id: 'near', label: 'Near copy', text: 'Our shop ships to every country in the world. Orders over 40 dollars get free delivery. Contact us by phone if your parcel is late.' },
    { id: 'shuffle', label: 'Same sentences, new order', text: 'Contact us by email if your parcel is late. Our shop ships to every country in the world. Orders over 50 dollars get free delivery.' },
    { id: 'other', label: 'Different topic', text: 'Bread needs flour, water, salt and yeast. Mix them, let the dough rest for an hour, then bake it in a hot oven.' },
    { id: 'same', label: 'Exact copy', text: A0 },
  ];

  let textA = $state(A0);
  let textB = $state(PRESETS[0].text);
  let preset = $state<string>('near');
  let n = $state(3);
  let k = $state(128);
  let seed = $state(1);

  const sa = $derived(shingles(textA, n));
  const sb = $derived(shingles(textB, n));
  const jac = $derived(jaccard(sa, sb));
  const sd = $derived(seeds(k, seed));
  const siga = $derived(signature(sa, sd));
  const sigb = $derived(signature(sb, sd));
  const m = $derived(matches(siga, sigb));
  const est = $derived(m / k);
  const SHOWN = 4;
  const f3 = (v: number) => v.toFixed(3);

  const pickPreset = (p: { id: string; text: string }) => { preset = p.id; textB = p.text; };

  // banding
  let bands = $state(450);
  let rows = $state(20);
  let setting = $state<'rw' | 'fw' | 'custom'>('rw');
  const useSetting = (s: 'rw' | 'fw') => { setting = s; bands = s === 'rw' ? 450 : 14; rows = s === 'rw' ? 20 : 8; };
  const curvePath = (sx: (x: number) => number, sy: (y: number) => number) => {
    let d = '';
    for (let i = 0; i <= 100; i++) { const x = i / 100; d += `${i === 0 ? 'M' : 'L'}${sx(x).toFixed(1)} ${sy(matchProb(x, bands, rows)).toFixed(1)}`; }
    return d;
  };
  const pairP = $derived(matchProb(jac.j, bands, rows));
  const pc = (v: number) => `${(v * 100).toFixed(v > 0.99 || v < 0.01 ? 2 : 1)}%`;
</script>

<div class="widget mh" data-testid="mh-root" data-n={n} data-k={k} data-j={jac.j} data-est={est} data-bands={bands} data-rows={rows}>
  <h4 class="sub">1. How similar are two texts?</h4>
  <label class="lab" for="mh-a">Text A</label>
  <textarea id="mh-a" class="ta" rows="4" bind:value={textA} data-testid="mh-a"></textarea>
  <label class="lab" for="mh-b">Text B (pick a preset or edit)</label>
  <textarea id="mh-b" class="ta" rows="4" bind:value={textB} oninput={() => (preset = '')} data-testid="mh-b"></textarea>
  <div class="widget-row" role="group" aria-label="Presets for text B">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" class:active={preset === p.id} aria-pressed={preset === p.id} data-testid={`mh-preset-${p.id}`} onclick={() => pickPreset(p)}>{p.label}</button>
    {/each}
  </div>
  <div class="widget-controls two">
    <Slider label="Words per shingle" bind:value={n} min={1} max={5} step={1} format={(v) => String(v)} />
    <Slider label="Hash functions" bind:value={k} min={4} max={256} step={4} format={(v) => String(v)} />
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="mh-reseed" onclick={() => (seed = seed >= 5 ? 1 : seed + 1)}>New hash functions</button>
    <span class="seed">set {seed} of 5</span>
  </div>

  <ul class="readouts">
    <li><span>Shingles: A, B</span><b data-testid="mh-sizes">{sa.length}, {sb.length}</b></li>
    <li><span>Shared, in either</span><b data-testid="mh-inter">{jac.inter}, {jac.union}</b></li>
    <li><span>Exact similarity</span><b class="v" data-testid="mh-exact">{f3(jac.j)}</b></li>
    <li><span>MinHash estimate</span><b class="v" data-testid="mh-est">{m} ÷ {k} = {f3(est)}</b></li>
  </ul>
  <p class="status" data-testid="mh-verdict" aria-live="polite">
    {jac.j > 0.8 ? 'Exact similarity is above 0.8, the cut-off Gopher used: these would count as near-duplicates.' : 'Exact similarity is not above 0.8, the cut-off Gopher used: these would both be kept.'}
  </p>

  <table class="sig" aria-label="First hash functions: smallest hash value for each text">
    <caption>The smallest hash value each text gets from the first {Math.min(SHOWN, k)} hash functions</caption>
    <thead><tr><th scope="col">Hash</th><th scope="col">Text A</th><th scope="col">Text B</th><th scope="col">Same?</th></tr></thead>
    <tbody>
      {#each Array.from({ length: Math.min(SHOWN, k) }, (_, i) => i) as i (i)}
        <tr class:eq={siga[i] === sigb[i] && siga[i] !== -1}>
          <th scope="row">{i + 1}</th><td>{siga[i] === -1 ? '–' : siga[i]}</td><td>{sigb[i] === -1 ? '–' : sigb[i]}</td><td>{siga[i] === sigb[i] && siga[i] !== -1 ? 'yes ✓' : 'no'}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <details class="sh">
    <summary>Show the shingles of A and B</summary>
    <p class="shl"><b>A ({sa.length}):</b> {sa.join(' · ')}</p>
    <p class="shl"><b>B ({sb.length}):</b> {sb.join(' · ')}</p>
  </details>

  <h4 class="sub">2. Which pairs does the grouping catch?</h4>
  <p class="widget-hint">Curve: chance that a pair is flagged (vertical, 0 to 1) against its similarity (horizontal, 0 to 1).</p>
  <div class="widget-row" role="group" aria-label="Published settings">
    <button type="button" class="btn btn-small" class:active={setting === 'rw'} aria-pressed={setting === 'rw'} data-testid="mh-set-rw" onclick={() => useSetting('rw')}>RefinedWeb: 450 × 20</button>
    <button type="button" class="btn btn-small" class:active={setting === 'fw'} aria-pressed={setting === 'fw'} data-testid="mh-set-fw" onclick={() => useSetting('fw')}>FineWeb: 14 × 8</button>
  </div>
  <div class="widget-controls two">
    <Slider label="Groups b" bind:value={bands} min={1} max={500} step={1} format={(v) => String(v)} oninput={() => (setting = 'custom')} />
    <Slider label="Hashes per group r" bind:value={rows} min={1} max={30} step={1} format={(v) => String(v)} oninput={() => (setting = 'custom')} />
  </div>
  <Plot x={[0, 1]} y={[0, 1]} aspect={0.6} minHeight={190} pad={{ top: 12, right: 14, bottom: 36, left: 44 }}
    label={`Curve of the chance that a pair is flagged as a duplicate against the pair's similarity, for ${bands} groups of ${rows} hashes. At similarity 0.75 the chance is ${pc(matchProb(0.75, bands, rows))}. The pair above, with exact similarity ${f3(jac.j)}, has a chance of ${pc(pairP)}.`}>
    {#snippet children(s)}
      <path d={curvePath(s.sx, s.sy)} class="curve" />
      <line class="mark" x1={s.sx(jac.j)} x2={s.sx(jac.j)} y1={s.box.top} y2={s.box.bottom} />
      <circle class="dot" cx={s.sx(jac.j)} cy={s.sy(pairP)} r="5" />
    {/snippet}
  </Plot>
    <ul class="readouts">
    <li><span>Hashes per document (b × r)</span><b data-testid="mh-total">{bands * rows}</b></li>
    <li><span>Chance at similarity 0.5</span><b data-testid="mh-p50">{pc(matchProb(0.5, bands, rows))}</b></li>
    <li><span>Chance at similarity 0.75</span><b data-testid="mh-p75">{pc(matchProb(0.75, bands, rows))}</b></li>
    <li><span>Chance at similarity 0.8</span><b data-testid="mh-p80">{pc(matchProb(0.8, bands, rows))}</b></li>
    <li><span>Chance for the part 1 pair</span><b class="v" data-testid="mh-pair">{pc(pairP)}</b></li>
  </ul>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .sub { margin: 0.5rem 0.25rem 0.3rem; font-size: 1rem; }
  .lab { display: block; margin: 0.3rem 0.25rem 0.15rem; font-size: 0.85rem; color: var(--text-muted); }
  .ta { width: 100%; box-sizing: border-box; font: inherit; font-size: 0.9rem; padding: 0.4rem; border: 1px solid var(--c-grid); border-radius: 6px; background: var(--bg-elev); color: var(--text); resize: vertical; }
  .seed { font-size: 0.85rem; color: var(--text-muted); align-self: center; }
  .readouts { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts span { min-width: 0; }
  .readouts b { font-variant-numeric: tabular-nums; text-align: right; }
  .v { color: var(--c-value); }
  .status { margin: 0.5rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; }
  .sig { width: 100%; border-collapse: collapse; margin-top: 0.5rem; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
  .sig caption { text-align: left; font-size: 0.82rem; color: var(--text-muted); padding: 0 0.25rem 0.2rem; }
  .sig th, .sig td { padding: 0.15rem 0.3rem; text-align: right; border-bottom: 1px solid var(--c-grid); }
  .sig tbody th { text-align: left; font-weight: 500; }
  .sig tr.eq td { color: var(--c-good); font-weight: 600; }
  .sh { margin: 0.5rem 0.25rem; font-size: 0.88rem; }
  .sh summary { cursor: pointer; min-height: 36px; display: flex; align-items: center; }
  .shl { overflow-wrap: anywhere; margin: 0.3rem 0; }
  .curve { stroke: var(--c-value); stroke-width: 2.4; fill: none; }
  .mark { stroke: var(--c-neutral); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .dot { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.5; }
</style>
