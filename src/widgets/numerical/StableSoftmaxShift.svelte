<script lang="ts">
  // P1.G2: add the same constant c to every logit. The true softmax does not change. The naive formula can.
  import Slider from '../kit/Slider.svelte';
  import { simulate, show, type Prec } from './stableSoftmaxFns';
  const MAXLABEL: Record<Prec, string> = { fp64: '1.8e308', fp32: '3.4e38', fp16: '65504' };

  let prec = $state<Prec>('fp64');
  let c = $state(0);
  const sim = $derived(simulate(prec, c));
  const names: { key: Prec; label: string }[] = [
    { key: 'fp64', label: '64-bit' },
    { key: 'fp32', label: '32-bit' },
    { key: 'fp16', label: '16-bit' },
  ];
  const presets = [-1000, -100, 0, 10, 100, 1000];
  const verdict = $derived.by(() => {
    if (sim.naiveOk) return { cls: 'good', text: 'The naive formula agrees with the stable one here: every exponential fits in the number format.' };
    const anyInf = sim.naiveExp.some((e) => e === Infinity);
    const allZero = sim.naiveExp.every((e) => e === 0);
    const someZero = sim.naiveExp.some((e) => e === 0);
    if (anyInf) return { cls: 'bad', text: 'Overflow: e^z is too big for this format, so it becomes inf, and inf / inf is NaN (not a number).' };
    if (sim.naiveSum === Infinity) return { cls: 'bad', text: 'Overflow in the sum: each e^z fits, but their sum does not, so every probability becomes a wrong number (0, or NaN).' };
    if (allZero) return { cls: 'bad', text: 'Underflow: every e^z is smaller than the smallest positive number, so all become 0, and 0 / 0 is NaN.' };
    if (someZero) return { cls: 'bad', text: 'Underflow: the smaller e^z became 0, so the probabilities are wrong.' };
    return { cls: 'warn', text: 'The naive result differs from the stable one.' };
  });
  const maxZ = $derived(Math.max(...sim.z));
</script>

<div class="widget sss">
  <p class="widget-title">Shift the logits, watch the two softmax formulas</p>
  <div class="widget-row seg" role="group" aria-label="Number format">
    {#each names as n}
      <button type="button" class="btn btn-small" aria-pressed={prec === n.key} class:active={prec === n.key} data-testid={`sss-prec-${n.key}`} onclick={() => (prec = n.key)}>{n.label}</button>
    {/each}
  </div>
  <Slider label="c: added to every logit (1, 2, 3)" bind:value={c} min={-1000} max={1000} step={1} digits={0} />
  <div class="widget-row presets">
    {#each presets as p}
      <button type="button" class="btn btn-small" aria-pressed={c === p} class:active={c === p} data-testid={`sss-c-${p}`} onclick={() => (c = p)}>c = {p < 0 ? `−${-p}` : p}</button>
    {/each}
  </div>
  <table>
    <thead><tr><th>logit z</th><th>e^z</th><th>naive</th><th>stable</th></tr></thead>
    <tbody>
      {#each sim.z as zi, i}
        <tr>
          <td>{zi}</td>
          <td data-testid={`sss-exp-${i}`}>{show(sim.naiveExp[i])}</td>
          <td data-testid={`sss-naive-${i}`} class:bad={!Number.isFinite(sim.naiveP[i]) || Math.abs(sim.naiveP[i] - sim.stableP[i]) > 1e-9}>{show(sim.naiveP[i])}</td>
          <td data-testid={`sss-stable-${i}`} class="c-good">{show(sim.stableP[i])}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="status {verdict.cls}" data-testid="sss-verdict" aria-live="polite">{verdict.text}</p>
  <p class="widget-hint">
    Naive: e^z divided by the sum of the e^z. Stable: subtract the largest logit ({maxZ}) first, so the exponents are {sim.shifted.join(', ')}.
    Only the largest and smallest positive numbers of the format are modelled (largest here: {MAXLABEL[prec]}); digits are not rounded. The stable column does not depend on c.
  </p>
</div>

<style>
  .seg { margin-top: 0; margin-bottom: 0.4rem; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .presets { margin: 0.35rem 0 0.6rem; }
  table { display: table; width: 100%; max-width: none; border-collapse: collapse; font-family: var(--font-mono); font-size: 0.88rem; font-variant-numeric: tabular-nums; table-layout: fixed; }
  th, td { text-align: right; padding: 0.3rem 0.35rem; border-bottom: 1px solid var(--border, #ddd); }
  th { font-size: 0.8rem; font-weight: 700; }
  td.bad { color: var(--c-bad); font-weight: 700; }
  .status { margin: 0.6rem 0.25rem 0; min-height: 4.6em; }
</style>
