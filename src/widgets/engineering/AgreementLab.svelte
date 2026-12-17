<script lang="ts">
  // P12.2: two annotators, two labels. The reader sets the four counts of the table (or picks a preset) and sees
  // percent agreement, chance agreement and Cohen’s kappa. Made-up counts; everything is computed here.
  import { PRESETS, total, observed, yes1, yes2, expected, kappa, type Table } from './agreement';

  let t = $state<Table>({ ...PRESETS[0].t });
  let preset = $state<string | null>('balanced');
  const cells: { k: keyof Table; head: string; sub: string }[] = [
    { k: 'a', head: 'Both yes', sub: 'A yes, B yes' },
    { k: 'b', head: 'A yes, B no', sub: 'they differ' },
    { k: 'c', head: 'A no, B yes', sub: 'they differ' },
    { k: 'd', head: 'Both no', sub: 'A no, B no' },
  ];
  const n = $derived(total(t));
  const po = $derived(n > 0 ? observed(t) : 0);
  const pe = $derived(n > 0 ? expected(t) : 0);
  const kap = $derived(n > 0 ? kappa(t) : null);
  const f2 = (x: number) => (Math.round(x * 100) / 100).toFixed(2).replace('-0.00', '0.00').replace('-', '−');
  const pc = (x: number) => `${Math.round(x * 1000) / 10}%`;
  function bump(k: keyof Table, d: number) {
    const v = Math.max(0, Math.min(200, t[k] + d));
    if (v === t[k]) return;
    t[k] = v;
    preset = null;
  }
  function pick(id: string) {
    const p = PRESETS.find((x) => x.id === id)!;
    t = { ...p.t };
    preset = id;
  }
  const note = $derived(preset ? PRESETS.find((p) => p.id === preset)!.note : 'Your own counts.');
  const label = $derived(
    n === 0 ? 'No items yet.' : `${n} items. Agreement ${pc(po)}, chance agreement ${pc(pe)}, kappa ${kap === null ? 'not defined' : f2(kap)}.`,
  );
</script>

<div class="widget ag" data-testid="ag-root">
  <div class="presets" role="group" aria-label="Examples">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" class:active={preset === p.id} aria-pressed={preset === p.id} data-testid={`ag-preset-${p.id}`} onclick={() => pick(p.id)}>{p.label}</button>
    {/each}
  </div>
  <p class="note" data-testid="ag-note">{note}</p>

  <div class="grid" role="group" aria-label="Counts of items">
    {#each cells as c (c.k)}
      <div class="cell" class:same={c.k === 'a' || c.k === 'd'}>
        <div class="ch">{c.head}</div>
        <div class="stepper">
          <button type="button" class="btn btn-small" aria-label={`Fewer: ${c.head}`} data-testid={`ag-minus-${c.k}`} onclick={() => bump(c.k, -1)}>−</button>
          <output data-testid={`ag-n-${c.k}`} aria-label={`${c.head}: ${t[c.k]} items`}>{t[c.k]}</output>
          <button type="button" class="btn btn-small" aria-label={`More: ${c.head}`} data-testid={`ag-plus-${c.k}`} onclick={() => bump(c.k, 1)}>+</button>
        </div>
      </div>
    {/each}
  </div>

  <div class="out" role="status" aria-label={label}>
    <div><span>Items</span><b data-testid="ag-total">{n}</b></div>
    <div><span>Agreement <i>p<sub>o</sub></i> = (both yes + both no) / items</span><b data-testid="ag-po">{n ? pc(po) : '–'}</b></div>
    <div><span>A says yes</span><b data-testid="ag-y1">{n ? pc(yes1(t)) : '–'}</b></div>
    <div><span>B says yes</span><b data-testid="ag-y2">{n ? pc(yes2(t)) : '–'}</b></div>
    <div><span>Chance agreement <i>p<sub>e</sub></i></span><b data-testid="ag-pe">{n ? pc(pe) : '–'}</b></div>
    <div class="k"><span>Cohen’s kappa = (<i>p<sub>o</sub></i> − <i>p<sub>e</sub></i>) / (1 − <i>p<sub>e</sub></i>)</span><b data-testid="ag-kappa">{kap === null ? 'undefined' : f2(kap)}</b></div>
  </div>
  <p class="note">Made-up counts. Chance agreement is what two annotators would reach if each kept their own share of "yes" but answered without looking at the item.</p>
</div>

<style>
  .presets { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.4rem; max-width: 30rem; }
  .presets .btn { min-height: 44px; line-height: 1.15; padding: 0.3rem 0.5rem; }
  .presets .active { border-color: var(--accent); background: var(--accent-soft); }
  .note { margin: 0.4rem 0.1rem 0; font-size: 0.8rem; color: var(--text-muted); max-width: 30rem; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.4rem; margin-top: 0.5rem; max-width: 30rem; }
  .cell { border: 1px solid var(--border); border-radius: 0.5rem; padding: 0.35rem 0.4rem; background: var(--bg-elev); }
  .cell.same { border-color: var(--c-value); }
  .ch { font-size: 0.78rem; font-weight: 600; line-height: 1.2; }
  .stepper { display: grid; grid-template-columns: 44px minmax(0, 1fr) 44px; align-items: center; gap: 0.2rem; margin-top: 0.25rem; }
  .stepper .btn { min-width: 44px; min-height: 44px; padding: 0; font-size: 1.2rem; }
  output { text-align: center; font-size: 1.15rem; font-weight: 700; font-variant-numeric: tabular-nums; }
  .out { margin-top: 0.6rem; max-width: 30rem; display: grid; gap: 0.15rem; font-size: 0.85rem; }
  .out > div { display: flex; justify-content: space-between; gap: 0.6rem; border-bottom: 1px solid var(--border); padding: 0.2rem 0.1rem; }
  .out span { min-width: 0; }
  .out b { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .out .k b { color: var(--accent); font-size: 1.05rem; }
</style>
