<script lang="ts">
  // P1.B15: concept map of a tiny transformer-style block. Pick a node to see the operation, its shapes for the chosen
  // (B, T, d, h), the linear-algebra lessons it uses and the later lesson that teaches it.
  import { NODES, B_OPTIONS, T_OPTIONS, D_OPTIONS, H_OPTIONS, DEFAULTS, EXAMPLE, dimValues, shapeText, shapeValues, fmtInt, type Settings } from './conceptMap';

  type Info = { title: string; url: string | null };
  let { lessons = {} }: { lessons?: Record<string, Info> } = $props();

  let sel = $state(0);
  let B = $state(DEFAULTS.B);
  let T = $state(DEFAULTS.T);
  let d = $state(DEFAULTS.d);
  let h = $state(DEFAULTS.h);

  const hEff = $derived(Math.min(h, d));
  const hOpts = $derived(H_OPTIONS.filter((x) => x <= d));
  const settings = $derived<Settings>({ B, T, d, h: hEff });
  const v = $derived(dimValues(settings));
  const node = $derived(NODES[sel]);
  const params = $derived(node.params(v));
  const extra = $derived(node.extra ? node.extra(v) : null);

  function bump(opts: number[], cur: number, dir: 1 | -1) {
    const i = opts.indexOf(cur);
    return opts[Math.max(0, Math.min(opts.length - 1, i + dir))];
  }
  const setD = (dir: 1 | -1) => { d = bump(D_OPTIONS, d, dir); h = Math.min(h, d); };
  const reset = () => { B = EXAMPLE.B; T = EXAMPLE.T; d = EXAMPLE.d; h = EXAMPLE.h; };
  const pick = (i: number) => { sel = Math.max(0, Math.min(NODES.length - 1, i)); };
  const label = (id: string) => (lessons[id] ? `${id}: ${lessons[id].title}` : id);
  const outShape = (i: number) => {
    const rows = NODES[i].rows;
    return shapeValues(rows[rows.length - 1].dims, v);
  };
</script>

