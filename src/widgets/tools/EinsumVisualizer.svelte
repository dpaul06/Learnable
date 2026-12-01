<script lang="ts">
  // P2.3: the Einsum visualizer. Pick a preset or type a spec; every distinct letter gets a size; the arrays are filled with
  // small whole numbers; choose a result cell to see which input cells are multiplied and added to make it.
  import { parseSpec, makeOperands, evaluate, termsFor, unravel, MAX_SIZE, type Arr } from './einsum';
  import presetsJson from './einsumPresets.json';

  type Preset = { id: string; label: string; spec: string; sizes: Record<string, number>; equals: string; shape: number[]; expected: number[] };
  const PRESETS = presetsJson as Preset[];
  const NAMES = ['A', 'B', 'C'];
  const DEFAULT: Record<string, number> = { k: 3, d: 3 };

  let spec = $state(PRESETS[3].spec);
  let sizes = $state<Record<string, number>>({ ...PRESETS[3].sizes });
  let sel = $state(1);
  let current = $state(PRESETS[3].id);

  const sizeOf = (c: string) => sizes[c] ?? DEFAULT[c] ?? 2;
  function usePreset(p: Preset) {
    spec = p.spec;
    sizes = { ...p.sizes };
    sel = 0;
    current = p.id;
  }
  function onSpec(e: Event) {
    spec = (e.currentTarget as HTMLInputElement).value;
    sel = 0;
    current = '';
  }
  function bump(c: string, d: number) {
    sizes[c] = Math.max(1, Math.min(MAX_SIZE, sizeOf(c) + d));
    current = '';
  }

  const parsed = $derived(parseSpec(spec));
  const full = $derived(parsed.ok ? Object.fromEntries(parsed.letters.map((c) => [c, sizeOf(c)])) : {});
  const ops = $derived<Arr[]>(parsed.ok ? makeOperands(parsed, full) : []);
  const res = $derived(parsed.ok ? evaluate(parsed, full, ops) : { shape: [], data: [] });
  const outTotal = $derived(res.data.length);
  const selFlat = $derived(Math.min(sel, Math.max(0, outTotal - 1)));
  const selIdx = $derived(parsed.ok ? unravel(selFlat, res.shape) : []);
  const terms = $derived(parsed.ok ? termsFor(parsed, full, ops, selIdx) : []);
  const hiSets = $derived(ops.map((_, k) => new Set(terms.map((t) => t.cells[k]))));

  const preset = $derived(PRESETS.find((p) => p.spec === spec.replace(/\s+/g, '')));
  const sameAsPreset = $derived(
    !!preset && parsed.ok && preset.shape.join() === res.shape.join() && preset.expected.join() === res.data.join() &&
      Object.entries(preset.sizes).every(([c, v]) => sizeOf(c) === v),
  );

  const nameOfOut = 'R';
  const idxText = (letters: string[]) => (letters.length ? `[${letters.join(',')}]` : '');
  const template = $derived.by(() => {
    if (!parsed.ok) return '';
    const rhs = parsed.inputs.map((l, k) => `${NAMES[k]}${idxText(l)}`).join(' × ');
    const lhs = `${nameOfOut}${idxText(parsed.out)}`;
    return parsed.summed.length ? `${lhs} = sum over ${parsed.summed.join(', ')} of ${rhs}` : `${lhs} = ${rhs}`;
  });
  const MAXT = 6;
  const numeric = $derived.by(() => {
    if (!parsed.ok) return '';
    const shown = terms.slice(0, MAXT).map((t) => t.factors.join(' × '));
    const more = terms.length > MAXT ? ` + … (${terms.length - MAXT} more terms)` : '';
    return `${shown.join(' + ')}${more} = ${res.data[selFlat]}`;
  });
  const selLabel = $derived(parsed.ok && parsed.out.length ? parsed.out.map((c, a) => `${c} = ${selIdx[a]}`).join(', ') : 'the single result');
  const kept = $derived(parsed.ok ? (parsed.out.length ? parsed.out.join(', ') : 'none (the result is one number)') : '');
  const summedText = $derived(parsed.ok ? (parsed.summed.length ? parsed.summed.join(', ') : 'none') : '');
  const modeText = $derived.by(() => {
    if (!parsed.ok) return '';
    if (parsed.implicit) return `No arrow, so NumPy uses the implicit rule: a letter that appears exactly once is kept, in alphabetical order. Written out: ${parsed.explicit}.`;
    return 'Explicit mode: the letters after the arrow are kept, in that order. Every other letter is summed.';
  });
  const call = $derived(parsed.ok ? `np.einsum('${spec.replace(/\s+/g, '')}', ${parsed.inputs.map((_, k) => NAMES[k]).join(', ')})` : '');

  // grid geometry for 0 to 3 axes: (slices, rows, cols)
  const geo = (shape: number[]) => {
    const n = shape.length;
    return { slices: n === 3 ? shape[0] : 1, rows: n === 3 ? shape[1] : n === 2 ? shape[0] : 1, cols: n === 0 ? 1 : shape[n - 1] };
  };
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  const corner = (letters: string[]) => (letters.length === 0 ? '' : letters.length === 1 ? `${letters[0]} →` : `${letters[letters.length - 2]}↓ ${letters[letters.length - 1]}→`);
  const shapeText = (shape: number[]) => (shape.length ? shape.join('×') : 'one number');
