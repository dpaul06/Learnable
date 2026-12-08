<script lang="ts">
  // P10.C8 signature widget: a real config.json next to the real model code. Tap a field to see which lines of the
  // installed transformers source it controls, or step through one forward pass. No animation; Lite Mode safe.
  import {
    MODELS, VERSION, TOUR, TOKENS, KIND_LABEL, fieldsFor, valueText, count, excerpt, fmt, isLong,
    type Hl, type Excerpt, type Model,
  } from './ArchReadFns';

  let mi = $state(0);
  let mode = $state<'fields' | 'tour'>('fields');
  let sel = $state('num_key_value_heads');
  let step = $state(0);

  const m = $derived(MODELS[mi]);
  const c = $derived(count(m));
  const fields = $derived(fieldsFor(m));
  const cur = $derived(fields.find((f) => f.key === sel) ?? fields[0]);
  const stepDef = $derived(TOUR[step]);

  const exList = $derived(mode === 'fields' ? cur.ex : stepDef.ex);

  function lineRange(e: Excerpt): string {
    const ns = e.lines.filter((l) => l.n !== null).map((l) => l.n as number);
    return ns.length === 1 ? `line ${ns[0]}` : `lines ${ns[0]} to ${ns[ns.length - 1]}`;
  }
  /** the line cut into plain pieces and pieces that match a marked name, for the underlined marks */
  function segs(t: string, subs: string[]): { s: string; h: boolean }[] {
    const hit = new Array<boolean>(t.length).fill(false);
    for (const sub of subs) {
      let i = t.indexOf(sub);
      while (i >= 0) { for (let k = i; k < i + sub.length; k++) hit[k] = true; i = t.indexOf(sub, i + 1); }
    }
    const out: { s: string; h: boolean }[] = [];
    for (let k = 0; k < t.length; k++) {
      if (out.length && out[out.length - 1].h === hit[k]) out[out.length - 1].s += t[k];
      else out.push({ s: t[k], h: hit[k] });
    }
    return out;
  }
  let root = $state<HTMLElement>();
  // bring the first marked name into view inside each code box (the box scrolls sideways on a phone)
  $effect(() => {
    void exList; void m.id;
    if (!root) return;
    root.querySelectorAll<HTMLElement>('.codebox').forEach((box) => {
      const mk = box.querySelector<HTMLElement>('mark.h');
      box.scrollLeft = mk && mk.offsetLeft + mk.offsetWidth > box.clientWidth - 12 ? mk.offsetLeft - 90 : 0;
    });
  });
  function isHl(t: string, subs: string[]): boolean {
    return subs.some((s) => t.includes(s));
  }
  function hlFor(h: Hl): string[] {
    return (m.fam === 'qwen2' && h.hlQ) || h.hl;
  }
  /** split `code` marks of the annotation text into plain and code parts */
  function parts(s: string): { t: string; code: boolean }[] {
    return s.split('`').map((t, i) => ({ t, code: i % 2 === 1 }));
  }
  const nHl = $derived(
    exList.reduce((a, h) => a + excerpt(h.ex, m.fam).lines.filter((l) => l.n !== null && isHl(l.t, hlFor(h))).length, 0),
  );
  const anyLong = $derived(exList.some((h) => isLong(excerpt(h.ex, m.fam))));

  function pickModel(i: number) {
    mi = i;
  }
  function go(d: number) {
    step = Math.min(TOUR.length - 1, Math.max(0, step + d));
  }
  function shown(mo: Model): string {
    return `${mo.name}`;
  }
</script>

