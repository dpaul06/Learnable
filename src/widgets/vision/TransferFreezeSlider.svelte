<script lang="ts">
  // P5.10 signature widget: a ResNet-18 as five backbone blocks plus a new head. The reader freezes the first n blocks and sees the
  // trainable parameters, a rough relative cost of the backward pass and of a whole training step, and which blocks the gradient
  // passes through. A second control gives the rule-of-thumb setting for a dataset size and a similarity to the pretraining data.
  import Slider from '../kit/Slider.svelte';
  import { blocks, freeze, recommended, fmtInt, fmtMacs, SIZE_TEXT, type Size, type Similar } from './transferFns';

  let frozen = $state(5);
  let classes = $state(10);
  let size = $state<Size>('small');
  let sim = $state<Similar>('similar');

  const bl = $derived(blocks(classes));
  const fz = $derived(freeze(frozen, classes));
  const rec = $derived(recommended(size, sim));
  const pct = (x: number) => (x * 100 < 10 ? (x * 100).toFixed(1) : String(Math.round(x * 100)));
  const maxParams = $derived(Math.max(...bl.map((b) => b.params)));
  const maxMacs = $derived(Math.max(...bl.map((b) => b.macs)));
  const verdict = $derived(
    frozen === rec
      ? { cls: 'good', text: `Your setting matches the rule of thumb for this case (freeze ${rec}).` }
      : frozen > rec
        ? { cls: 'warn', text: `You freeze more than the rule of thumb (${rec}). Cheaper and safer against overfitting, but the frozen features may not fit this data well enough: the model may underfit.` }
        : { cls: 'warn', text: `You freeze less than the rule of thumb (${rec}). More flexible and more expensive, with more risk of overfitting a small set and of forgetting what the backbone knew.` },
  );
  const presets: [string, number][] = [
    ['Fine-tune everything', 0],
    ['Train layer4 and the head', 4],
    ['Feature extraction', 5],
  ];
  const label = $derived(
    `ResNet-18 with ${frozen} of 5 backbone blocks frozen and a new head for ${classes} classes. Trainable parameters ${fmtInt(fz.trainable)} of ${fmtInt(fz.total)}.`,
  );
</script>

