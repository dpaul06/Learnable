<script lang="ts">
  // P12.8: an invented mini-paper read in three passes (Keshav's three-pass method). Each pass dims what it does not read
  // and has notes: a question to ask, and what this paper says. All data is in miniPaper.ts (made up for the lesson).
  import { BLOCKS, PASSES, ROWS, FIG, mean, sd, type PassId, type Seg } from './miniPaper';

  let pass = $state<PassId>(1);
  let idx = $state(0);
  let shown = $state(false);
  let zero = $state(false);

  const P = $derived(PASSES.find((p) => p.id === pass)!);
  const note = $derived(P.notes[idx]);
  const isAct = (id: string) => note.seg === id || (note.also?.includes(id) ?? false);
  // the abstract block gets its own badge only for notes that do not mark single claims
  const blockBadges = () => P.notes.map((n, i) => ((n.seg === 'abstract' || n.also?.includes('abstract')) && !n.also?.some((a) => /^c\d$/.test(a)) ? i + 1 : 0)).filter((x) => x > 0);
  const badges = (id: string) => P.notes.map((n, i) => (n.seg === id || n.also?.includes(id) ? i + 1 : 0)).filter((x) => x > 0);
  const WHERE: Record<string, string> = {
    title: 'the title', abstract: 'the abstract', 'h-method': 'the section headings', limits: 'Section 3, Limitations',
    'setup-default': '\u201cBaselines use the default learning rate 0.1.\u201d', 'setup-split': '\u201cthe best test accuracy\u201d in Section 2',
    'setup-tries': '\u201cFor GRS we tried six learning rates\u201d', 'setup-details': '\u201cOther training details follow common practice.\u201d',
    'table-cap': 'the caption of Table 1', 'table-grs': 'the bold GRS row of Table 1', 'table-params': 'the Params column of Table 1',
    'fig-axis': 'the y-axis of Figure 1', 'fig-bars': 'the error bars of Figure 1', 'eq-lambda': 'the symbol \u03bb in the equation', equation: 'the equation in Section 1',
  };
  function setPass(p: PassId) { pass = p; idx = 0; shown = false; }
  function go(i: number) { idx = i; shown = false; }
  const next = () => go((idx + 1) % P.notes.length);

  const stats = ROWS.map((r) => ({ ...r, m: mean(r.seeds), s: sd(r.seeds) }));
  const best = Math.max(...stats.map((r) => r.m));

  // figure
  const W = 326, H = 196, L = 50, R = 316, T = 14, B = 160;
  const yMin = $derived(zero ? FIG.yMinZero : FIG.yMinTruncated);
  const yMax = $derived(zero ? FIG.yMaxZero : FIG.yMaxTruncated);
  const Y = (v: number) => B - ((Math.min(Math.max(v, yMin), yMax) - yMin) / (yMax - yMin)) * (B - T);
  const ticks = $derived(zero ? [0, 25, 50, 75, 100] : [80, 81, 82, 83, 84]);
  const bx = (k: number) => L + 20 + k * 90;
  const BW = 50;
  const dimBlk = (passes: PassId[]) => !passes.includes(pass);
</script>

