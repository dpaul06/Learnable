<script lang="ts">
  // P11.1: the order in which nodes are listed carries no information. The matrix and the list change with the order,
  // the layer's output follows the nodes, and the answer for each named node stays the same.
  import { NAMES, ORDERS, adjacency, features, meanLayer, byName, flatten } from './gnnPermutation';
  let o = $state(0);
  const order = $derived(ORDERS[o]);
  const a = $derived(adjacency(order));
  const x = $derived(features(order));
  const out = $derived(meanLayer(a, x));
  const named = $derived(byName(order, out));
  const fmt = (v: number) => (Math.round(v * 100) / 100).toString();
  const label = (i: number) => ORDERS[i].map((n) => NAMES[n]).join(' ');
</script>

<div class="widget gp" data-testid="gp-root" data-order={o} data-flat={flatten(a)} data-named={named.join(',')}>
  <div class="widget-row" role="group" aria-label="Order of the nodes">
    {#each ORDERS as _, i}
      <button type="button" class="btn btn-small" class:active={o === i} aria-pressed={o === i} data-testid={`gp-order-${i}`} onclick={() => (o = i)}>{label(i)}</button>
    {/each}
  </div>
  <p class="hint">Edges: A–B, A–C, B–C, C–D. Numbers: A 1, B 2, C 3, D 4. Pick the order in which the nodes are written down.</p>
  <div class="cols">
    <table class="mx" aria-label="Adjacency matrix in this order">
      <thead><tr><th></th>{#each order as n}<th>{NAMES[n]}</th>{/each}<th class="g">number</th><th class="g">new</th></tr></thead>
      <tbody>
        {#each order as n, r}
          <tr><th>{NAMES[n]}</th>{#each a[r] as v}<td class:one={v === 1}>{v}</td>{/each}<td class="g">{x[r]}</td><td class="g out">{fmt(out[r])}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="flat" data-testid="gp-flat">The matrix read row by row as a list: <span class="mono">{flatten(a)}</span></p>
  <p class="named" data-testid="gp-named">New number by name: {#each named as v, i}<span class="nm">{NAMES[i]} = {fmt(v)}</span>{/each}</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .hint { margin: 0.5rem 0.1rem; font-size: 0.85rem; color: var(--text-muted); }
  .mx { border-collapse: collapse; font-variant-numeric: tabular-nums; font-size: 0.9rem; margin: 0 auto; }
  .mx th, .mx td { padding: 0.25rem 0.5rem; text-align: center; border: 1px solid var(--border); min-width: 2rem; }
  .mx td.one { background: var(--accent-soft); font-weight: 700; }
  .g { background: var(--bg-elev); }
  .out { color: var(--c-value); font-weight: 700; }
  .flat, .named { margin: 0.5rem 0.1rem 0.1rem; font-size: 0.88rem; }
  .mono { font-family: var(--font-mono); letter-spacing: 0.05em; }
  .nm { display: inline-block; margin-right: 0.8rem; font-weight: 700; color: var(--c-value); }
</style>
