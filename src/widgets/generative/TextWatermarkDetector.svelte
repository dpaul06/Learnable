<script lang="ts">
  // P8.16 signature widget: a toy text watermark (Kirchenbauer et al. 2023). A tiny unigram "language model" writes T tokens.
  // With bias delta > 0 it prefers the green list that follows each previous token; the detector counts green tokens and
  // computes z = (|s|_G - gamma T) / sqrt(T gamma (1 - gamma)). Editing replaces random tokens by plain ones and lowers z.
  import { fmt } from '../kit/math';
  import { GAMMAS, Z_THRESHOLD, TRIALS, V, sample, detectionRate, isGreen, entropyBits, type Dist, type Settings } from './watermarkFns';

  let delta = $state(2);
  let T = $state(100);
  let editPct = $state(0);
  let gamma = $state<number>(0.5);
  let dist = $state<Dist>('varied');
  let seed = $state(1);

  const settings = $derived<Settings>({ T, delta, edit: editPct / 100, gamma, dist });
  const one = $derived(sample(settings, seed * 7919 + 3));
  const batch = $derived(detectionRate(settings, seed));
  const plainBatch = $derived(detectionRate({ ...settings, delta: 0, edit: 0 }, seed));
  const cells = $derived(one.tokens.map((_, t) => ({ green: isGreen(one.tokens, t, gamma), edited: one.edited[t] })));
  const COLS = 40;
  const rows = $derived(Math.ceil(T / COLS));
  const expected = $derived(gamma * T);
  const flagged = $derived(one.z > Z_THRESHOLD);
  const nEdited = $derived(one.edited.filter(Boolean).length);
  const bits = $derived(entropyBits(dist));
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const verdict = $derived(
    flagged ? `z is above ${Z_THRESHOLD}: the detector says “watermarked”.` : `z is ${Z_THRESHOLD} or less: the detector says “no watermark found”.`,
  );
  const truth = $derived(delta === 0 ? 'This text was written with no watermark.' : 'This text was written with the watermark.');
</script>