{#snippet seg(s: Seg)}
  {#if s.id}
    {@const b = badges(s.id)}
    <span class="seg" class:mk={b.length > 0} class:act={isAct(s.id)} data-seg={s.id}>{s.t}{#if b.length}<sup class="bd" aria-hidden="true">{b.join(',')}</sup>{/if}</span>
  {:else}{s.t}{/if}
{/snippet}
{#snippet tag(id: string, text: string)}
  {@const b = badges(id)}
  <span class="seg" class:mk={b.length > 0} class:act={isAct(id)} data-seg={id}>{text}{#if b.length}<sup class="bd" aria-hidden="true">{b.join(',')}</sup>{/if}</span>
{/snippet}

<div class="widget ap" data-testid="ap-root" data-pass={pass} data-note={note.id} data-zero={zero} data-shown={shown}>
  <div class="grp" role="group" aria-label="Reading pass">
    {#each PASSES as p (p.id)}
      <button type="button" class="btn" class:active={pass === p.id} aria-pressed={pass === p.id} data-testid={`ap-pass-${p.id}`} onclick={() => setPass(p.id)}>{p.name}</button>
    {/each}
  </div>
  <p class="goal" data-testid="ap-goal"><b>{P.name}, {P.time}.</b> {P.goal}</p>

  <div class="notes">
    <div class="chips" role="group" aria-label="Notes of this pass">
      {#each P.notes as n, i (n.id)}
        <button type="button" class="btn chip" class:active={idx === i} aria-pressed={idx === i} aria-label={`Note ${i + 1} of ${P.notes.length}`} data-testid={`ap-chip-${i}`} onclick={() => go(i)}>{i + 1}</button>
      {/each}
    </div>
    <p class="ask" data-testid="ap-ask" aria-live="polite"><b>Note {idx + 1} of {P.notes.length}:</b> {note.ask}</p>
    <p class="where">Look at: {WHERE[note.seg]}</p>
    <div class="row">
      <button type="button" class="btn" aria-expanded={shown} data-testid="ap-show" onclick={() => (shown = !shown)}>{shown ? 'Hide' : 'Show what this paper says'}</button>
      <button type="button" class="btn" data-testid="ap-next" onclick={next}>Next note</button>
    </div>
    {#if shown}<p class="see" data-testid="ap-see">{note.see}</p>{/if}
  </div>

  <article class="paper" aria-label="Made-up paper (invented for this lesson)">
    <p class="stamp">Made-up paper, invented for this lesson. Every name, number and claim in it is invented.</p>
    {#each BLOCKS as blk (blk.id)}
      {#if blk.kind === 'title'}
        <h4 class="p-title" class:dim={dimBlk(blk.passes)}>{@render seg(blk.parts![0])}</h4>
      {:else if blk.kind === 'abstract'}
        <div class="p-abs" class:dim={dimBlk(blk.passes)} class:blkact={isAct('abstract')}><b>Abstract.</b>{' '}{#each blk.parts! as s}{@render seg(s)}{/each}{#if blockBadges().length}<sup class="bd" aria-hidden="true">{blockBadges().join(',')}</sup>{/if}</div>
      {:else if blk.kind === 'heading'}
        <h5 class="p-h" class:dim={dimBlk(blk.passes)}>{@render seg(blk.parts![0])}</h5>
      {:else if blk.kind === 'para'}
        <p class="p-par" class:dim={dimBlk(blk.passes)}>{#each blk.parts! as s}{@render seg(s)}{/each}</p>
      {:else if blk.kind === 'equation'}
        <div class="p-eq" class:dim={dimBlk(blk.passes)} class:blkact={isAct('equation')} role="math" aria-label="y equals x plus sigma of lambda times u transpose x, times W x">
          <span aria-hidden="true">y = x + σ(</span><span aria-hidden="true">{@render tag('eq-lambda', 'λ')}</span><span aria-hidden="true"> u<sup class="tr">T</sup>x) · W x</span>{#if badges('equation').length}<sup class="bd" aria-hidden="true">{badges('equation').join(',')}</sup>{/if}
        </div>
      {:else if blk.kind === 'table'}
        <div class="p-tab" class:dim={dimBlk(blk.passes)}>
          <table>
            <thead><tr><th scope="col">Method</th><th scope="col">{@render tag('table-params', 'Params (K)')}</th><th scope="col">Test acc. (%)</th></tr></thead>
            <tbody>
              {#each stats as r (r.id)}
                <tr><th scope="row">{r.name}</th><td>{r.paramsK}</td><td>{#if r.m === best}<b>{@render tag('table-grs', `${r.m.toFixed(1)} ± ${r.s.toFixed(1)}`)}</b>{:else}{r.m.toFixed(1)} ± {r.s.toFixed(1)}{/if}</td></tr>
              {/each}
            </tbody>
          </table>
          <p class="cap">Table 1. Test accuracy on Pebbles-10, {@render tag('table-cap', 'mean ± std over 3 seeds')}. Best in bold.</p>
        </div>
      {:else if blk.kind === 'figure'}
        <div class="p-fig" class:dim={dimBlk(blk.passes)}>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Bar chart of test accuracy: Plain ${stats[0].m.toFixed(1)}, Skip ${stats[1].m.toFixed(1)}, GRS ${stats[2].m.toFixed(1)}, y-axis from ${yMin} to ${yMax}, with error bars`}>
            <g class="axis" class:hl={isAct('fig-axis')}>
              <line x1={L} y1={T} x2={L} y2={B} />
              <line x1={L} y1={B} x2={R} y2={B} />
              {#each ticks as t (t)}
                <line x1={L - 4} y1={Y(t)} x2={L} y2={Y(t)} />
                <text class="tk" x={L - 7} y={Y(t) + 3.5} text-anchor="end">{t}</text>
              {/each}
              <text class="yl" transform={`rotate(-90 11 ${(T + B) / 2})`} x="11" y={(T + B) / 2 + 4} text-anchor="middle">Test accuracy (%)</text>
            </g>
            {#each stats as r, k (r.id)}
              <rect class="bar" class:grs={r.id === 'grs'} x={bx(k)} y={Y(r.m)} width={BW} height={Math.max(B - Y(r.m), 0)} />
              <text class="xl" x={bx(k) + BW / 2} y={B + 15} text-anchor="middle">{r.name.split(' ')[0]}</text>
              <text class="val" x={bx(k) + BW / 2} y={Math.max(Y(r.m + r.s) - 4, T + 8)} text-anchor="middle">{r.m.toFixed(1)}</text>
            {/each}
            <g class="eb" class:hl={isAct('fig-bars')}>
              {#each stats as r, k (r.id)}
                <line x1={bx(k) + BW / 2} y1={Y(r.m - r.s)} x2={bx(k) + BW / 2} y2={Y(r.m + r.s)} />
                <line x1={bx(k) + BW / 2 - 6} y1={Y(r.m - r.s)} x2={bx(k) + BW / 2 + 6} y2={Y(r.m - r.s)} />
                <line x1={bx(k) + BW / 2 - 6} y1={Y(r.m + r.s)} x2={bx(k) + BW / 2 + 6} y2={Y(r.m + r.s)} />
              {/each}
            </g>
          </svg>
          <p class="cap">Figure 1. Test accuracy of the three networks. Error bars shown.{#if badges('fig-axis').length}<sup class="bd" aria-hidden="true">{badges('fig-axis').join(',')}</sup>{/if}{#if badges('fig-bars').length}<sup class="bd" aria-hidden="true">{badges('fig-bars').join(',')}</sup>{/if}</p>
          <button type="button" class="btn small" aria-pressed={zero} data-testid="ap-zero" onclick={() => (zero = !zero)}>Start y-axis at 0</button>
        </div>
      {/if}
    {/each}
  </article>
</div>

<style>
  .ap .btn { min-height: 44px; }
  .grp { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.4rem; }
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .goal { margin: 0.6rem 0.1rem 0.4rem; font-size: 0.88rem; }
  .notes { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.55rem; background: var(--bg-sunken); }
  .chips { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .chip { min-width: 44px; padding: 0.3rem 0.5rem; }
  .ask { margin: 0.5rem 0.1rem 0.2rem; font-size: 0.92rem; }
  .where { margin: 0 0.1rem 0.5rem; font-size: 0.82rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .see { margin: 0.6rem 0.1rem 0.1rem; font-size: 0.9rem; padding: 0.5rem 0.6rem; border-left: 3px solid var(--accent); background: var(--bg-elev); overflow-wrap: anywhere; }
  .paper { margin-top: 0.8rem; padding: 0.8rem 0.8rem 0.6rem; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-elev); font-family: Georgia, 'Times New Roman', serif; font-size: 0.86rem; line-height: 1.4; }
  .stamp { margin: 0 0 0.5rem; font-family: var(--font-sans); font-size: 0.75rem; color: var(--text-muted); }
  .p-title { margin: 0.2rem 0 0.6rem; font-size: 1.05rem; line-height: 1.25; text-align: center; }
  .p-abs, .p-par { margin: 0.2rem 0 0.5rem; }
  .p-h { margin: 0.7rem 0 0.2rem; font-size: 0.95rem; }
  .p-eq { margin: 0.4rem 0 0.6rem; padding: 0.4rem; text-align: center; font-style: italic; font-size: 1.05rem; border-radius: var(--radius-sm); }
  .dim { color: var(--text-muted); }
  .dim :global(.seg), .dim .bd { color: inherit; }
  .blkact { background: var(--accent-soft); outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 3px; }
  .seg.mk { text-decoration: underline dotted; text-decoration-thickness: 2px; text-underline-offset: 3px; }
  .seg.act { background: var(--accent-soft); outline: 2px solid var(--accent); outline-offset: 1px; border-radius: 2px; text-decoration: underline solid; }
  .tr { font-size: 0.7em; font-style: normal; }
  .bd { font-family: var(--font-sans); font-style: normal; font-weight: 700; font-size: 0.68rem; color: var(--accent); margin-left: 1px; }
  .p-tab table { border-collapse: collapse; width: 100%; font-family: var(--font-sans); font-size: 0.82rem; }
  .p-tab th, .p-tab td { padding: 0.25rem 0.35rem; border-bottom: 1px solid var(--border); text-align: left; }
  .p-tab thead th { border-bottom: 2px solid var(--border-strong); }
  .cap { margin: 0.3rem 0 0.4rem; font-family: var(--font-sans); font-size: 0.78rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .p-fig svg { width: 100%; max-width: 26rem; height: auto; display: block; margin: 0 auto; }
  .p-fig .btn.small { min-height: 44px; font-size: 0.85rem; }
  .axis line { stroke: var(--c-axis); stroke-width: 1; }
  .axis text { fill: var(--text-muted); font-family: var(--font-sans); font-size: 10px; }
  .axis.hl line { stroke: var(--accent); stroke-width: 3; }
  .axis.hl text { fill: var(--accent); font-weight: 700; }
  .bar { fill: var(--c-neutral); }
  .bar.grs { fill: var(--c-value); }
  .eb line { stroke: var(--text); stroke-width: 1.5; }
  .eb.hl line { stroke: var(--accent); stroke-width: 3.5; }
  .xl, .val { fill: var(--text); font-family: var(--font-sans); font-size: 10.5px; }
  .val { font-weight: 700; }
  :global(html[data-lite='true']) .ap * { transition: none; animation: none; }
</style>