<div class="widget cm" data-testid="cm-root" data-node={node.key} data-b={B} data-t={T} data-d={d} data-h={hEff}>
  <p class="widget-title">One block of a transformer, one operation at a time</p>

  <div class="ctrls" role="group" aria-label="Sizes">
    <div class="st" role="group" aria-label="B, the batch size">
      <span class="sl">B <em>examples</em></span>
      <button type="button" class="sb" aria-label="Decrease B" disabled={B === B_OPTIONS[0]} onclick={() => (B = bump(B_OPTIONS, B, -1))} data-testid="cm-B-dec">&minus;</button>
      <span class="sv" data-testid="cm-B">{B}</span>
      <button type="button" class="sb" aria-label="Increase B" disabled={B === B_OPTIONS[B_OPTIONS.length - 1]} onclick={() => (B = bump(B_OPTIONS, B, 1))} data-testid="cm-B-inc">+</button>
    </div>
    <div class="st" role="group" aria-label="T, the number of tokens">
      <span class="sl">T <em>tokens</em></span>
      <button type="button" class="sb" aria-label="Decrease T" disabled={T === T_OPTIONS[0]} onclick={() => (T = bump(T_OPTIONS, T, -1))} data-testid="cm-T-dec">&minus;</button>
      <span class="sv" data-testid="cm-T">{T}</span>
      <button type="button" class="sb" aria-label="Increase T" disabled={T === T_OPTIONS[T_OPTIONS.length - 1]} onclick={() => (T = bump(T_OPTIONS, T, 1))} data-testid="cm-T-inc">+</button>
    </div>
    <div class="st" role="group" aria-label="d, the width of a token vector">
      <span class="sl">d <em>width</em></span>
      <button type="button" class="sb" aria-label="Decrease d" disabled={d === D_OPTIONS[0]} onclick={() => setD(-1)} data-testid="cm-d-dec">&minus;</button>
      <span class="sv" data-testid="cm-d">{d}</span>
      <button type="button" class="sb" aria-label="Increase d" disabled={d === D_OPTIONS[D_OPTIONS.length - 1]} onclick={() => setD(1)} data-testid="cm-d-inc">+</button>
    </div>
    <div class="st" role="group" aria-label="h, the number of heads">
      <span class="sl">h <em>heads</em></span>
      <button type="button" class="sb" aria-label="Decrease h" disabled={hEff === hOpts[0]} onclick={() => (h = bump(hOpts, hEff, -1))} data-testid="cm-h-dec">&minus;</button>
      <span class="sv" data-testid="cm-h">{hEff}</span>
      <button type="button" class="sb" aria-label="Increase h" disabled={hEff === hOpts[hOpts.length - 1]} onclick={() => (h = bump(hOpts, hEff, 1))} data-testid="cm-h-inc">+</button>
    </div>
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" onclick={reset} data-testid="cm-example">Use the lesson&rsquo;s example (B=1, T=3, d=2, h=1)</button>
    <span class="dk" data-testid="cm-dk">d<sub>k</sub> = d / h = {v.dk}</span>
  </div>

  <div class="body">
    <ol class="chain" aria-label="Operations, in order">
      {#each NODES as n, i (n.key)}
        <li>
          <button type="button" class="node" class:on={sel === i} aria-pressed={sel === i} aria-label={`Step ${i + 1}: ${n.name}, output shape ${outShape(i)}`} onclick={() => pick(i)} data-testid={`cm-node-${n.key}`}>
            <span class="num">{i + 1}</span>
            <span class="nm">{n.name}</span>
            <span class="os" data-testid={`cm-out-${n.key}`}>{outShape(i)}</span>
          </button>
          {#if i < NODES.length - 1}<span class="arrow" aria-hidden="true">&darr;</span>{/if}
        </li>
      {/each}
    </ol>

    <section class="detail" aria-live="polite" data-testid="cm-detail">
      <h4 class="dh" data-testid="cm-name"><span class="num big">{sel + 1}</span> {node.name}</h4>
      <p class="op" data-testid="cm-op">{node.op}</p>

      <p class="lab">Shapes</p>
      <ul class="shapes">
        {#each node.rows as r, k (k)}
          <li>
            <span class="rn">{r.name}</span>
            <span class="rs" data-testid={`cm-sym-${k}`}>{shapeText(r.dims)}</span>
            <span class="rv" data-testid={`cm-shape-${k}`}>{shapeValues(r.dims, v)}</span>
            {#if r.note}<span class="rt">{r.note}</span>{/if}
          </li>
        {/each}
      </ul>
      <p class="hint">Symbols, then the numbers for the sizes above.</p>

      {#if params}
        <p class="par" data-testid="cm-params">Learned numbers: {params.text} = <strong>{fmtInt(params.count)}</strong></p>
      {:else}
        <p class="par" data-testid="cm-params">Learned numbers: none in this step.</p>
      {/if}
      {#if extra}<p class="par" data-testid="cm-extra">{extra}</p>{/if}
      <p class="note" data-testid="cm-note">{node.note}</p>

      <p class="lab">Linear algebra used</p>
      <ul class="links" data-testid="cm-la">
        {#each node.la as id (id)}
          <li>{#if lessons[id]?.url}<a href={lessons[id].url} data-testid="cm-link">{label(id)}</a>{:else}<span data-testid="cm-soon">{label(id)} (coming soon)</span>{/if}</li>
        {/each}
      </ul>
      <p class="lab">Taught in detail later</p>
      <ul class="links" data-testid="cm-later">
        {#each node.later as id (id)}
          <li>{#if lessons[id]?.url}<a href={lessons[id].url} data-testid="cm-link">{label(id)}</a>{:else}<span data-testid="cm-soon">{label(id)} (coming soon)</span>{/if}</li>
        {/each}
      </ul>

      <div class="widget-row nav">
        <button type="button" class="btn btn-small" disabled={sel === 0} onclick={() => pick(sel - 1)} data-testid="cm-prev">&larr; Previous step</button>
        <button type="button" class="btn btn-small" disabled={sel === NODES.length - 1} onclick={() => pick(sel + 1)} data-testid="cm-next">Next step &rarr;</button>
      </div>
    </section>
  </div>
  <p class="widget-hint">Tap a step to see it. Shapes are for a made-up vocabulary of V = 1000 entries; <code>m</code> is the hidden width of the dense layer, 4d. Real models are far bigger.</p>
</div>

<style>
  .ctrls { display: grid; grid-template-columns: 1fr 1fr; gap: 0.4rem 0.6rem; }
  @media (min-width: 40rem) { .ctrls { grid-template-columns: repeat(4, 1fr); } }
  .st { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 0.2rem; border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.25rem 0.35rem; background: var(--bg-sunken); min-width: 0; }
  .sl { grid-column: 1 / -1; font-weight: 800; font-size: 0.95rem; }
  .sl em { font-style: normal; font-weight: 500; font-size: 0.78rem; color: var(--text-muted); }
  .sb { width: 44px; height: 44px; border: 1.5px solid var(--border); border-radius: 8px; background: var(--bg-elev); color: var(--text); font-size: 1.2rem; font-weight: 700; cursor: pointer; }
  .sb:disabled { opacity: 0.4; cursor: not-allowed; }
  .sb:focus-visible, .node:focus-visible, .btn:focus-visible { outline: 3px solid var(--focus, var(--accent)); outline-offset: 1px; }
  .sv { text-align: center; font-weight: 800; font-size: 1.1rem; font-variant-numeric: tabular-nums; }
  .dk { font-size: 0.9rem; font-weight: 600; color: var(--text-muted); }

  .body { display: grid; gap: 0.9rem; margin-top: 0.8rem; }
  @media (min-width: 52rem) { .body { grid-template-columns: minmax(15rem, 20rem) 1fr; align-items: start; } }
  .chain { list-style: none; margin: 0; padding: 0; display: grid; gap: 0; }
  .chain li { display: grid; justify-items: stretch; margin: 0; }
  .arrow { text-align: center; color: var(--text-muted); font-weight: 800; line-height: 1.1; }
  .node { display: grid; grid-template-columns: 1.7rem 1fr; grid-template-rows: auto auto; column-gap: 0.5rem; align-items: center; text-align: left; min-height: 48px; width: 100%; padding: 0.35rem 0.6rem; border: 2px solid var(--border); border-radius: 10px; background: var(--bg-elev); color: var(--text); font: inherit; cursor: pointer; min-width: 0; }
  .node:hover { border-color: var(--accent); }
  .node.on { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); box-shadow: 0 0 0 1px var(--accent); }
  .num { grid-row: 1 / 3; display: grid; place-items: center; width: 1.7rem; height: 1.7rem; border-radius: 50%; background: var(--bg-sunken); border: 1.5px solid var(--text-muted); font-size: 0.82rem; font-weight: 800; }
  .node.on .num { background: var(--accent); color: var(--bg); border-color: var(--accent); }
  .nm { font-weight: 700; font-size: 0.92rem; overflow-wrap: anywhere; }
  .os { font-family: var(--font-mono, monospace); font-size: 0.78rem; color: var(--c-value); overflow-wrap: anywhere; }

  .detail { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.7rem 0.8rem; background: var(--bg-sunken); min-width: 0; }
  .dh { margin: 0 0 0.4rem; font-size: 1.05rem; display: flex; align-items: center; gap: 0.5rem; }
  .num.big { grid-row: auto; flex: none; }
  .op { margin: 0 0 0.5rem; font-size: 0.93rem; }
  .lab { margin: 0.6rem 0 0.2rem; font-size: 0.78rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted); }
  .shapes { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.35rem; }
  .shapes li { display: grid; grid-template-columns: 1fr; gap: 0.05rem; margin: 0; padding: 0.3rem 0.5rem; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 6px; font-size: 0.88rem; min-width: 0; }
  .rn { font-weight: 700; overflow-wrap: anywhere; }
  .rs { font-family: var(--font-mono, monospace); color: var(--text-muted); overflow-wrap: anywhere; }
  .rv { font-family: var(--font-mono, monospace); color: var(--c-value); font-weight: 700; overflow-wrap: anywhere; }
  .rt { font-size: 0.8rem; color: var(--text-muted); }
  .hint { margin: 0.25rem 0 0; font-size: 0.78rem; color: var(--text-muted); }
  .par { margin: 0.5rem 0 0; font-size: 0.9rem; overflow-wrap: anywhere; }
  .note { margin: 0.5rem 0 0; font-size: 0.9rem; }
  .links { margin: 0; padding-left: 1.1rem; font-size: 0.9rem; }
  .links li { margin: 0.15rem 0; overflow-wrap: anywhere; }
  .links span { color: var(--text-muted); }
  .nav { margin-top: 0.7rem; }
</style>
