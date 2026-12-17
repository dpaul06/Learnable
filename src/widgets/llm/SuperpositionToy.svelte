<script lang="ts">
  // P10.G5 signature visual: Elhage et al. (2022) toy model, five sparse features squeezed into two hidden dimensions.
  // The page only displays results trained in advance (scripts/p10-g5): moving the slider reads a stored row.
  import { SPARSITIES, MODES, rowAt, features, keptCount, describe, f2, f3, type Mode } from './superpositionFns';

  let si = $state(8);
  let mode = $state<Mode>('decay');
  const S = $derived(SPARSITIES[si]);
  const row = $derived(rowAt(mode, si));
  const feats = $derived(features(mode, si));
  const kept = $derived(keptCount(feats));
  const tie = $derived(mode === 'equal' && S <= 0.4);
  const better = $derived(row.loss < row.top2 - 1e-9);
  const COL = ['#1f6fd1', '#c2307a', '#8c564b', '#8a5cd6', '#a07a00'];
  const SC = 100; // pixels per unit
  const lab = (x: number, y: number) => {
    const L = Math.hypot(x, y) || 1;
    return { x: x + (x / L) * 0.2, y: y + (y / L) * 0.2 };
  };
  const LABEL_MODE: Record<Mode, string> = { decay: 'Importance falls: 1, 0.7, 0.49, 0.34, 0.24', equal: 'All five equally important' };
</script>

<div class="widget st" data-testid="st-root" data-mode={mode} data-s={S} data-kept={kept}>
  <p class="widget-title">Five features in two dimensions</p>
  <p class="sim" data-testid="st-note"><b>Trained in advance on this machine.</b> Each slider position is a stored model, not a live run.</p>

  <div class="widget-row" role="group" aria-label="Importance of the features">
    {#each MODES as m (m)}
      <button type="button" class="btn btn-small" class:active={mode === m} aria-pressed={mode === m} data-testid={`st-mode-${m}`} onclick={() => (mode = m)}>{LABEL_MODE[m]}</button>
    {/each}
  </div>

  <div class="st-sl">
    <label for="st-s"><span>Sparsity S</span><output for="st-s" data-testid="st-s">{f2(S)}: each feature is on {Math.round((1 - S) * 100)}% of the time</output></label>
    <input id="st-s" type="range" min="0" max={SPARSITIES.length - 1} step="1" value={si} oninput={(e) => { si = +(e.currentTarget as HTMLInputElement).value; }} data-testid="st-slider" aria-valuetext={`sparsity ${f2(S)}`} />
  </div>

  <svg viewBox="-150 -150 300 300" class="plot" role="img" aria-label={`The learned directions of the five features in the two-dimensional hidden space at sparsity ${f2(S)}. ${kept} of 5 are kept.`} data-testid="st-plot">
    <circle cx="0" cy="0" r={SC} class="ring" />
    <line x1="-145" y1="0" x2="145" y2="0" class="axis" />
    <line x1="0" y1="-145" x2="0" y2="145" class="axis" />
    {#each feats as f (f.i)}
      {#if f.status !== 'dropped'}
        {@const p = lab(f.x, f.y)}
        <line x1="0" y1="0" x2={f.x * SC} y2={-f.y * SC} stroke={COL[f.i]} stroke-width="3" stroke-linecap="round" opacity={f.status === 'partial' ? 0.45 : 1} />
        <circle cx={f.x * SC} cy={-f.y * SC} r="4" fill={COL[f.i]} />
        <g transform={`translate(${p.x * SC} ${-p.y * SC})`} data-testid={`st-tip-${f.i + 1}`} data-len={f2(f.len)}>
          <circle r="10" fill="var(--bg)" stroke={COL[f.i]} stroke-width="2" />
          <text y="4" text-anchor="middle" class="tip">{f.i + 1}</text>
        </g>
      {/if}
    {/each}
    <circle cx="0" cy="0" r="3" class="origin" />
  </svg>
  <p class="widget-hint">Each arrow is the direction in the plane that stores one feature. Length 1 is the dashed circle. A feature with no arrow was dropped.</p>

  {#if tie}<p class="widget-hint" data-testid="st-tie">Equal importance with dense inputs: every feature ties, so training settles on an arbitrary blend. Do not read a pattern into this setting.</p>{/if}
  <p class="sum" data-testid="st-summary" aria-live="polite"><b>{kept} of 5 features kept.</b> {describe(feats)}</p>

  <p class="widget-hint" data-testid="st-lengths">Arrow lengths: {feats.map((f) => `${f.i + 1}: ${f2(f.len)}${f.status === 'dropped' ? ' (dropped)' : f.status === 'partial' ? ' (weak)' : ''}`).join(', ')}.</p>

  <dl class="st-read">
    <div><dt>Loss of the trained model</dt><dd data-testid="st-loss">{f3(row.loss)}</dd></div>
    <div><dt>Loss if it kept features 1 and 2 only</dt><dd data-testid="st-top2">{f3(row.top2)}</dd></div>
  </dl>
  <p class="widget-hint" data-testid="st-verdict">{better ? 'The trained model beats “keep two and drop the rest”: it pays for the extra features with interference.' : 'About equal to “keep two and drop the rest”: at this sparsity nothing is gained by sharing directions.'}</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .st-sl label { display: flex; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; font-size: 0.88rem; margin-top: 0.4rem; }
  .st-sl output { font-family: var(--font-mono); font-size: 0.8rem; }
  .st-sl input { width: 100%; margin: 0.3rem 0; }
  .plot { display: block; width: 100%; max-width: 18rem; margin: 0.3rem auto; }
  .ring { fill: none; stroke: var(--c-axis); stroke-dasharray: 4 4; }
  .axis { stroke: var(--c-grid); stroke-width: 1; }
  .origin { fill: var(--text-muted); }
  .tip { font-size: 12px; font-weight: 700; fill: var(--text); }
  .sum { margin: 0.4rem 0; font-size: 0.9rem; }
  .tbl { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
  .tbl th, .tbl td { border: 1px solid var(--border); padding: 0.2rem 0.35rem; text-align: left; }
  .tbl thead th { background: var(--bg-elev); }
  .tbl td.n { font-family: var(--font-mono); text-align: right; }
  .tbl tr[data-status='dropped'] td { color: var(--text-muted); }
  .dot { display: inline-block; min-width: 1.3rem; text-align: center; border: 2px solid; border-radius: 50%; font-size: 0.78rem; line-height: 1.1rem; }
  .st-read { display: grid; gap: 0.2rem; margin: 0.5rem 0 0; }
  .st-read div { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.88rem; }
  .st-read dt { margin: 0; }
  .st-read dd { margin: 0; font-family: var(--font-mono); font-weight: 700; }
  :global(html[data-lite='true']) .st * { transition: none; animation: none; }
</style>
