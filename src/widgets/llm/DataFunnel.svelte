<script lang="ts">
  // P10.B1 signature widget: the funnel from a raw web crawl to clean tokens, stage by stage, with the numbers each pipeline
  // published (RefinedWeb, FineWeb, Dolma; never mixed). Steppable by button; nothing animates in Lite Mode.
  import { PIPELINES } from './dataFunnelData';

  let pid = $state<'rw' | 'fw' | 'dolma'>('rw');
  let idx = $state(0);
  const pipe = $derived(PIPELINES.find((p) => p.id === pid)!);
  const stage = $derived(pipe.stages[idx]);
  const n = $derived(pipe.stages.length);

  const pct = (v: number) => `${String(parseFloat(v.toFixed(2)))}%`;
  const prevLeft = (i: number) => {
    for (let k = i - 1; k >= 0; k--) { const l = pipe.stages[k].left; if (l !== null) return l; }
    return 100;
  };
  // width of the blue (left) and red (removed) parts of a row, in percent of the track
  function parts(i: number) {
    const s = pipe.stages[i];
    if (pipe.cumulative) {
      if (s.left === null) return { blue: 0, red: 0, none: true };
      const p = prevLeft(i);
      return { blue: s.left, red: i === 0 || s.removed === null ? 0 : Math.max(0, p - s.left), none: false };
    }
    if (s.removed === null) return { blue: 0, red: 0, none: true };
    return { blue: 100 - s.removed, red: s.removed, none: false };
  }
  function rowText(i: number) {
    const s = pipe.stages[i];
    if (pipe.cumulative) {
      if (s.left === null) return i === n - 1 ? 'a mix' : 'size not reported';
      return `${pct(s.left)} left`;
    }
    return s.removed === null ? 'a mix' : `removes ${pct(s.removed)}`;
  }
  const choose = (id: 'rw' | 'fw' | 'dolma') => { pid = id; idx = 0; };
  const go = (d: number) => { idx = Math.min(n - 1, Math.max(0, idx + d)); };
  const summary = $derived.by(() => {
    const s = stage;
    if (pipe.cumulative) {
      if (s.left === null) return s.removed === null ? 'Not reported as a number in the paper.' : '';
      if (s.removed === null) return s.unit === 'start' ? 'Starting point: 100% of the crawl.' : `Starting size: ${s.unit}, shown as 100%.`;
      return `Removes ${pct(s.removed)} ${s.unit}; ${pct(s.left)} of the start is left.`;
    }
    return s.removed === null ? 'Not a filter, so no removal figure.' : `Removes ${pct(s.removed)} ${s.unit}.`;
  });
</script>