<div class="widget tfs" data-testid="tf-root" data-frozen={fz.frozen} data-trainable={fz.trainable} data-total={fz.total}
  data-backward={fz.backward} data-step={fz.stepShare.toFixed(4)} data-rec={rec} data-classes={classes} role="group" aria-label={label}>
  <div class="widget-row" role="group" aria-label="Presets">
    {#each presets as [name, v] (name)}
      <button type="button" class="btn btn-small" class:active={frozen === v} aria-pressed={frozen === v} data-testid="tf-preset"
        onclick={() => (frozen = v)}>{name}</button>
    {/each}
  </div>
  <div class="row2">
    <Slider label="Frozen backbone blocks (from the input)" value={frozen} oninput={(v) => (frozen = v)} min={0} max={5} step={1} digits={0}
      format={(v) => `${v} of 5`} />
    <div class="cls" role="group" aria-label="Number of classes of the new head">
      <span class="clab">Classes in the new head</span>
      {#each [2, 10, 1000] as c (c)}
        <button type="button" class="btn btn-small" class:active={classes === c} aria-pressed={classes === c} data-testid={`tf-classes-${c}`}
          onclick={() => (classes = c)}>{c}</button>
      {/each}
    </div>
  </div>

  <div class="blocks" data-testid="tf-blocks">
    {#each bl as b, i (b.id)}
      {@const isFrozen = i < frozen}
      {@const flows = i >= fz.firstTrainable}
      <div class="blk" class:frozen={isFrozen} data-testid={`tf-block-${b.id}`} data-state={isFrozen ? 'frozen' : 'trained'}>
        <div class="bname">{b.name}</div>
        <div class="bstate">{isFrozen ? 'frozen' : 'trained'}</div>
        <div class="bnum">{fmtInt(b.params)} parameters</div>
        <div class="bar" aria-hidden="true"><span class="fill par" style={`width:${Math.max(2, (b.params / maxParams) * 100)}%`}></span></div>
        <div class="bnum">forward {fmtMacs(b.macs)} multiply-adds</div>
        <div class="bar" aria-hidden="true"><span class="fill fwd" style={`width:${Math.max(2, (b.macs / maxMacs) * 100)}%`}></span></div>
        <div class="bgrad" class:on={flows}>{flows ? '∇ gradient passes through' : 'no backward pass here'}</div>
      </div>
    {/each}
  </div>

  <div class="stats" role="status" data-testid="tf-readout">
    <div class="stat"><span class="sl">Trainable parameters</span><b data-testid="tf-trainable">{fmtInt(fz.trainable)}</b><span class="ss">{pct(fz.trainable / fz.total)}% of {fmtInt(fz.total)}</span></div>
    <div class="stat"><span class="sl">Backward pass, relative to fine-tuning everything</span><b class="grad" data-testid="tf-backward">{pct(fz.backwardShare)}%</b></div>
    <div class="stat"><span class="sl">Whole step (forward + backward), same reference</span><b data-testid="tf-step">{pct(fz.stepShare)}%</b></div>
  </div>

  <div class="rec">
    <div class="recq" role="group" aria-label="Size of your dataset">
      <span class="clab">Your dataset</span>
      {#each ['small', 'medium', 'large'] as s (s)}
        <button type="button" class="btn btn-small" class:active={size === s} aria-pressed={size === s} data-testid={`tf-size-${s}`}
          onclick={() => (size = s as Size)}>{s}</button>
      {/each}
    </div>
    <div class="recq" role="group" aria-label="How close your images are to the pretraining data">
      <span class="clab">Compared with the pretraining data</span>
      {#each ['similar', 'different'] as s (s)}
        <button type="button" class="btn btn-small" class:active={sim === s} aria-pressed={sim === s} data-testid={`tf-sim-${s}`}
          onclick={() => (sim = s as Similar)}>{s}</button>
      {/each}
    </div>
    <p class="recline" data-testid="tf-rec">Rule of thumb for a {SIZE_TEXT[size]} dataset that is {sim} to the pretraining images: freeze <b>{rec}</b> of 5 blocks{rec === 5 ? ' (feature extraction)' : rec === 0 ? ' (fine-tune everything)' : ''}.</p>
    <p class="verdict {verdict.cls}" data-testid="tf-verdict">{verdict.text}</p>
  </div>
  <p class="widget-hint">Counts are for a torchvision ResNet-18 at 224×224 input, conv and linear layers only. The backward cost is a rough model: a block the gradient passes through costs about twice its forward cost, the first trained block about once. The rule of thumb is a starting point to test on a validation set, not a law.</p>
</div>

<style>
  .widget-row .active, .cls .active, .recq .active { border-color: var(--accent); background: var(--accent-soft); }
  .row2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.4rem 1rem; align-items: end; margin: 0.4rem 0; }
  .cls, .recq { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; }
  .clab { font-size: 0.85rem; font-weight: 600; margin-right: 0.2rem; }
  .blocks { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.4rem; margin: 0.5rem 0; }
  .blk { border: 2px solid var(--c-value); border-radius: 8px; padding: 0.35rem 0.45rem; background: var(--bg-elev); min-width: 0; font-size: 0.82rem; }
  .blk.frozen { border-style: dashed; border-color: var(--c-neutral); background: color-mix(in srgb, var(--c-neutral) 10%, var(--bg-elev)); }
  .bname { font-weight: 700; overflow-wrap: anywhere; }
  .bstate { font-size: 0.78rem; font-weight: 700; color: var(--c-value); }
  .blk.frozen .bstate { color: var(--text-muted); }
  .bnum { color: var(--text-muted); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; margin-top: 2px; }
  .bar { height: 6px; background: var(--c-grid); border-radius: 3px; overflow: hidden; margin-top: 2px; }
  .fill { display: block; height: 100%; }
  .fill.par { background: var(--c-neutral); }
  .fill.fwd { background: var(--c-value); }
  .bgrad { margin-top: 4px; font-size: 0.78rem; color: var(--text-muted); }
  .bgrad.on { color: var(--c-grad); font-weight: 700; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 0.4rem; margin: 0.4rem 0; }
  .stat { border: 1px solid var(--c-grid); border-radius: 8px; padding: 0.35rem 0.5rem; display: grid; gap: 1px; background: var(--bg-elev); }
  .sl { font-size: 0.78rem; color: var(--text-muted); }
  .stat b { font-size: 1.25rem; font-variant-numeric: tabular-nums; color: var(--c-value); }
  .stat b.grad { color: var(--c-grad); }
  .ss { font-size: 0.78rem; color: var(--text-muted); }
  .rec { margin-top: 0.6rem; display: grid; gap: 0.35rem; }
  .recline { margin: 0.2rem 0; }
  .verdict { margin: 0; padding: 0.35rem 0.6rem; border-radius: 6px; border-left: 4px solid; font-size: 0.9rem; }
  .verdict.good { border-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 10%, var(--bg-elev)); }
  .verdict.warn { border-color: var(--c-grad); background: color-mix(in srgb, var(--c-grad) 10%, var(--bg-elev)); }
</style>
