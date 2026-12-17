<script lang="ts">
  // P12.3: what a run record must contain. Tick what was lost; each lost field is replaced by a plausible guess,
  // the run is repeated (precomputed in scripts/p12-3-tracking-lab.py) and compared with the recorded run.
  import { FIELDS, FIELD_NAMES, FIELD_GUESS, RECORD, SUMMARY, rerun, fmt, type Field } from './trackingLab';

  let lost = $state<Record<Field, boolean>>({ config: false, code: false, data: false, seed: false, env: false, metrics: false });
  const v = $derived(rerun(lost));
  const nLost = $derived(FIELDS.filter((f) => lost[f]).length);
  const sd = SUMMARY.find((s) => s.lr === RECORD.lr)!.sd;
  function toggle(f: Field) { lost[f] = !lost[f]; }
  const SUP: Record<string, string> = { '0': '\u2070', '1': '\u00b9', '2': '\u00b2', '3': '\u00b3', '4': '\u2074', '5': '\u2075', '6': '\u2076', '7': '\u2077', '8': '\u2078', '9': '\u2079' };
  const sci = (x: number) => { if (x >= 0.01) return x.toFixed(2); const [m, e] = x.toExponential(1).split('e'); const n = Number(e); return `${m} \u00d7 10${n < 0 ? '\u207b' : ''}${String(Math.abs(n)).split('').map((c) => SUP[c]).join('')}`; };
</script>

<div class="widget rr" data-testid="rr-root" data-lost={FIELDS.filter((f) => lost[f]).join(',')} data-kind={v.kind} data-val={v.val}>
  <p class="lead">The recorded run: learning rate {RECORD.lr}, seed {RECORD.seed}, validation accuracy {fmt(RECORD.val)}. Tick every field that your team did not write down.</p>
  <ul class="fields" aria-label="Fields of a run record">
    {#each FIELDS as f (f)}
      <li>
        <button type="button" class="btn fb" class:active={lost[f]} aria-pressed={lost[f]} data-testid={`rr-${f}`} onclick={() => toggle(f)}>
          <span class="mark" aria-hidden="true">{lost[f] ? '\u2717' : '\u2713'}</span>
          <span class="nm">{FIELD_NAMES[f]}</span>
          <span class="st">{lost[f] ? 'lost' : 'recorded'}</span>
        </button>
        {#if lost[f]}<span class="desc">{f === 'metrics' ? 'The recorded number is gone.' : `Guess: ${FIELD_GUESS[f]}.`}</span>{/if}
      </li>
    {/each}
  </ul>
  <p class="status" data-testid="rr-verdict" aria-live="polite">
    {#if nLost === 0}
      Repeating the run with the full record: {fmt(v.val)}. {v.text}
    {:else if lost.metrics}
      Repeating the run{nLost > 1 ? ` with ${nLost - 1} guessed field${nLost === 2 ? '' : 's'}` : ''}: {fmt(v.val)}. The recorded number is lost too, so nobody can tell whether this matches.
    {:else}
      Repeating the run with {nLost} guessed field{nLost === 1 ? '' : 's'}: {fmt(v.val)} (recorded {fmt(RECORD.val)}). {v.text}
    {/if}
  </p>
  {#if !lost.metrics}
    <p class="cap" data-testid="rr-detail">
      Largest difference in any weight: {v.maxdiff === 0 ? '0 (exactly equal)' : sci(v.maxdiff)}. {#if v.delta !== 0}For scale: across ten seeds this setting has a standard deviation of {fmt(sd, 4)} in validation accuracy. The score change of {fmt(Math.abs(v.delta), 4)} equals {(Math.abs(v.delta) / sd).toFixed(1)} standard deviations.{/if}
    </p>
  {/if}
</div>

<style>
  .rr .btn { min-height: 44px; }
  .lead { margin: 0 0.1rem 0.5rem; font-size: 0.92rem; }
  .fields { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
  .fb { display: flex; align-items: center; gap: 0.5rem; width: 100%; text-align: left; font-size: 0.9rem; padding: 0.3rem 0.6rem; }
  .fb.active { border-color: var(--c-bad); background: var(--accent-soft); }
  .mark { font-weight: 800; width: 1.1rem; text-align: center; color: var(--c-good); }
  .fb.active .mark { color: var(--c-bad); }
  .nm { font-weight: 700; flex: 1; }
  .st { font-size: 0.78rem; color: var(--text-muted); }
  .desc { display: block; font-size: 0.8rem; color: var(--text-muted); margin: 0.1rem 0.2rem 0 0.3rem; }
  .status { margin: 0.6rem 0.1rem 0.2rem; font-size: 0.9rem; font-weight: 600; overflow-wrap: anywhere; }
  .cap { margin: 0.15rem 0.1rem 0.3rem; font-size: 0.8rem; color: var(--text-muted); }
  :global(html[data-lite='true']) .rr * { transition: none; animation: none; }
</style>