<div class="widget wm" data-testid="wm-root" data-z={one.z} data-green={one.green} data-t={T} data-flagged={flagged} data-rate={batch.rate}
  data-plain-hit={plainBatch.hit} role="group" aria-label="Toy text watermark and detector">
  <div class="row" role="group" aria-label="Fraction of each list">
    <span class="lab">Green list size <i>γ</i></span>
    <div class="btns">
      {#each GAMMAS as g (g)}
        <button type="button" aria-pressed={gamma === g} data-testid={`wm-gamma-${g}`} onclick={() => (gamma = g)}>{g === 0.25 ? '1/4' : '1/2'}</button>
      {/each}
    </div>
  </div>
  <div class="row" role="group" aria-label="Type of text">
    <span class="lab">Type of text</span>
    <div class="btns">
      <button type="button" aria-pressed={dist === 'varied'} data-testid="wm-dist-varied" onclick={() => (dist = 'varied')}>Varied</button>
      <button type="button" aria-pressed={dist === 'predictable'} data-testid="wm-dist-predictable" onclick={() => (dist = 'predictable')}>Predictable</button>
    </div>
    <span class="note">The model’s choice has {fmt(bits, 1)} bits of entropy per token.</span>
  </div>

  <div class="tsl">
    <label for="wm-delta"><span>Bias <i>δ</i> (0 = no watermark)</span><output for="wm-delta" data-testid="wm-delta-out">{delta}</output></label>
    <input id="wm-delta" type="range" min="0" max="4" step="0.5" bind:value={delta} data-testid="wm-delta" />
  </div>
  <div class="tsl">
    <label for="wm-t"><span>Length <i>T</i> (tokens)</span><output for="wm-t" data-testid="wm-t-out">{T}</output></label>
    <input id="wm-t" type="range" min="10" max="400" step="10" bind:value={T} data-testid="wm-t" />
  </div>
  <div class="tsl">
    <label for="wm-e"><span>Edited tokens</span><output for="wm-e" data-testid="wm-e-out">{editPct}%</output></label>
    <input id="wm-e" type="range" min="0" max="90" step="5" bind:value={editPct} data-testid="wm-e" />
  </div>

  <p class="truth" data-testid="wm-truth">{truth}</p>
  <svg class="strip" viewBox={`0 0 ${COLS * 8} ${rows * 8}`} role="img"
    aria-label={`${T} tokens, ${one.green} of them green. Filled squares are green tokens, hollow squares are red tokens, a dot marks an edited token.`}>
    {#each cells as c, t (t)}
      {@const x = (t % COLS) * 8 + 0.5}
      {@const y = Math.floor(t / COLS) * 8 + 0.5}
      {#if c.green}
        <rect {x} {y} width="6.6" height="6.6" class="g" />
      {:else}
        <rect x={x + 0.5} y={y + 0.5} width="5.6" height="5.6" class="r" />
      {/if}
      {#if c.edited}<circle cx={x + 3.3} cy={y + 3.3} r="1.5" class={c.green ? 'dg' : 'dr'} />{/if}
    {/each}
  </svg>
  <p class="legend" aria-hidden="true"><span class="k kg"></span> green token <span class="k kr"></span> red token <span class="k kd"></span> edited</p>

  <dl class="read">
    <div><dt>Green tokens found</dt><dd data-testid="wm-green">{one.green} of {T}</dd></div>
    <div><dt>Expected by chance <i>γT</i></dt><dd data-testid="wm-expected">{fmt(expected, 1)}</dd></div>
    <div><dt>Edited tokens</dt><dd>{nEdited}</dd></div>
    <div class="z"><dt>z-score</dt><dd data-testid="wm-z">{fmt(one.z, 2)}</dd></div>
  </dl>
  <p class="verdict" class:yes={flagged} data-testid="wm-verdict"><b>{flagged ? '✔ Flagged.' : '✘ Not flagged.'}</b> {verdict}</p>

  <div class="batch" data-testid="wm-batch">
    <p class="bt">The same settings on {TRIALS} different samples:</p>
    <ul>
      <li>This text type: flagged <b data-testid="wm-hit">{batch.hit} of {batch.trials}</b> ({pct(batch.rate)}), mean z <b>{fmt(batch.meanZ, 1)}</b>.</li>
      <li>Plain text of the same length: flagged <b data-testid="wm-plain-hit">{plainBatch.hit} of {plainBatch.trials}</b>, mean z <b>{fmt(plainBatch.meanZ, 1)}</b>.</li>
    </ul>
  </div>
  <button type="button" class="new" data-testid="wm-new" onclick={() => (seed = seed + 1)}>New random samples</button>
  <p class="note">The vocabulary has {V} tokens. A token is “green” if the hash of the token before it puts it in the first <i>γ</i> share of a shuffled list.</p>
</div>

<style>
  .wm { max-width: 480px; margin-left: auto; margin-right: auto; }
  .row { margin-bottom: 0.45rem; }
  .lab { display: block; font-size: 0.9rem; font-weight: 600; margin-bottom: 0.2rem; }
  .btns { display: flex; gap: 6px; flex-wrap: wrap; }
  .btns button, .new { min-height: 44px; min-width: 44px; padding: 0 0.9rem; font: inherit; font-weight: 700; border: 1px solid var(--border, #888); border-radius: 6px; background: var(--bg-elev); color: var(--text); cursor: pointer; }
  .btns button[aria-pressed='true'] { background: var(--accent); color: var(--bg-elev); border-color: var(--accent); }
  .btns button:focus-visible, .new:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  .note { display: block; font-size: 0.8rem; color: var(--text-muted); margin: 0.25rem 0 0; }
  .tsl label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .tsl output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 700; color: var(--accent); }
  .tsl input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .truth { margin: 0.5rem 0 0.25rem; font-size: 0.9rem; font-weight: 600; }
  .strip { display: block; width: 100%; height: auto; }
  .g { fill: var(--c-good); }
  .r { fill: none; stroke: var(--c-bad); stroke-width: 1.1; }
  .dg { fill: var(--bg-elev); }
  .dr { fill: var(--text); }
  .legend { font-size: 0.8rem; color: var(--text-muted); margin: 0.25rem 0; display: flex; flex-wrap: wrap; gap: 0.15rem 0.6rem; align-items: center; }
  .k { display: inline-block; width: 10px; height: 10px; vertical-align: -1px; margin-right: 3px; }
  .kg { background: var(--c-good); }
  .kr { border: 2px solid var(--c-bad); }
  .kd { width: 6px; height: 6px; border-radius: 50%; background: var(--text); }
  .read { margin: 0.4rem 0; display: grid; gap: 0.15rem; }
  .read div { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; }
  .read dt { min-width: 0; }
  .read dd { margin: 0; font-family: var(--font-mono); font-weight: 700; font-variant-numeric: tabular-nums; color: var(--accent); }
  .read .z dd { font-size: 1.05rem; }
  .verdict { margin: 0.3rem 0; font-size: 0.9rem; padding: 0.35rem 0.5rem; border-radius: 6px; border: 1px solid color-mix(in srgb, var(--text-muted) 50%, transparent); }
  .verdict.yes { border-color: var(--c-good); }
  .batch { margin: 0.5rem 0; font-size: 0.9rem; }
  .batch .bt { margin: 0 0 0.15rem; font-weight: 600; }
  .batch ul { margin: 0; padding-left: 1.1rem; }
  .new { margin-top: 0.3rem; }
  :global(html[data-lite='true']) .wm * { transition: none; animation: none; }
</style>
