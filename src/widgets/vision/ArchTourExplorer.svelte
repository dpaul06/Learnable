<script lang="ts">
  // P5.9 signature widget: pick one of nine CNN architectures (a timeline of buttons) and see its year, paper, key idea,
  // parameter count and a drawing of its characteristic block with tensor shapes (C, H, W). A second view compares the
  // parameter counts of all nine on a log scale. All numbers come from archTourData.ts.
  import { tick } from 'svelte';
  import { ARCHS, layoutBlock, fmtCount, fmtInt, logFrac, LOG_TICKS } from './archTourData';

  let idx = $state(0);
  let view = $state<'block' | 'compare'>('block');
  const a = $derived(ARCHS[idx]);
  const lay = $derived(layoutBlock(a.segs, a.skip));
  let tlBtns: HTMLButtonElement[] = [];

  const go = (i: number) => { idx = (i + ARCHS.length) % ARCHS.length; };
  async function onKey(e: KeyboardEvent) {
    let n = idx;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = Math.min(ARCHS.length - 1, idx + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = Math.max(0, idx - 1);
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = ARCHS.length - 1;
    else return;
    e.preventDefault();
    idx = n;
    await tick();
    tlBtns[n]?.focus();
  }
  const tone = (t: string) => `tone-${t}`;
</script>

<div class="widget tour" data-testid="tour-root" data-arch={a.id} data-view={view} data-params={a.params} data-year={a.year}>
  <div class="tl" role="group" aria-label="Architectures in order of year. Arrow keys move between them." onkeydown={onKey}>
    {#each ARCHS as x, i (x.id)}
      <button type="button" class="btn tlb" class:active={i === idx} aria-pressed={i === idx} data-testid={`tour-pick-${x.id}`} bind:this={tlBtns[i]} onclick={() => (idx = i)}>
        <span class="nm">{x.short}</span><span class="yr">{x.year}</span>
      </button>
    {/each}
  </div>

  <div class="widget-row views" role="group" aria-label="View">
    <button type="button" class="btn btn-small" class:active={view === 'block'} aria-pressed={view === 'block'} data-testid="tour-view-block" onclick={() => (view = 'block')}>Block diagram</button>
    <button type="button" class="btn btn-small" class:active={view === 'compare'} aria-pressed={view === 'compare'} data-testid="tour-view-compare" onclick={() => (view = 'compare')}>Compare sizes</button>
    <button type="button" class="btn btn-small" data-testid="tour-prev" onclick={() => go(idx - 1)}>Previous</button>
    <button type="button" class="btn btn-small" data-testid="tour-next" onclick={() => go(idx + 1)}>Next</button>
  </div>

  <p class="sr" aria-live="polite" data-testid="tour-live">{a.name}, {a.year}: {fmtInt(a.params)} parameters</p>
  <div class="info">
    <h4 class="ttl" data-testid="tour-title">{a.name}, {a.year}</h4>
    <p class="paper" data-testid="tour-paper">{a.authors}. <i>{a.title}</i>. {a.venue}.</p>
    <p class="idea" data-testid="tour-idea"><b>Key idea.</b> {a.idea}</p>
    <p class="par" data-testid="tour-params"><b class="num">{fmtInt(a.params)}</b> parameters ({fmtCount(a.params)}): {a.paramsSource}.</p>
  </div>

  {#if view === 'block'}
    <div class="blk" data-testid="tour-block" data-boxes={lay.boxes.length}>
      <div class="cap"><b>{a.blockTitle}.</b> Shapes are (channels × height × width) for one image.</div>
      <svg viewBox={`0 0 ${lay.width} ${lay.height}`} width="100%" role="img" aria-label={`${a.blockTitle}: ${lay.boxes.map((b) => b.label).join(', then ')}`} style={`max-width: ${lay.width * 1.3}px`}>
        <defs>
          <marker id="tour-ah" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 z" class="ah" /></marker>
        </defs>
        {#each lay.lines as l, i (i)}
          <line x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} class="ln" marker-end="url(#tour-ah)" />
        {/each}
        {#if lay.skipPath}
          <path d={lay.skipPath} class="ln skip" fill="none" marker-end="url(#tour-ah)" />
          {#if lay.skipLabel}<text x={lay.skipLabel.x} y={lay.skipLabel.y} class="skl" text-anchor="middle" transform={`rotate(-90 ${lay.skipLabel.x} ${lay.skipLabel.y})`}>{lay.skipLabel.text}</text>{/if}
        {/if}
        {#each lay.boxes as b, i (i)}
          <g class={tone(b.tone)}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="7" class="bx" />
            <text x={b.x + b.w / 2} y={b.shape ? b.y + 16 : b.y + b.h / 2 + 4.5} class="lb" text-anchor="middle">{b.label}</text>
            {#if b.shape}<text x={b.x + b.w / 2} y={b.y + 31} class="sh" text-anchor="middle">{b.shape}</text>{/if}
          </g>
        {/each}
      </svg>
      <p class="note" data-testid="tour-note">{a.blockNote}</p>
    </div>
  {:else}
    <div class="cmp" data-testid="tour-compare">
      <div class="cap"><b>Parameters on a log scale.</b> Each step to the right is 10 times more. Tap a row to select it.</div>
      <div class="axis" aria-hidden="true">
        {#each LOG_TICKS as t (t.v)}<span style={`left: ${logFrac(t.v) * 100}%`}>{t.label}</span>{/each}
      </div>
      {#each ARCHS as x, i (x.id)}
        <button type="button" class="crow" class:sel={i === idx} aria-pressed={i === idx} data-testid={`tour-bar-${x.id}`} data-frac={logFrac(x.params).toFixed(3)} onclick={() => (idx = i)}>
          <span class="cn">{x.short}</span>
          <span class="track"><span class="bar" style={`width: ${(logFrac(x.params) * 100).toFixed(1)}%`}></span>
            {#each LOG_TICKS as t (t.v)}<span class="gl" style={`left: ${logFrac(t.v) * 100}%`}></span>{/each}
          </span>
          <span class="cv">{fmtCount(x.params)}</span>
        </button>
      {/each}
      <p class="note">The bars show the torchvision versions, except LeNet-5 (a modern variant) and MobileNet (version 1, built from the paper). Parameters are not the same as speed: see the box on FLOPs and latency.</p>
    </div>
  {/if}
</div>

<style>
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; margin: 0; }
  .tl { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .tlb { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 48px; padding: 4px 4px; line-height: 1.15; }
  .tlb .nm { font-weight: 600; font-size: 0.82rem; overflow-wrap: anywhere; text-align: center; }
  .tlb .yr { font-size: 0.74rem; color: var(--text-muted); }
  .tour .active { border-color: var(--accent); background: var(--accent-soft); }
  .views { margin: 0.6rem 0 0.2rem; }
  .ttl { margin: 0.5rem 0 0.2rem; font-size: 1.05rem; }
  .info p { margin: 0.25rem 0; font-size: 0.9rem; overflow-wrap: anywhere; }
  .paper { color: var(--text-muted); }
  .num { color: var(--c-value); }
  .cap { font-size: 0.82rem; color: var(--text-muted); margin: 0.6rem 0 0.3rem; }
  .note { font-size: 0.85rem; margin: 0.4rem 0; color: var(--text-muted); }
  svg { display: block; margin: 0 auto; }
  .bx { fill: var(--bg-elev); stroke: var(--c-neutral); stroke-width: 1.4; }
  .tone-conv .bx { fill: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); stroke: var(--c-value); }
  .tone-dense .bx { fill: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); stroke: var(--c-value); stroke-dasharray: 5 3; }
  .tone-pool .bx, .tone-norm .bx { fill: color-mix(in srgb, var(--c-neutral) 16%, var(--bg-elev)); stroke: var(--c-neutral); }
  .tone-op .bx { fill: var(--bg-elev); stroke: var(--text); stroke-width: 1.8; }
  .tone-in .bx { fill: var(--bg-elev); stroke: var(--c-neutral); stroke-dasharray: 2 3; }
  .lb { font-size: 12px; fill: var(--text); font-weight: 600; }
  .sh { font-size: 10.5px; fill: var(--text-muted); }
  .skl { font-size: 10.5px; fill: var(--text-muted); }
  .ln { stroke: var(--c-axis); stroke-width: 1.5; fill: none; }
  .ln.skip { stroke-dasharray: 4 3; }
  .ah { fill: var(--c-axis); }
  .axis { position: relative; height: 1.1rem; margin: 0 calc(4px + 4.1rem) 0 calc(4px + 5.9rem); font-size: 0.6rem; letter-spacing: -0.02em; color: var(--text-muted); }
  .axis span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
  .crow { display: grid; grid-template-columns: 5.4rem 1fr 3.6rem; align-items: center; gap: 0.5rem; width: 100%; min-height: 44px; padding: 2px 4px; margin: 1px 0; border: 1.5px solid transparent; border-radius: 8px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .crow.sel { border-color: var(--accent); background: var(--accent-soft); }
  .cn { font-size: 0.8rem; font-weight: 600; overflow-wrap: anywhere; }
  .cv { font-size: 0.8rem; text-align: right; font-variant-numeric: tabular-nums; }
  .track { position: relative; height: 16px; border-left: 1.5px solid var(--c-axis); }
  .bar { position: absolute; left: 0; top: 2px; height: 12px; border-radius: 0 4px 4px 0; background: color-mix(in srgb, var(--c-neutral) 70%, var(--bg-elev)); }
  .crow.sel .bar { background: var(--c-value); }
  .gl { position: absolute; top: 0; bottom: 0; width: 0; border-left: 1px dotted var(--c-axis); opacity: 0.6; }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  :global(html[data-lite='true']) .tour * { transition: none; animation: none; }
  @media (min-width: 640px) { .tl { grid-template-columns: repeat(9, 1fr); } .tlb .nm { font-size: 0.74rem; } }
</style>
