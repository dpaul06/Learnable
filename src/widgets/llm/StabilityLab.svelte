<script lang="ts">
  // P10.B7: pick a failure, switch the fix on and off, and read the recorded curves.
  import StabilityChart from './StabilityChart.svelte';
  import data from './stabilityData.json';
  import { fmtNum, type StabilityData } from './StabilityFns';

  const D = data as unknown as StabilityData;
  let pick = $state(0);
  let fixOn = $state(false);
  let metric = $state<'loss' | 'diag' | 'gnorm'>('loss');
  const s = $derived(D.scenarios[pick]);
  const stopped = $derived(s.fail.stoppedAt !== null);
  const metrics = $derived([
    { id: 'loss' as const, label: 'Loss' },
    ...(s.diagKey ? [{ id: 'diag' as const, label: s.diagLabel }] : []),
    { id: 'gnorm' as const, label: 'Gradient norm' },
  ]);
  const status = $derived(
    !fixOn
      ? stopped
        ? `Without the fix the run stops at step ${s.fail.stoppedAt}: the loss became NaN.`
        : s.stat
          ? `${s.stat.label}: ${fmtNum(s.stat.fail)} (${s.fail.label}).`
          : `Without the fix the last 100 steps average ${fmtNum(s.fail.finalLoss)} (the largest single-step loss was ${fmtNum(s.fail.peakLoss)}).`
      : stopped
        ? `With the fix the run finishes, ending at ${fmtNum(s.fixed.finalLoss)}. The failing run stopped at step ${s.fail.stoppedAt}.`
        : s.stat
          ? `${s.stat.label}: ${fmtNum(s.stat.fixed)} (${s.fixed.label}), ${fmtNum(s.stat.fail)} (${s.fail.label}). Different steps: not a test of clipping.`
          : `With the fix the last 100 steps average ${fmtNum(s.fixed.finalLoss)}, against ${fmtNum(s.fail.finalLoss)} without it.`,
  );
  function choose(i: number) {
    pick = i;
    if (metric === 'diag' && !D.scenarios[i].diagKey) metric = 'loss';
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      choose((pick + 1) % D.scenarios.length);
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      choose((pick + D.scenarios.length - 1) % D.scenarios.length);
      e.preventDefault();
    }
  }
</script>

<div class="widget lab" data-testid="sl-root" data-pick={s.id} data-fix={fixOn} data-metric={metric}>
  <p class="widget-title">Pick a failure, switch the fix on</p>
  <div class="widget-row" role="group" aria-label="Failure" onkeydown={key}>
    {#each D.scenarios as sc, i (sc.id)}
      <button type="button" class="btn btn-small" class:active={pick === i} aria-pressed={pick === i} data-testid={`sl-pick-${sc.id}`} onclick={() => choose(i)}>{i + 1}. {sc.short}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Fix and curve">
    <button type="button" class="btn btn-small fixbtn" class:active={fixOn} aria-pressed={fixOn} data-testid="sl-fix" onclick={() => (fixOn = !fixOn)}>
      Fix: {s.fixed.label} {fixOn ? '(on)' : '(off)'}
    </button>
  </div>
  <div class="widget-row" role="group" aria-label="What to plot">
    {#each metrics as m (m.id)}
      <button type="button" class="btn btn-small" class:active={metric === m.id} aria-pressed={metric === m.id} data-testid={`sl-metric-${m.id}`} onclick={() => (metric = m.id)}>{m.label}</button>
    {/each}
  </div>
  <h4 class="ttl" data-testid="sl-title">{s.title}</h4>
  <div class:gn={metric === 'gnorm'}>
    <StabilityChart scenario={s} {metric} showFix={fixOn} steps={s.view?.steps ?? D.steps} bin={s.view?.bin ?? D.bin} id="sl" height={200} />
  </div>
  <p class="widget-hint" class:gnl={metric === 'gnorm'}><span class="k-fail">- - -</span> {s.fail.label}{#if fixOn} <span class="k-fix">&mdash;</span> {s.fixed.label}{/if}</p>
  <p class="status" data-testid="sl-status" aria-live="polite">{status}</p>
  <p class="why"><b>Cause.</b> {s.cause}</p>
  <p class="why"><b>Fix.</b> {s.fix}</p>
  <p class="why pub"><b>At large scale.</b> {s.published}</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .ttl { margin: 0.7rem 0 0.2rem; font-size: 0.95rem; }
  .why { margin: 0.35rem 0 0; font-size: 0.88rem; line-height: 1.45; }
  .k-fail { color: var(--c-bad); font-weight: 700; }
  .k-fix { color: var(--c-good); font-weight: 700; }
  .gn :global(.fail), .gn :global(.fixed) { stroke: var(--c-grad); }
  .gnl .k-fail, .gnl .k-fix { color: var(--c-grad); }
  .status { font-weight: 600; margin: 0.4rem 0 0; font-size: 0.9rem; }
</style>
