<script lang="ts">
  // P3.A8: drag the logits, watch the softmax probabilities, the loss and the gradient. Shift all logits by c: nothing changes.
  import Slider from '../kit/Slider.svelte';
  import { softmaxT, lossFromLogits, showP, showNum, CLASS_NAMES } from './softmaxFns';

  let K = $state(3);
  let z = $state([2, 1, 0.1, -1]);
  let c = $state(0);
  let T = $state(1);
  let truth = $state(0);

  const used = $derived(z.slice(0, K));
  const shifted = $derived(used.map((v) => v + c));
  const p = $derived(softmaxT(shifted, T));
  const top = $derived(p.indexOf(Math.max(...p)));
  const truthK = $derived(Math.min(truth, K - 1));
  const loss = $derived(lossFromLogits(shifted, truthK, T));
  const grad = $derived(p.map((v, i) => v - (i === truthK ? 1 : 0)));
  const sum = $derived(p.reduce((a, b) => a + b, 0));
  const presets: { label: string; z: number[] }[] = [
    { label: '(2, 1, 0.1)', z: [2, 1, 0.1, -1] },
    { label: '(1, 2, 3)', z: [1, 2, 3, 0] },
    { label: 'all equal', z: [0, 0, 0, 0] },
  ];
  const fmtC = (v: number) => (v === 0 ? '0' : showNum(v, 0));
  const fmtT = (v: number) => v.toFixed(2);
  function setPreset(zs: number[]) {
    z = [...zs];
    c = 0;
    T = 1;
  }
  const shiftedText = $derived(shifted.map((v) => showNum(v, 1)).join(', '));
</script>

<div class="widget slb">
  <p class="widget-title">Logit sliders to probability bars</p>

  <div class="widget-row seg" role="group" aria-label="Number of classes">
    {#each [3, 4] as k}
      <button type="button" class="btn btn-small" aria-pressed={K === k} class:active={K === k} data-testid={`slb-k-${k}`} onclick={() => (K = k)}>{k} classes</button>
    {/each}
    {#each presets as pr}
      <button type="button" class="btn btn-small" data-testid={`slb-preset-${pr.label}`} onclick={() => setPreset(pr.z)}>{pr.label}</button>
    {/each}
  </div>

  <div class="rows">
    {#each used as _, i}
      <div class="row" data-testid={`slb-row-${i}`}>
        <div class="head">
          <span class="name k{i}"><span class="mark" aria-hidden="true">{['●', '■', '▲', '◆'][i]}</span> Class {CLASS_NAMES[i]}</span>
          <span class="p" data-testid={`slb-p-${i}`}>{showP(p[i])}</span>
        </div>
        <div class="bar" role="img" aria-label={`Probability of class ${CLASS_NAMES[i]}: ${showP(p[i])}`}>
          <div class="fill k{i}" class:top={i === top} style={`width:${(p[i] * 100).toFixed(2)}%`}></div>
        </div>
        <Slider label={`Logit z for class ${CLASS_NAMES[i]}`} bind:value={z[i]} min={-6} max={6} step={0.1} digits={1} />
      </div>
    {/each}
  </div>

  <div class="widget-controls two">
    <Slider label="Shift c added to every logit" bind:value={c} min={-1000} max={1000} step={1} digits={0} format={fmtC} />
    <Slider label="Temperature T (divides the logits)" bind:value={T} min={0.1} max={5} step={0.05} digits={2} format={fmtT} />
  </div>

  <div class="widget-row" role="group" aria-label="True class">
    <span class="lab">True class:</span>
    {#each used as _, i}
      <button type="button" class="btn btn-small" aria-pressed={truthK === i} class:active={truthK === i} data-testid={`slb-true-${i}`} onclick={() => (truth = i)}>{CLASS_NAMES[i]}</button>
    {/each}
  </div>

  <div class="readouts">
    <span class="full">logits z + c: <b data-testid="slb-shifted">{shiftedText}</b></span>
    <span class="full c-value">probabilities p: <b data-testid="slb-probs">{p.map(showP).join(', ')}</b></span>
    <span>sum of p: <b data-testid="slb-sum">{sum.toFixed(4)}</b></span>
    <span>largest: <b data-testid="slb-top">class {CLASS_NAMES[top]}</b></span>
    <span class="full">loss −ln p<sub>true</sub> = LSE − z<sub>true</sub>: <b data-testid="slb-loss">{showNum(loss, 4)}</b></span>
    <span class="full c-grad">gradient p − y: <b data-testid="slb-grad">{grad.map((g) => showNum(g, 4)).join(', ')}</b></span>
  </div>
  <p class="widget-hint">
    Computed the stable way: the largest scaled logit is subtracted before the exponential, so even a shift of 1000 gives no overflow. Move c and the probabilities, loss and gradient do not change (the readout of z + c does). T = 1 is the plain softmax.
  </p>
</div>

<style>
  .slb { --k0: var(--c-value); --k1: var(--c-second); --k2: #0f8a8a; --k3: #8a6d00; }
  :global([data-theme='dark']) .slb { --k2: #3cc6c6; --k3: #e0b94a; }
  .seg { margin-top: 0; margin-bottom: 0.6rem; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .rows { display: grid; gap: 0.6rem; }
  .row { display: grid; gap: 0.1rem; }
  .head { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.9rem; font-weight: 700; }
  .p { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  .k0 { color: var(--k0); } .k1 { color: var(--k1); } .k2 { color: var(--k2); } .k3 { color: var(--k3); }
  .bar { height: 18px; margin-bottom: 0.2rem; background: var(--bg-sunken); border-radius: 7px; overflow: hidden; border: 1px solid var(--border); }
  .fill { height: 100%; background: currentColor; min-width: 0; }
  .fill.top { outline: 2px solid var(--text); outline-offset: -2px; border-radius: 7px; }
  .widget-controls { margin-top: 0.9rem; }
  .lab { font-size: 0.9rem; font-weight: 600; }
  .readouts { overflow-wrap: anywhere; }
</style>
