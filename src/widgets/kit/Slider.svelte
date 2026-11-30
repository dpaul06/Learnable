<script lang="ts">
  // Labelled range slider with a large touch target and a live value readout.
  import { fmt } from './math';
  let {
    label,
    value = $bindable(),
    min,
    max,
    step = 0.01,
    digits = 2,
    format,
    oninput,
  }: {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    digits?: number;
    format?: (v: number) => string;
    oninput?: (v: number) => void;
  } = $props();
  const id = `s-${Math.random().toString(36).slice(2, 9)}`;
  const shown = $derived(format ? format(value) : fmt(value, digits));
</script>

<div class="slider">
  <label for={id}><span>{label}</span><output for={id}>{shown}</output></label>
  <input {id} type="range" {min} {max} {step} bind:value oninput={() => oninput?.(value)} aria-valuetext={shown} />
</div>

<style>
  .slider { display: grid; gap: 0.15rem; min-width: 0; }
  label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 600; color: var(--accent); }
  input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
</style>