</script>

{#snippet block(letters: string[], shape: number[], data: number[], kind: string, name: string, hi: Set<number> | null)}
  {@const g = geo(shape)}
  <div class={`blk ${kind}`} data-testid={`ev-blk-${kind}`}>
    <div class="blk-cap"><strong>{name}</strong> <span class="lt">{letters.length ? letters.join('') : ''}</span> <span class="sh">{shapeText(shape)}</span></div>
    {#each range(g.slices) as s (s)}
      {#if shape.length === 3}<div class="slice-cap">{letters[0]} = {s}</div>{/if}
      <div class="g" style={`grid-template-columns: ${shape.length ? '2.6rem ' : ''}repeat(${g.cols}, minmax(2.3rem, max-content))`}>
        {#if shape.length}
          <span class="corner">{corner(letters)}</span>
          {#each range(g.cols) as c (c)}<span class="hd">{c}</span>{/each}
        {/if}
        {#each range(g.rows) as r (r)}
          {#if shape.length}<span class="hd rowhd">{shape.length >= 2 ? r : ''}</span>{/if}
          {#each range(g.cols) as c (c)}
            {@const flat = (s * g.rows + r) * g.cols + c}
            {#if kind === 'out'}
              <button type="button" class={`c out ${flat === selFlat ? 'on' : ''}`} aria-pressed={flat === selFlat} data-testid={`ev-out-${flat}`}
                aria-label={`Result cell ${letters.length ? unravel(flat, shape).map((v, a) => `${letters[a]} ${v}`).join(', ') : ''} equals ${data[flat]}. Select it to see how it is made.`}
                onclick={() => { sel = flat; }}>{data[flat]}</button>
            {:else}
              <span class={`c ${hi && hi.has(flat) ? 'hi' : ''}`} data-hi={hi && hi.has(flat) ? '1' : '0'} data-testid={`ev-in-${name}-${flat}`}>{data[flat]}</span>
            {/if}
          {/each}
        {/each}
      </div>
    {/each}
  </div>
{/snippet}

<div class="widget ev" data-testid="ev-root" data-valid={parsed.ok ? '1' : '0'}>
  <p class="widget-title">Einsum visualizer: which numbers make one result cell?</p>

  <div class="widget-row presets" role="group" aria-label="Examples">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" aria-pressed={current === p.id} data-testid={`ev-preset-${p.id}`} onclick={() => usePreset(p)}>{p.label}</button>
    {/each}
  </div>

  <div class="specrow">
    <label for="ev-spec" class="speclab">Spec</label>
    <input id="ev-spec" class="spec" type="text" value={spec} oninput={onSpec} spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" data-testid="ev-spec" aria-describedby="ev-msg" />
  </div>

  {#if parsed.ok}
    <p class="callline" data-testid="ev-call"><code>{call}</code>{#if preset} <span class="eq">plain NumPy: <code>{preset.equals}</code></span>{/if}</p>
    <p class="axes" data-testid="ev-axes">Kept: <strong>{kept}</strong>. Summed away: <strong>{summedText}</strong>.</p>
    <p class="widget-hint mode" data-testid="ev-mode" id="ev-msg">{modeText}</p>

    <div class="sizes" role="group" aria-label="Size of each axis letter">
      {#each parsed.letters as c (c)}
        <div class="sz">
          <span class="szl">{c}</span>
          <button type="button" class="sb" aria-label={`Letter ${c}: smaller`} data-testid={`ev-dec-${c}`} disabled={sizeOf(c) <= 1} onclick={() => bump(c, -1)}>−</button>
          <span class="sv" data-testid={`ev-size-${c}`} aria-label={`size of ${c}`}>{sizeOf(c)}</span>
          <button type="button" class="sb" aria-label={`Letter ${c}: larger`} data-testid={`ev-inc-${c}`} disabled={sizeOf(c) >= MAX_SIZE} onclick={() => bump(c, 1)}>+</button>
        </div>
      {/each}
    </div>

    <div class="pic" data-testid="ev-pic" data-shape={res.shape.join('x')}>
      {#each ops as op, k (k)}
        {@render block(op.letters, op.shape, op.data, `in${k}`, NAMES[k], hiSets[k])}
      {/each}
      <div class="arrow" aria-hidden="true">→</div>
      {@render block(parsed.out, res.shape, res.data, 'out', nameOfOut, null)}
    </div>

    <div class="explain" data-testid="ev-explain" aria-live="polite">
      <p class="sel">Selected: <strong>{nameOfOut}</strong> where {selLabel}. It is built from <strong>{terms.length}</strong> product{terms.length === 1 ? '' : 's'}; the cells used are marked in the inputs.</p>
      <p class="tpl" data-testid="ev-template">{template}</p>
      <p class="num" data-testid="ev-terms">{numeric}</p>
    </div>

    <p class="verdict {sameAsPreset ? 'good' : ''}" data-testid="ev-verdict">
      {#if sameAsPreset}Same numbers as NumPy: this example was run with <code>np.einsum</code> on the same arrays when the lesson was written.{:else}Computed here with the einsum rule. Not checked against NumPy for this exact spec and these sizes: paste it into a code cell to see NumPy's answer.{/if}
    </p>
  {:else}
    <p class="status bad" role="alert" data-testid="ev-error" id="ev-msg">{parsed.error}</p>
    <p class="widget-hint">Try one of the examples above, or fix the spec.</p>
  {/if}
</div>

<style>
  .presets { margin-top: 0; }
  .specrow { display: flex; align-items: center; gap: 0.5rem; margin-top: 0.7rem; }
  .speclab { font-weight: 700; font-size: 0.9rem; }
  .spec { flex: 1; min-width: 0; min-height: 44px; padding: 0.3rem 0.6rem; border: 1.5px solid var(--border); border-radius: 8px; background: var(--bg-elev); color: var(--text); font-family: var(--font-mono, monospace); font-size: 1rem; }
  .spec:focus-visible, .sb:focus-visible, .c.out:focus-visible, .btn:focus-visible { outline: 3px solid var(--focus, var(--accent)); outline-offset: 1px; }
  .callline { margin: 0.6rem 0.25rem 0; font-size: 0.9rem; overflow-wrap: anywhere; }
  .eq { color: var(--text-muted); margin-left: 0.4rem; }
  .axes { margin: 0.3rem 0.25rem 0; font-size: 0.9rem; }
  .mode { margin-top: 0.2rem; }
  .sizes { display: flex; flex-wrap: wrap; gap: 0.4rem 0.9rem; margin-top: 0.6rem; }
  .sz { display: inline-flex; align-items: center; gap: 0.15rem; }
  .szl { font-family: var(--font-mono, monospace); font-weight: 800; width: 1.2rem; text-align: center; }
  .sb { width: 44px; height: 44px; border: 1.5px solid var(--border); border-radius: 8px; background: var(--bg-elev); color: var(--text); font-size: 1.2rem; font-weight: 700; cursor: pointer; }
  .sb:disabled { opacity: 0.4; cursor: not-allowed; }
  .sv { min-width: 1.4rem; text-align: center; font-weight: 800; font-variant-numeric: tabular-nums; }

  .pic { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: center; gap: 0.7rem 0.9rem; margin-top: 0.8rem; }
  .arrow { align-self: center; font-size: 1.4rem; font-weight: 800; color: var(--text-muted); }
  @media (max-width: 40rem) { .arrow { flex-basis: 100%; text-align: center; line-height: 1; } }
  .blk { display: grid; gap: 0.3rem; justify-items: start; max-width: 100%; }
  .blk-cap { font-size: 0.85rem; display: flex; flex-wrap: wrap; gap: 0.2rem 0.45rem; align-items: baseline; }
  .lt { font-family: var(--font-mono, monospace); font-weight: 700; }
  .sh { color: var(--text-muted); font-size: 0.8rem; }
  .blk.in0 .blk-cap strong { color: var(--c-value); }
  .blk.in1 .blk-cap strong { color: var(--c-second); }
  .slice-cap { font-size: 0.78rem; font-weight: 700; color: var(--text-muted); margin-top: 0.15rem; }
  .g { display: grid; gap: 2px; padding: 0.2rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg-sunken); }
  .corner { font-size: 0.7rem; font-weight: 700; color: var(--text-muted); display: grid; place-items: center; white-space: nowrap; }
  .hd { font-size: 0.72rem; color: var(--text-muted); font-weight: 700; display: grid; place-items: center; min-height: 1.1rem; }
  .c { height: 2rem; display: grid; place-items: center; border-radius: 4px; border: 1.5px solid var(--border); background: var(--bg-elev); font-size: 0.85rem; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--text); padding: 0; font-family: inherit; }
  .in0 .c.hi { background: color-mix(in srgb, var(--c-value) 30%, var(--bg-elev)); border: 2.5px solid var(--c-value); }
  .in1 .c.hi { background: color-mix(in srgb, var(--c-second) 30%, var(--bg-elev)); border: 2.5px solid var(--c-second); }
  .in2 .c.hi { background: color-mix(in srgb, var(--text-muted) 30%, var(--bg-elev)); border: 2.5px solid var(--text); }
  .c.out { cursor: pointer; min-width: 2.3rem; }
  .c.out.on { border: 3px solid var(--accent); background: color-mix(in srgb, var(--accent) 22%, var(--bg-elev)); }

  .explain { margin-top: 0.8rem; padding: 0.55rem 0.7rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-sunken); }
  .explain p { margin: 0.2rem 0; font-size: 0.9rem; }
  .tpl { font-family: var(--font-mono, monospace); overflow-wrap: anywhere; }
  .num { font-family: var(--font-mono, monospace); font-weight: 700; overflow-wrap: anywhere; }
  .verdict { margin: 0.6rem 0.25rem 0; font-size: 0.85rem; color: var(--text-muted); }
  .verdict.good { color: var(--c-good); font-weight: 600; }
  .status.bad { margin: 0.7rem 0.25rem 0; color: var(--c-bad); font-weight: 600; font-size: 0.95rem; border-left: 4px solid var(--c-bad); padding-left: 0.6rem; }
</style>
