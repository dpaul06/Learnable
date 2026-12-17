<script lang="ts">
  // P12.8: the claim checker. Match each claim of the made-up abstract to the evidence in the paper, or to nothing.
  import { CLAIMS, EVIDENCE, VERDICT_TEXT, type EvidenceId } from './miniPaper';

  let idx = $state(0);
  let picks = $state<(EvidenceId | null)[]>(CLAIMS.map(() => null));
  const claim = $derived(CLAIMS[idx]);
  const pick = $derived(picks[idx]);
  const right = $derived(pick !== null && pick === claim.best);
  const done = $derived(picks.filter((p) => p !== null).length);
  const nRight = $derived(picks.filter((p, i) => p === CLAIMS[i].best).length);
  const label = (id: EvidenceId) => EVIDENCE.find((e) => e.id === id)!.label;
  function choose(id: EvidenceId) { picks[idx] = id; }
  function go(i: number) { idx = i; }
</script>

<div class="widget cc" data-testid="cc-root" data-idx={idx} data-pick={pick ?? ''} data-right={right} data-matched={nRight}>
  <div class="chips" role="group" aria-label="Claims of the abstract">
    {#each CLAIMS as c, i (c.id)}
      <button type="button" class="btn chip" class:active={idx === i} aria-pressed={idx === i} aria-label={`Claim ${i + 1} of ${CLAIMS.length}${picks[i] !== null ? (picks[i] === c.best ? ', matched' : ', checked') : ''}`} data-testid={`cc-chip-${i}`} onclick={() => go(i)}>{i + 1}{#if picks[i] !== null}<span aria-hidden="true">{picks[i] === c.best ? ' ✓' : ' •'}</span>{/if}</button>
    {/each}
  </div>
  <p class="claim" data-testid="cc-claim"><b>Claim {idx + 1} of {CLAIMS.length}:</b> “{claim.text}”</p>
  <p class="q">Which evidence in the paper supports it?</p>
  <div class="opts" role="group" aria-label="Evidence">
    {#each EVIDENCE as e (e.id)}
      <button type="button" class="btn opt" class:active={pick === e.id} aria-pressed={pick === e.id} data-testid={`cc-opt-${e.id}`} onclick={() => choose(e.id)}>{e.label}</button>
    {/each}
  </div>
  {#if pick !== null}
    <div class="fb" data-testid="cc-feedback" aria-live="polite">
      <p class="vd"><span aria-hidden="true">{right ? '✓' : '✗'}</span> <b>{right ? 'Best match.' : `Not the best match. The best match is: ${label(claim.best)}.`}</b> Verdict: <b>{VERDICT_TEXT[claim.verdict]}.</b></p>
      <p>{claim.why}</p>
    </div>
  {/if}
  <p class="tot" data-testid="cc-total">{done} of {CLAIMS.length} claims checked, {nRight} matched to the best evidence.</p>
</div>

<style>
  .cc .btn { min-height: 44px; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .chip { min-width: 52px; padding: 0.3rem 0.5rem; }
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .claim { margin: 0.7rem 0.1rem 0.2rem; font-size: 0.95rem; }
  .q { margin: 0 0.1rem 0.4rem; font-size: 0.85rem; color: var(--text-muted); }
  .opts { display: grid; gap: 0.35rem; }
  .opt { justify-content: flex-start; text-align: left; font-size: 0.9rem; }
  .fb { margin-top: 0.6rem; padding: 0.5rem 0.7rem; border-left: 3px solid var(--accent); background: var(--bg-sunken); font-size: 0.9rem; overflow-wrap: anywhere; }
  .fb p { margin: 0.2rem 0; }
  .tot { margin: 0.6rem 0.1rem 0; font-size: 0.82rem; color: var(--text-muted); }
  :global(html[data-lite='true']) .cc * { transition: none; animation: none; }
</style>
