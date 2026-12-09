<script lang="ts">
  // P10.D1 second widget: the per-token loss of one templated conversation under SmolLM2-135M (base) and
  // SmolLM2-135M-Instruct, and what a response-only loss mask counts. Losses were computed once, on a CPU.
  import { LOSS, showTok, meanLoss, nf } from './SftFns';

  let model = $state<'base' | 'inst'>('base');
  let mode = $state<'all' | 'resp'>('resp');

  const loss = $derived(model === 'base' ? LOSS.lossBase : LOSS.lossInst);
  const n = LOSS.tokens.length;
  const all = $derived(meanLoss(loss, 1, n));
  const resp = $derived(meanLoss(loss, LOSS.nPrompt, LOSS.respEnd));
  const shown = $derived(mode === 'all' ? all : resp);
  const counted = (i: number) => i >= 1 && (mode === 'all' || (i >= LOSS.nPrompt && i < LOSS.respEnd));
  const tint = (v: number) => Math.min(55, Math.round(v * 4));
</script>

<div class="widget slm" data-testid="slm-root" data-model={model} data-mode={mode}>
  <p class="widget-title">Which tokens count in the SFT loss?</p>

  <div class="grp" role="group" aria-label="Choose a model">
    <button type="button" class="btn btn-small" class:active={model === 'base'} aria-pressed={model === 'base'}
      data-testid="slm-model-base" onclick={() => (model = 'base')}>Base model</button>
    <button type="button" class="btn btn-small" class:active={model === 'inst'} aria-pressed={model === 'inst'}
      data-testid="slm-model-inst" onclick={() => (model = 'inst')}>Instruct model (SFT + DPO)</button>
  </div>
  <div class="grp" role="group" aria-label="Choose which tokens count">
    <button type="button" class="btn btn-small" class:active={mode === 'all'} aria-pressed={mode === 'all'}
      data-testid="slm-mode-all" onclick={() => (mode = 'all')}>Count every token</button>
    <button type="button" class="btn btn-small" class:active={mode === 'resp'} aria-pressed={mode === 'resp'}
      data-testid="slm-mode-resp" onclick={() => (mode = 'resp')}>Count the response only</button>
  </div>

  <p class="result" data-testid="slm-result" aria-live="polite">
    Mean loss over <b data-testid="slm-count">{shown.count}</b> tokens:
    <b class="num" data-testid="slm-mean">{nf(shown.mean)}</b> nats
  </p>
  <p class="cmp" data-testid="slm-compare">
    Every token ({all.count}): {nf(all.mean)}. Response only ({resp.count}): {nf(resp.mean)}.
  </p>

  <ol class="strip" data-testid="slm-strip" aria-label="Tokens of the conversation with the loss of each token">
    {#each LOSS.tokens as t, i (i)}
      {@const on = counted(i)}
      <li class="cell" class:off={!on} data-testid="slm-token" data-on={on ? '1' : '0'}>
        <span class="tk" class:sp={t.sp} class:resp={i >= LOSS.nPrompt && i < LOSS.respEnd}
          style={on ? `--w:${tint(loss[i - 1])}%` : ''}>{t.sp ? '◆ ' : ''}{showTok(t.s)}</span>
        <span class="ls" data-testid="slm-loss">{i === 0 ? 'start' : nf(loss[i - 1], 2)}</span>
        <span class="mk" aria-hidden="true">{on ? '' : '×'}</span>{#if !on}<span class="sr">(not counted)</span>{/if}
      </li>
    {/each}
  </ol>
  <p class="widget-hint">
    Each box is one token of the templated conversation; the number under it is its loss in nats, given the tokens before it.
    The first token has nothing before it. A dashed box with &times; does not count. Blue shade grows with the loss.
    The trailing new line after the last &lt;|im_end|&gt; is left out of the response. SmolLM2-135M, precomputed on a CPU.
  </p>
</div>

<style>
  .grp { display: flex; flex-wrap: wrap; gap: 0.35rem; margin: 0.3rem 0 0.5rem; }
  .grp .btn.active { background: color-mix(in srgb, var(--c-value) 24%, var(--bg-elev)); border-color: var(--c-value); color: var(--text); font-weight: 700; }
  .result { margin: 0.2rem 0.2rem 0; font-size: 1rem; }
  .num { font-variant-numeric: tabular-nums; }
  .cmp { margin: 0.1rem 0.2rem 0.5rem; font-size: 0.85rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .strip { list-style: none; margin: 0; padding: 0.4rem; display: flex; flex-wrap: wrap; gap: 4px 3px; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  .cell { display: inline-flex; flex-direction: column; align-items: center; min-width: 2.2rem; }
  .tk { display: inline-block; padding: 1px 4px; border-radius: 4px; font: 0.78rem/1.3 ui-monospace, monospace; white-space: pre; color: var(--text);
    border: 1px solid var(--c-value); background: color-mix(in srgb, var(--c-value) var(--w, 0%), var(--bg-elev)); }
  .tk.sp { font-weight: 700; }
  .cell.off .tk { border: 1px dashed var(--c-neutral); background: transparent; color: var(--text-muted); }
  .ls { font: 0.7rem/1.2 ui-monospace, monospace; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .mk { font-size: 0.7rem; line-height: 1; min-height: 0.7rem; color: var(--text-muted); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .cell { position: relative; }
  :global(html[data-lite='true']) .slm * { transition: none; animation: none; }
</style>
