<script lang="ts">
  // P1.G3: "Run the program" again and again. With a seed the rows repeat exactly; without one every run starts from a
  // fresh random seed. The generator here is mulberry32 (a small generator for the browser), not NumPy's PCG64.
  import { runOnce, same, show, type Run } from './seedReplayFns';

  let seeded = $state(true);
  let seed = $state(42);
  let extra = $state(false);
  let runs = $state<(Run & { fixed: boolean })[]>([]);

  const seedOk = $derived(Number.isInteger(seed) && seed >= 0 && seed <= 99999);

  function run() {
    if (seeded && !seedOk) return;
    const s = seeded ? seed : 1 + Math.floor(Math.random() * 4294967294);
    runs = [...runs, { ...runOnce(s, extra), fixed: seeded }].slice(-8);
  }
  const clear = () => (runs = []);

  // For each run: the number of the earliest run in the list that gave exactly the same result (or 0).
  const twin = $derived(runs.map((r, i) => runs.findIndex((q, k) => k < i && same(q, r)) + 1));
  const total = $derived(runs.length);
  const summary = $derived.by(() => {
    if (seeded && !seedOk) return 'The seed must be a whole number from 0 to 99999. Nothing was run.';
    if (total === 0) return 'No runs yet. Press Run the program.';
    const dup = twin.filter((t) => t > 0).length;
    return `${total} run${total === 1 ? '' : 's'} shown; ${dup} of them repeat${dup === 1 ? 's' : ''} an earlier run exactly.`;
  });
</script>

<div class="widget seedreplay">
  <p class="widget-title">Run the same program again</p>

  <div class="chips" role="group" aria-label="Seed mode">
    <button type="button" class="btn btn-small" data-testid="sr-seeded" aria-pressed={seeded} onclick={() => (seeded = true)}>With a seed</button>
    <button type="button" class="btn btn-small" data-testid="sr-unseeded" aria-pressed={!seeded} onclick={() => (seeded = false)}>Without a seed</button>
  </div>

  <div class="chips">
    <label class="seedbox">
      <span>Seed</span>
      <input type="number" inputmode="numeric" min="0" max="99999" step="1" bind:value={seed} disabled={!seeded} data-testid="sr-seed" aria-label="Seed, a whole number from 0 to 99999" />
    </label>
    <label class="check">
      <input type="checkbox" bind:checked={extra} data-testid="sr-extra" />
      <span>Draw one extra number first</span>
    </label>
  </div>
  {#if seeded && !seedOk}<p class="widget-hint warn" data-testid="sr-warn" role="alert">Use a whole number from 0 to 99999.</p>{/if}

  <div class="chips">
    <button type="button" class="btn btn-small" data-testid="sr-run" onclick={run}>Run the program</button>
    <button type="button" class="btn btn-small" data-testid="sr-clear" onclick={clear}>Clear</button>
  </div>

  <div class="status" data-testid="sr-status" aria-live="polite">{summary}</div>

  <ol class="runs" aria-label="Results of each run">
    {#each runs as r, i}
      <li data-testid="sr-row" class:rep={twin[i] > 0}>
        <div class="head">
          <b>Run {i + 1}</b>
          <span class="muted">{r.fixed ? 'seed ' + r.seed : 'no seed set'}{r.extra ? ', extra draw' : ''}</span>
          {#if twin[i] > 0}<span class="tag" data-testid="sr-twin">same as run {twin[i]}</span>{/if}
        </div>
        <div class="nums" data-testid="sr-nums">{r.nums.map(show).join('  ')}</div>
        <div class="order">Shuffled letters: <b data-testid="sr-order">{r.order}</b></div>
      </li>
    {/each}
  </ol>

  <p class="widget-hint">Each run draws five numbers in [0, 1) and then shuffles the letters A to F. The generator is a small one for the browser (mulberry32), not NumPy's.</p>
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.6rem; margin: 0.5rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .seedbox { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; }
  .seedbox input { width: 5.5rem; min-height: 2.5rem; font: inherit; font-family: var(--font-mono); padding: 0 0.4rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg-elev); color: var(--text); }
  .seedbox input:disabled { opacity: 0.5; }
  .check { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 2.5rem; }
  .check input { width: 1.2rem; height: 1.2rem; }
  .warn { color: var(--c-bad); }
  .runs { list-style: none; margin: 0.6rem 0.25rem 0; padding: 0; display: grid; gap: 0.4rem; }
  .runs li { border: 1px solid var(--border); border-radius: 8px; padding: 0.4rem 0.6rem; background: var(--bg-elev); }
  .runs li.rep { border-color: var(--c-good); border-width: 2px; }
  .head { display: flex; flex-wrap: wrap; gap: 0.2rem 0.6rem; align-items: baseline; font-size: 0.88rem; }
  .muted { color: var(--text-muted); font-family: var(--font-mono); font-size: 0.8rem; }
  .tag { font-size: 0.8rem; font-weight: 700; color: var(--c-good); }
  .nums { font-family: var(--font-mono); font-size: 0.85rem; margin-top: 0.15rem; color: var(--c-value); white-space: pre-wrap; overflow-wrap: anywhere; }
  .order { font-size: 0.85rem; margin-top: 0.1rem; }
  .order b { font-family: var(--font-mono); letter-spacing: 0.1em; }
</style>