{#snippet rich(s: string)}
  {#each parts(s) as p}{#if p.code}<code>{p.t}</code>{:else}{p.t}{/if}{/each}
{/snippet}

<div class="ar" bind:this={root} data-testid="ar-root" data-model={m.id} data-mode={mode} data-field={cur.key} data-step={step} data-hl={nHl}>
  <div class="title">Model <span class="sub">(config.json and code, read from the installed library)</span></div>
  <div class="row">
    {#each MODELS as mo, i}
      <button type="button" class="pill" aria-pressed={mi === i} data-testid={`ar-model-${mo.id}`} onclick={() => pickModel(i)}>{shown(mo)}</button>
    {/each}
  </div>

  <div class="title">View</div>
  <div class="row">
    <button type="button" class="pill" aria-pressed={mode === 'fields'} data-testid="ar-mode-fields" onclick={() => (mode = 'fields')}>By config field</button>
    <button type="button" class="pill" aria-pressed={mode === 'tour'} data-testid="ar-mode-tour" onclick={() => (mode = 'tour')}>Follow a forward pass</button>
  </div>

  {#if mode === 'fields'}
    <div class="title">config.json <span class="sub">(tap a line)</span></div>
    <div class="fields" role="group" aria-label="Fields of config.json">
      {#each fields as f}
        <button type="button" class="fld" class:dashed={!!f.virtual} class:wide={f.key.length > 21} aria-pressed={cur.key === f.key} data-testid={`ar-field-${f.key}`} onclick={() => (sel = f.key)}>
          <span class="fk">{f.key}</span>
          <span class="fv">{valueText(m, f)}</span>
        </button>
      {/each}
    </div>
    <p class="legend">A dashed button is not a line of this file: a missing field, a load option, or a choice written only in the code.</p>

    <div class="panel" data-testid="ar-detail" aria-live="polite">
      <p class="dh"><b data-testid="ar-title">{cur.key}{cur.virtual ? '' : ` = ${valueText(m, cur)}`}</b> <span class="tag" data-testid="ar-kind">{KIND_LABEL[cur.kind]}</span></p>
      <p class="what" data-testid="ar-what">{@render rich(cur.what)}</p>
      {#if cur.facts}
        <ul class="facts" data-testid="ar-facts">
          {#each cur.facts(m, c) as f}<li>{@render rich(f)}</li>{/each}
        </ul>
      {/if}
      {#if cur.lesson}<p class="les" data-testid="ar-lesson">Taught in {cur.lesson}.</p>{/if}
      {#if !cur.ex.length}<p class="note" data-testid="ar-nocode">No line of the model code reads this field.</p>{/if}
    </div>
  {:else}
    <div class="title">Step <span data-testid="ar-stepno">{step + 1}</span> of {TOUR.length} <span class="sub">(batch 1, {TOKENS} tokens)</span></div>
    <div class="row">
      {#each TOUR as _, i}
        <button type="button" class="pill small" aria-pressed={step === i} aria-label={`Step ${i + 1}: ${TOUR[i].title}`} data-testid={`ar-step-${i}`} onclick={() => (step = i)}>{i + 1}</button>
      {/each}
    </div>
    <div class="row nav">
      <button type="button" class="pill" disabled={step === 0} data-testid="ar-prev" onclick={() => go(-1)}>Back</button>
      <button type="button" class="pill" disabled={step === TOUR.length - 1} data-testid="ar-next" onclick={() => go(1)}>Next</button>
    </div>
    <div class="panel" data-testid="ar-detail" aria-live="polite">
      <p class="dh"><b data-testid="ar-title">{stepDef.title}</b></p>
      <p class="what" data-testid="ar-what">{@render rich(stepDef.text)}</p>
      <ul class="facts" data-testid="ar-facts">
        {#each stepDef.shape(c) as s}<li>{@render rich(s)}</li>{/each}
      </ul>
      {#if stepDef.lesson}<p class="les">Taught in {stepDef.lesson}.</p>{/if}
    </div>
  {/if}

  {#each exList as h (h.ex)}
    {@const e = excerpt(h.ex, m.fam)}
    {@const subs = hlFor(h)}
    <div class="ex" data-testid={`ar-ex-${h.ex}`}>
      <p class="exh"><code>{e.file}</code>, <code>{e.cls}</code>, {lineRange(e)}</p>
      <div class="codebox" role="region" tabindex="0" aria-label={`Code from ${e.file}, ${e.cls}. Highlighted lines are marked with an arrow.`}>
        <div class="inner">
          {#each e.lines as l}
            {#if l.n === null}
              <div class="cl gap" aria-hidden="true"><span class="gut"><span class="no"></span><span class="mk"></span></span><span class="tx">⋮</span></div>
            {:else}
              {@const on = isHl(l.t, subs)}
              <div class="cl" class:on data-hl={on} data-testid={on ? 'ar-hl' : undefined}><span class="gut"><span class="no">{l.n}</span><span class="mk" aria-hidden="true">{on ? '▶' : ''}</span></span><code class="tx">{#if on}{#each segs(l.t, subs) as g}{#if g.h}<mark class="h">{g.s}</mark>{:else}{g.s}{/if}{/each}{:else}{l.t}{/if}</code></div>
            {/if}
          {/each}
        </div>
      </div>
    </div>
  {/each}
  {#if exList.length}
    {#if anyLong}<p class="note">Long lines scroll sideways inside the code box. The lines are quoted unchanged.</p>{/if}
    <p class="note" data-testid="ar-source">Code: Hugging Face <code>transformers</code> {VERSION} (Apache-2.0), installed copy, quoted by line number. Config: {m.repo} (licence {m.licence}); {fmt(m.hubTotal)} parameters in the Hub metadata. {#if mode === 'tour'}The shapes are for batch 1 and {TOKENS} tokens.{/if}</p>
  {:else}
    <p class="note" data-testid="ar-source">Config: {m.repo} (licence {m.licence}).</p>
  {/if}
</div>

<style>
  .ar { max-width: 34rem; margin-inline: auto; }
  .ar button:focus-visible, .codebox:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .title { margin: 0.6rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .row.nav { margin-top: 0.4rem; }
  .pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .pill.small { padding-inline: 0.5rem; }
  .pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .pill:disabled { opacity: 0.45; cursor: not-allowed; }
  .fields { display: grid; grid-template-columns: 1fr 1fr; gap: 0.3rem; }
  .fld { display: flex; flex-direction: column; align-items: flex-start; min-height: 44px; padding: 0.15rem 0.45rem; text-align: left; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; min-width: 0; }
  .fld.dashed { border-style: dashed; }
  .fld.wide { grid-column: 1 / -1; }
  .fld[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .fk { font: 0.66rem var(--font-mono, monospace); overflow-wrap: anywhere; line-height: 1.25; }
  .fv { font: 700 0.8rem var(--font-mono, monospace); overflow-wrap: anywhere; line-height: 1.25; }
  .legend { margin: 0.3rem 0 0; font-size: 0.74rem; color: var(--text-muted); }
  .panel { margin-top: 0.5rem; padding: 0.4rem 0.6rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .dh { margin: 0.1rem 0 0.3rem; font-size: 0.9rem; overflow-wrap: anywhere; }
  .tag { display: inline-block; margin-left: 0.2rem; padding: 0 0.4rem; font-size: 0.72rem; border: 1px solid var(--border); border-radius: 999px; color: var(--text-muted); }
  .what { margin: 0.2rem 0; font-size: 0.88rem; }
  .what code, .facts code, .exh code, .note code { font-size: 0.8em; overflow-wrap: anywhere; }
  .facts { margin: 0.2rem 0; padding-left: 1.1rem; font: 0.8rem var(--font-mono, monospace); }
  .facts li { overflow-wrap: anywhere; }
  .les { margin: 0.2rem 0; font-size: 0.8rem; color: var(--text-muted); }
  .note { margin: 0.4rem 0 0; font-size: 0.76rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .ex { margin-top: 0.6rem; }
  .exh { margin: 0 0 0.2rem; font-size: 0.78rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .codebox { overflow-x: auto; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .inner { position: relative; min-width: max-content; padding: 0.2rem 0; }
  mark.h { background: color-mix(in srgb, var(--c-value) 38%, transparent); color: inherit; font-weight: 700; border-radius: 2px; }
  .cl { display: flex; font: 12px/1.55 var(--font-mono, monospace); white-space: pre; padding-right: 0.5rem; }
  .cl.on { background: color-mix(in srgb, var(--c-value) 20%, transparent); }
  .gut { position: sticky; left: 0; z-index: 1; display: flex; gap: 0.3rem; flex: none; margin-right: 0.3rem; padding: 0 0.2rem 0 0.3rem; background: var(--bg-elev); }
  .cl.on .gut { background: color-mix(in srgb, var(--c-value) 22%, var(--bg-elev)); box-shadow: inset 3px 0 0 var(--c-value); }
  .no { flex: none; width: 3.1ch; text-align: right; color: var(--text-muted); user-select: none; }
  .mk { flex: none; width: 1.1ch; color: var(--c-value); user-select: none; }
  .tx { flex: none; background: none; border: 0; padding: 0; font: inherit; color: inherit; white-space: pre; }
  .cl.gap .tx { color: var(--text-muted); }
  :global(html[data-lite='true']) .ar * { transition: none; animation: none; }
</style>
