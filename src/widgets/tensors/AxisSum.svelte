<script lang="ts">
  // P1.B14: sum(axis=...) on a 3 x 4 array. The axis you name is the one that disappears (or shrinks to 1 with keepdims).
  const R = 3;
  const C = 4;
  const G = Array.from({ length: R }, (_, i) => Array.from({ length: C }, (_, j) => i * C + j + 1));
  type Axis = 'none' | '0' | '1';
  let axis = $state<Axis>('0');
  let keep = $state(false);

  const sums = $derived(axis === '0' ? Array.from({ length: C }, (_, j) => G.reduce((s, r) => s + r[j], 0))
    : axis === '1' ? G.map((r) => r.reduce((s, v) => s + v, 0))
    : [G.flat().reduce((s, v) => s + v, 0)]);
  const shape = $derived(axis === '0' ? (keep ? [1, C] : [C]) : axis === '1' ? (keep ? [R, 1] : [R]) : keep ? [1, 1] : []);
  const fmt = (s: number[]) => (s.length === 0 ? '()' : s.length === 1 ? `(${s[0]},)` : `(${s.join(', ')})`);
  const code = $derived(`G.sum(${axis === 'none' ? '' : `axis=${axis}`}${keep ? (axis === 'none' ? 'keepdims=True' : ', keepdims=True') : ''})`);
  const shown = $derived.by(() => {
    if (axis === 'none') return keep ? `[[${sums[0]}]]` : String(sums[0]);
    if (axis === '0') return keep ? `[[${sums.join(' ')}]]` : `[${sums.join(' ')}]`;
    return keep ? `[${sums.map((s) => `[${s}]`).join(' ')}]` : `[${sums.join(' ')}]`;
  });
  const status = $derived.by(() => {
    if (axis === 'none') return `With no axis, all ${R * C} entries are added into one number, ${sums[0]}. Both axes disappear: the shape goes from (3, 4) to ${fmt(shape)}${keep ? ', with both axes kept at size 1' : ''}.`;
    const gone = axis === '0' ? `Axis 0 (size ${R}, the one that runs down the rows)` : `Axis 1 (size ${C}, the one that runs across the columns)`;
    const what = axis === '0' ? 'each column is added up into one number' : 'each row is added up into one number';
    return `${gone} is added over: ${what}. The shape goes from (3, 4) to ${fmt(shape)}${keep ? `, because keepdims=True keeps that axis with size 1 instead of removing it` : `, because that axis is removed`}.`;
  });
  const tint = (i: number, j: number) => (axis === '0' ? j % 2 : axis === '1' ? i % 2 : 0);
  const rc = $derived(axis === '1' ? C + 2 : C + 1);
</script>

<div class="widget as-widget" data-testid="as-root" data-axis={axis} data-keep={keep ? '1' : '0'} data-shape={shape.join(',')}>
  <p class="widget-title">Which axis does <code>sum</code> remove?</p>
  <div class="widget-row" role="group" aria-label="Axis">
    <button type="button" class="btn btn-small" aria-pressed={axis === '0'} data-testid="as-axis-0" onclick={() => (axis = '0')}>axis=0</button>
    <button type="button" class="btn btn-small" aria-pressed={axis === '1'} data-testid="as-axis-1" onclick={() => (axis = '1')}>axis=1</button>
    <button type="button" class="btn btn-small" aria-pressed={axis === 'none'} data-testid="as-axis-none" onclick={() => (axis = 'none')}>no axis</button>
    <label class="chk"><input type="checkbox" bind:checked={keep} data-testid="as-keep" /> keepdims=True</label>
  </div>

  <div class="stage">
    <p class="ax1" aria-hidden="true">axis 1 runs across →</p>
    <div class="row">
      <p class="ax0" aria-hidden="true">axis 0 runs down ↓</p>
      <div class="gridwrap">
        <div class="g" style={`grid-template-columns: repeat(${rc}, 2.3rem)`} data-testid="as-grid">
          {#each G as row, i (i)}
            {#each row as v, j (j)}
              <span class={`c t${tint(i, j)} ${axis === 'none' ? 'all' : ''}`} style={`grid-row:${i + 1};grid-column:${j + 1}`}>{v}</span>
            {/each}
          {/each}
          {#if axis === '0'}
            {#each sums as s, j (j)}<span class="c out" style={`grid-row:${R + 2};grid-column:${j + 1}`} data-testid={`as-out-${j}`}>{s}</span>{/each}
          {:else if axis === '1'}
            {#each sums as s, i (i)}<span class="c out" style={`grid-row:${i + 1};grid-column:${C + 2}`} data-testid={`as-out-${i}`}>{s}</span>{/each}
          {:else}
            <span class="c out" style={`grid-row:${R + 2};grid-column:${C + 1}`} data-testid="as-out-0">{sums[0]}</span>
          {/if}
        </div>
      </div>
    </div>
  </div>

  <pre class="code"><code data-testid="as-code">{code}</code></pre>
  <p class="line">Result: <code data-testid="as-result">{shown}</code>, shape <code data-testid="as-shape">{fmt(shape)}</code></p>
  <p class="status good" data-testid="as-status" aria-live="polite">{status}</p>
  <p class="widget-hint">The array is <code>G = np.arange(1, 13).reshape(3, 4)</code>. Blue cells are added together; the shading alternates so you can see which cells form one group. The outlined boxes are the result, placed next to the groups it came from.</p>
</div>

<style>
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 44px; cursor: pointer; }
  .chk input { width: 1.2rem; height: 1.2rem; accent-color: var(--accent); }
  .stage { margin-top: 0.6rem; display: grid; justify-items: center; }
  .ax1, .ax0 { margin: 0; font-size: 0.78rem; font-weight: 700; color: var(--text-muted); }
  .row { display: flex; align-items: center; gap: 0.5rem; }
  .ax0 { writing-mode: vertical-rl; transform: rotate(180deg); }
  .g { display: grid; gap: 3px; padding: 0.3rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; }
  .c { height: 2rem; display: grid; place-items: center; border-radius: 5px; font-weight: 700; font-size: 0.85rem; font-variant-numeric: tabular-nums; border: 2px solid transparent; }
  .c.t0 { background: color-mix(in srgb, var(--c-value) 22%, var(--bg-elev)); }
  .c.t1 { background: color-mix(in srgb, var(--c-value) 38%, var(--bg-elev)); }
  .c.all { background: color-mix(in srgb, var(--c-value) 30%, var(--bg-elev)); }
  .c.out { background: var(--bg-elev); border-color: var(--text); }
  .code { margin: 0.7rem 0 0; padding: 0.5rem 0.8rem; background: var(--bg-sunken); border: 1px solid var(--border); border-radius: var(--radius-sm); overflow-x: auto; }
  .code code { background: none; padding: 0; }
  .line { margin: 0.5rem 0.25rem 0; font-size: 0.92rem; }
</style>
