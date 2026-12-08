<script lang="ts">
  // P10.B7: the gallery. One small chart per failure mode, every curve recorded on this project's own machine.
  import StabilityChart from './StabilityChart.svelte';
  import data from './stabilityData.json';
  import { fmtNum, type StabilityData } from './StabilityFns';

  const D = data as unknown as StabilityData;
</script>

<div class="widget gallery" data-testid="sg-root">
  <p class="widget-title">Spike gallery: six ways a run goes wrong, and the fix</p>
  <ul class="tiles">
    {#each D.scenarios as s, i (s.id)}
      <li class="tile" data-testid={`sg-tile-${s.id}`}>
        <h4><span class="num">{i + 1}</span> {s.title}</h4>
        <StabilityChart scenario={s} steps={s.view?.steps ?? D.steps} bin={s.view?.bin ?? D.bin} id={`sg-${s.id}`} height={120} />
        <p class="legend"><span class="k-fail">- - -</span> {s.fail.label} <span class="k-fix">&mdash;</span> {s.fixed.label}</p>
        <p class="ends">
          {#if s.stat}{s.stat.label}: <b class="bad">{fmtNum(s.stat.fail)}</b> ({s.fail.label}), <b class="good">{fmtNum(s.stat.fixed)}</b> ({s.fixed.label}). Different steps, not a test of clipping.{:else}Last 100 steps: <b class="bad">{s.fail.stoppedAt !== null ? 'NaN' : fmtNum(s.fail.finalLoss)}</b> without the fix, <b class="good">{fmtNum(s.fixed.finalLoss)}</b> with it.{/if}
        </p>
        <p class="why"><b>Cause.</b> {s.causeShort}</p>
        <p class="why"><b>Fix.</b> {s.fixShort}</p>
      </li>
    {/each}
  </ul>
  <p class="widget-hint">
    Training loss in nats per character, mean of every {D.bin} steps (tile 1: single steps, beta2 = 0.999). Small GPT with {D.model}, one seed per run: these show that a failure can happen and what stops it, not how often.
  </p>
</div>

<style>
  .tiles { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; grid-template-columns: 1fr; gap: 1rem; }
  @media (min-width: 900px) { .tiles { grid-template-columns: 1fr 1fr; } }
  .tile { border: 1px solid var(--border); border-radius: 10px; padding: 0.7rem 0.8rem; background: var(--bg-elev); min-width: 0; }
  h4 { margin: 0 0 0.4rem; font-size: 0.95rem; line-height: 1.3; }
  .num { display: inline-block; min-width: 1.4rem; text-align: center; border-radius: 999px; background: var(--accent-soft); font-weight: 700; margin-right: 0.3rem; }
  .legend, .ends, .why { margin: 0.35rem 0 0; font-size: 0.82rem; line-height: 1.4; }
  .k-fail { color: var(--c-bad); font-weight: 700; }
  .k-fix { color: var(--c-good); font-weight: 700; }
  .bad { color: var(--c-bad); font-family: var(--font-mono); }
  .good { color: var(--c-good); font-family: var(--font-mono); }
</style>