<div class="widget df" data-testid="df-root" data-pipeline={pid} data-stage={stage.id} data-index={idx}>
  <div class="widget-row" role="group" aria-label="Pipeline">
    {#each PIPELINES as p (p.id)}
      <button type="button" class="btn btn-small" class:active={pid === p.id} aria-pressed={pid === p.id} data-testid={`df-pipe-${p.id}`} onclick={() => choose(p.id)}>{p.button}</button>
    {/each}
  </div>
  <p class="widget-hint" data-testid="df-intro">{pipe.intro}</p>

  <ol class="rows" aria-label="Pipeline stages">
    {#each pipe.stages as s, i (s.id)}
      {@const pr = parts(i)}
      <li>
        <button type="button" class="row" class:on={i === idx} aria-current={i === idx ? 'step' : undefined} data-testid={`df-row-${s.id}`} onclick={() => (idx = i)}>
          <span class="top"><span class="nm"><span class="num">{i + 1}</span> {s.name}</span><span class="val">{rowText(i)}</span></span>
          <span class="track" aria-hidden="true">
            {#if !pr.none}
              <span class="blue" style={`width:${pr.blue}%`}></span>
              {#if pr.red > 0}<span class="red" style={`width:${pr.red}%`}></span>{/if}
            {:else}
              <span class="dots"></span>
            {/if}
          </span>
        </button>
      </li>
    {/each}
  </ol>
  <ul class="legend">
    <li><span class="sw blue"></span> {pipe.cumulative ? 'still left' : 'kept by this stage'}</li>
    <li><span class="sw red"></span> {pipe.cumulative ? 'removed at this stage' : 'removed by this stage'}</li>
  </ul>

  <div class="widget-row nav">
    <button type="button" class="btn btn-small" data-testid="df-prev" disabled={idx === 0} onclick={() => go(-1)}>Previous stage</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="df-next" disabled={idx === n - 1} onclick={() => go(1)}>Next stage</button>
    <span class="count">stage {idx + 1} of {n}</span>
  </div>

  <div class="detail" aria-live="polite">
    <h4 data-testid="df-name">{stage.name}</h4>
    <p class="sum" data-testid="df-summary">{summary}</p>
    <p data-testid="df-what">{stage.what}</p>
    {#if stage.example}
      <div class="ex">
        <span class="tag">{stage.exampleLabel} (written for this lesson)</span>
        <p class="exb" data-testid="df-example">{stage.example}</p>
        <p class="exw">{stage.exampleWhy}</p>
      </div>
    {/if}
    {#if stage.note}<p class="note" data-testid="df-note">{stage.note}</p>{/if}
  </div>
  <p class="widget-hint src" data-testid="df-source">Source: {pipe.source}</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .rows { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.3rem; }
  .row { width: 100%; text-align: left; display: grid; gap: 0.25rem; padding: 0.3rem 0.5rem; border: 1px solid var(--c-grid); border-radius: 8px; background: transparent; color: var(--text); font: inherit; cursor: pointer; min-height: 44px; }
  .row.on { border-color: var(--accent); background: var(--accent-soft); box-shadow: inset 3px 0 0 var(--accent); }
  .top { display: flex; gap: 0.5rem; align-items: baseline; justify-content: space-between; font-size: 0.88rem; font-weight: 600; }
  .nm { min-width: 0; }
  .num { color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .track { display: flex; height: 12px; border-radius: 4px; background: var(--c-grid); overflow: hidden; }
  .blue { background: var(--c-value); height: 100%; transition: width 0.35s ease; }
  .red { height: 100%; background: repeating-linear-gradient(45deg, var(--c-bad) 0 3px, transparent 3px 6px); border-left: 2px solid var(--c-bad); transition: width 0.35s ease; }
  .dots { width: 100%; background: repeating-linear-gradient(90deg, var(--c-neutral) 0 2px, transparent 2px 7px); opacity: 0.5; }
  .val { font-size: 0.8rem; font-weight: 500; color: var(--text-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
  :global(html[data-lite='true']) .blue, :global(html[data-lite='true']) .red { transition: none; }
  @media (prefers-reduced-motion: reduce) { .blue, .red { transition: none; } }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: 0.2rem 1rem; margin: 0.4rem 0.25rem 0; padding: 0; font-size: 0.84rem; }
  .legend li { display: flex; align-items: center; gap: 0.35rem; }
  .sw { display: inline-block; width: 18px; height: 10px; border-radius: 2px; }
  .sw.blue { background: var(--c-value); }
  .sw.red { background: repeating-linear-gradient(45deg, var(--c-bad) 0 3px, transparent 3px 6px); border-left: 2px solid var(--c-bad); }
  .nav { margin-top: 0.5rem; align-items: center; }
  .count { font-size: 0.85rem; color: var(--text-muted); }
  .detail { margin: 0.5rem 0.25rem 0; font-size: 0.93rem; }
  .detail h4 { margin: 0 0 0.2rem; font-size: 1.02rem; }
  .detail p { margin: 0.3rem 0; }
  .sum { font-weight: 600; font-variant-numeric: tabular-nums; }
  .ex { border-left: 3px solid var(--c-neutral); padding: 0.2rem 0.6rem; margin: 0.5rem 0; background: var(--bg-elev); border-radius: 0 6px 6px 0; }
  .tag { font-size: 0.78rem; color: var(--text-muted); text-transform: none; }
  .exb { font-family: var(--font-mono, ui-monospace, monospace); font-size: 0.84rem; white-space: pre-wrap; overflow-wrap: anywhere; }
  .exw { font-size: 0.88rem; }
  .note { font-size: 0.86rem; color: var(--text-muted); }
  .src { overflow-wrap: anywhere; }
</style>
