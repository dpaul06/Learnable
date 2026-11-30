<script lang="ts">
  // P1.A2: multiply n probabilities (they underflow to 0.0) versus add their logs (they stay fine).
  import Slider from '../kit/Slider.svelte';

  let p = $state(0.1);
  let n = $state(100);

  // Same arithmetic as Python floats (64-bit doubles): multiply one at a time, and add one at a time.
  const prod = $derived.by(() => { let r = 1; for (let i = 0; i < n; i++) r *= p; return r; });
  const logsum = $derived.by(() => { let r = 0; const l = Math.log(p); for (let i = 0; i < n; i++) r += l; return r; });
  const under = $derived(prod === 0);
  const log10true = $derived((n * Math.log(p)) / Math.LN10);
  const shownProd = $derived(under ? '0.0' : prod >= 1e-4 ? String(+prod.toPrecision(4)) : (() => { const [m, e] = prod.toExponential(3).split('e'); return `${m} × ${tenTo(Number(e))}`; })());
  const approx = $derived.by(() => {
    const k = Math.floor(log10true);
    const m = 10 ** (log10true - k);
    return `${m.toFixed(2)} × ${tenTo(k)}`;
  });
  // 10 to a power, written with real superscripts (10⁻¹⁰⁰), not a caret.
  function tenTo(k: number) {
    const sup: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
    return '10' + String(k).split('').map((c) => sup[c] ?? c).join('');
  }
</script>

<div class="widget p2s">
  <p class="widget-title">Multiply probabilities, or add their logs</p>
  <div class="widget-controls two">
    <Slider label="Each probability p" bind:value={p} min={0.05} max={0.95} step={0.05} digits={2} />
    <Slider label="How many of them, n" bind:value={n} min={1} max={1000} step={1} digits={0} />
  </div>
  <div class="cards">
    <div class="card" class:bad={under}>
      <p class="h">Multiply: p × p × … × p ({n} times)</p>
      <p class="big" data-testid="prod">{shownProd}</p>
      <p class="small" data-testid="prodnote">{under ? 'Underflow! The true answer is not zero, but it is too small for a 64-bit float, so the computer rounds it to 0.0.' : 'A 64-bit float can still hold this number.'}</p>
    </div>
    <div class="card good">
      <p class="h">Add logs: ln p + … + ln p</p>
      <p class="big" data-testid="logsum">{logsum.toFixed(2).replace('-', '−')}</p>
      <p class="small">Always a comfortable size. It equals {n} × ln {p.toFixed(2)}.</p>
    </div>
  </div>
  <p class="calc" data-testid="truth">True value of the product: about {approx} (that is {n} × log₁₀ {p.toFixed(2)} = {log10true.toFixed(1).replace('-', '−')} as a power of 10). The smallest positive 64-bit float is about 5 × 10⁻³²⁴.</p>
</div>

<style>
  .cards { display: grid; gap: 0.6rem; margin-top: 0.75rem; }
  @media (min-width: 40rem) { .cards { grid-template-columns: 1fr 1fr; } }
  .card { border: 2px solid var(--border); border-radius: var(--radius); padding: 0.55rem 0.7rem; min-width: 0; }
  .card.bad { border-color: var(--c-bad); }
  .card.good { border-color: var(--c-good); }
  .h { font-size: 0.85rem; font-weight: 600; margin: 0; }
  .big { font-family: var(--font-mono); font-size: 1.25rem; font-weight: 700; margin: 0.2rem 0; overflow-wrap: anywhere; }
  .small { font-size: 0.85rem; color: var(--text-muted); margin: 0; }
  .calc { font-size: 0.88rem; margin: 0.6rem 0.25rem 0; }
</style>
