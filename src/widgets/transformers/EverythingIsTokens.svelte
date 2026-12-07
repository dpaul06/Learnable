<script lang="ts">
  // P7.15: five signals, one stack of blocks. Tap a domain to highlight its lane and read its token card.
  import { DOMAINS, type DomainId } from './beyondTextFns';

  let sel = $state<DomainId>('image');
  const cur = $derived(DOMAINS.find((d) => d.id === sel)!);

  const LANE_H = 56;
  const LANE_GAP = 6;
  const laneY = (i: number) => i * (LANE_H + LANE_GAP);
  const TOTAL = DOMAINS.length * (LANE_H + LANE_GAP) - LANE_GAP;
  const spectro = [
    [0.2, 0.3, 0.9, 0.3, 0.2, 0.2],
    [0.3, 0.8, 0.4, 0.2, 0.7, 0.3],
    [0.9, 0.3, 0.2, 0.3, 0.3, 0.8],
    [0.2, 0.2, 0.3, 0.9, 0.2, 0.3],
  ];
</script>

<div class="widget bt" data-testid="bt-root">
  <p class="widget-title">Everything is tokens</p>
  <div class="row" role="group" aria-label="Choose a kind of signal">
    {#each DOMAINS as d (d.id)}
      <button type="button" class="btn btn-small" class:active={sel === d.id} aria-pressed={sel === d.id} data-testid={`bt-btn-${d.id}`} onclick={() => (sel = d.id)}>{d.name}</button>
    {/each}
  </div>

  <svg class="fig" viewBox={`0 0 320 ${TOTAL}`} role="img" aria-label={`Five lanes. Image, video, audio, series and protein each become a sequence of tokens and go into the same stack of blocks. Selected: ${cur.name}, ${cur.cut}, ${cur.tText}.`}>
    {#each DOMAINS as d, i (d.id)}
      {@const y = laneY(i)}
      {@const on = d.id === sel}
      <g class:on data-testid={`bt-lane-${d.id}`} data-selected={on} opacity={on ? 1 : 0.62}>
        <rect class="lane" x="1" y={y + 1} width="236" height={LANE_H - 2} rx="8" stroke-width={on ? 2.5 : 1} />
        <!-- picture of the signal -->
        {#if d.id === 'image'}
          {#each [0, 1, 2] as r (r)}{#each [0, 1, 2] as c (c)}
            <rect class="ico" x={8 + c * 14} y={y + 6 + r * 14} width="12" height="12" rx="1.5" />
          {/each}{/each}
        {:else if d.id === 'video'}
          {#each [0, 1] as r (r)}{#each [0, 1, 2] as c (c)}
            <rect class="ico" x={8 + c * 12} y={y + 8 + r * 12} width="10" height="10" rx="1.5" opacity="0.45" />
            <rect class="ico" x={20 + c * 12} y={y + 4 + r * 12} width="10" height="10" rx="1.5" />
          {/each}{/each}
        {:else if d.id === 'audio'}
          {#each spectro as row, r (r)}{#each row as v, c (c)}
            <rect class="ico" x={7 + c * 7} y={y + 7 + r * 9} width="6" height="8" opacity={v} />
          {/each}{/each}
        {:else if d.id === 'series'}
          <polyline class="icol" points={`6,${y + 34} 14,${y + 14} 22,${y + 30} 30,${y + 10} 38,${y + 28} 46,${y + 16}`} />
          <rect class="icol" x="12" y={y + 6} width="18" height="36" rx="2" stroke-dasharray="3 2" />
        {:else}
          {#each ['M', 'K', 'T', 'A'] as ch, k (k)}
            <text class="letter" x={8 + k * 11} y={y + 33}>{ch}</text>
          {/each}
        {/if}
        <text class="t-name" x="58" y={y + 16}>{d.name}</text>
        <text class="t-sub" x="58" y={y + 33}>{d.cut}</text>
        <text class="t-sub t-bold" x="58" y={y + 50}>{d.tText}</text>
        <!-- token strip -->
        {#each [0, 1, 2] as k (k)}
          <rect class="tok" x={158 + k * 17} y={y + 20} width="13" height="16" rx="2" />
        {/each}
        <text class="t-sub" x="212" y={y + 33}>…</text>
        <line class="arrow" x1="240" y1={y + LANE_H / 2} x2="257" y2={y + LANE_H / 2} />
      </g>
    {/each}
    <rect class="stack" x="260" y="1" width="58" height={TOTAL - 2} rx="8" />
    <text class="t-name" x="289" y={TOTAL / 2 - 22} text-anchor="middle">same</text>
    <text class="t-name" x="289" y={TOTAL / 2 - 6} text-anchor="middle">stack</text>
    <text class="t-name" x="289" y={TOTAL / 2 + 10} text-anchor="middle">of</text>
    <text class="t-name" x="289" y={TOTAL / 2 + 26} text-anchor="middle">blocks</text>
  </svg>

  <p class="cap">Each lane: signal, how it is cut, how many tokens (T). Every lane ends in the same kind of input: T rows of numbers, all of the same width.</p>

  <dl class="card" data-testid="bt-card" aria-live="polite">
    <p class="card-title">Token card: {cur.name}</p>
    {#each cur.card as item (item.label)}
      <div class="item"><dt>{item.label}</dt><dd>{item.text}</dd></div>
    {/each}
  </dl>
  <p class="widget-hint">The numbers come from the papers named in the lesson. The video setting (32 frames, 2×16×16 tubes) is an example, not a paper’s own.</p>
</div>

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.35rem 0; }
  .fig { display: block; width: 100%; max-width: 440px; height: auto; margin: 0.4rem auto; }
  .lane { fill: var(--bg-elev); stroke: var(--border); }
  .on .lane { stroke: var(--c-value); }
  .ico { fill: var(--c-value); }
  .icol { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .letter { fill: var(--c-value); font: bold 13px ui-monospace, monospace; }
  .tok { fill: none; stroke: var(--c-value); stroke-width: 1.6; }
  .arrow { stroke: var(--text-muted); stroke-width: 1.5; marker-end: none; }
  .stack { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 2; }
  .t-name { fill: var(--text); font: 600 13px system-ui, sans-serif; }
  .t-sub { fill: var(--text-muted); font: 12px system-ui, sans-serif; }
  .t-bold { font-weight: 700; fill: var(--text); }
  .cap { font-size: 0.85rem; color: var(--text-muted); margin: 0.3rem 0; }
  .card { margin: 0.4rem 0 0; padding: 0.5rem 0.7rem; border: 1px solid var(--border); border-radius: 6px; font-size: 0.9rem; }
  .card-title { margin: 0 0 0.3rem; font-weight: 700; }
  .item { margin: 0.35rem 0; }
  dt { font-weight: 700; color: var(--c-value); font-size: 0.85rem; }
  dd { margin: 0; }
  :global(html[data-lite='true']) .bt * { transition: none; animation: none; }
</style>
