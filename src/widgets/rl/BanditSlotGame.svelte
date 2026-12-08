<script lang="ts">
  // P9.2 signature widget, part 1: a slot-machine game. The player pulls machines with hidden mean payouts q*(a) (rewards ~ N(q*(a), 1),
  // the testbed of Sutton and Barto 2018, Section 2.3), sees each machine's pull count and running average, and can reveal the true values.
  // The maths lives in banditFns.ts. Keys 1 to 9 and 0 pull machines 1 to 9 and 10.
  import { fmt } from '../kit/math';
  import { Game } from './banditFns';

  let { initialSeed = 6, initialK = 5 }: { initialSeed?: number; initialK?: number } = $props();
  // svelte-ignore state_referenced_locally
  let seed = $state(initialSeed);
  // svelte-ignore state_referenced_locally
  let k = $state(initialK);
  // svelte-ignore state_referenced_locally
  let game = $state.raw(new Game(initialSeed, initialK));
  let tick = $state(0);
  let revealed = $state(false);
  let rootEl: HTMLDivElement | undefined = $state();

  function fresh(nextSeed = seed, nextK = k) {
    seed = nextSeed;
    k = nextK;
    game = new Game(seed, k);
    revealed = false;
    tick++;
  }
  function pull(a: number) {
    game.pull(a);
    tick++;
  }
  function onkey(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!/^[0-9]$/.test(e.key)) return;
    const a = e.key === '0' ? 9 : Number(e.key) - 1;
    if (a < k) { e.preventDefault(); pull(a); }
  }

  const sign = (v: number) => (v >= 0 ? '+' : '') + fmt(v, 2);
  const view = $derived.by(() => {
    void tick;
    const g = game;
    const best = g.best;
    return {
      pulls: g.pulls,
      total: g.total,
      avg: g.pulls ? g.total / g.pulls : NaN,
      regret: g.regret,
      bestShare: g.pulls ? g.bestPulls / g.pulls : NaN,
      best,
      last: g.last,
      rows: Array.from({ length: g.k }, (_, a) => ({ a, n: g.N[a], avg: g.avg(a), q: g.q[a] })),
    };
  });
  const status = $derived.by(() => {
    const v = view;
    if (v.pulls === 0) return 'No pulls yet. Press a machine (or the keys 1 to ' + (k === 10 ? '0' : String(k)) + ') to pull its lever.';
    return `Pull ${v.pulls}: machine ${v.last.a + 1} paid ${sign(v.last.r)}.`;
  });
</script>

<div bind:this={rootEl} class="widget bg" role="group" aria-label="Slot-machine bandit game" onkeydown={onkey}
  data-testid="bg-root" data-k={k} data-seed={seed} data-pulls={view.pulls} data-total={view.total.toFixed(6)} data-regret={view.regret.toFixed(6)}
  data-revealed={revealed} data-best={view.best + 1}>
  <div class="widget-row" role="group" aria-label="Number of machines">
    <span class="lab">Machines</span>
    {#each [5, 10] as kk (kk)}
      <button type="button" class="btn btn-small" class:active={k === kk} aria-pressed={k === kk} data-testid={`bg-k-${kk}`} onclick={() => fresh(seed, kk)}>{kk}</button>
    {/each}
    <button type="button" class="btn btn-small" data-testid="bg-new" onclick={() => fresh(seed + 1, k)}>New machines</button>
    <button type="button" class="btn btn-small" data-testid="bg-reset" onclick={() => fresh(seed, k)}>Start over</button>
  </div>

  <ul class="machines" aria-label="Machines">
    <li class="head" aria-hidden="true"><span>Machine</span><span>Pulls</span><span>Average</span><span>{revealed ? 'True value' : ''}</span></li>
    {#each view.rows as row (row.a)}
      <li class:isbest={revealed && row.a === view.best} class:lastpulled={view.last.a === row.a}>
        <button type="button" class="btn pullbtn" data-testid={`bg-pull-${row.a + 1}`} aria-label={`Pull machine ${row.a + 1}`} onclick={() => pull(row.a)}>
          <span class="num">{row.a + 1}</span><span class="act">Pull</span>
        </button>
        <span class="n" data-testid={`bg-n-${row.a + 1}`}>{row.n}</span>
        <span class="avg" data-testid={`bg-avg-${row.a + 1}`}>{row.n ? fmt(row.avg, 2) : '–'}</span>
        <span class="tv" data-testid={`bg-q-${row.a + 1}`}>{#if revealed}{fmt(row.q, 2)}{#if row.a === view.best}<b class="tag"> best</b>{/if}{/if}</span>
      </li>
    {/each}
  </ul>

  <p class="status" data-testid="bg-status" aria-live="polite">{status}</p>

  <ul class="readouts">
    <li><span>Pulls</span><b data-testid="bg-pulls">{view.pulls}</b></li>
    <li><span>Total reward</span><b data-testid="bg-total">{fmt(view.total, 2)}</b></li>
    <li><span>Average reward per pull</span><b data-testid="bg-mean">{view.pulls ? fmt(view.avg, 2) : '–'}</b></li>
    <li><span>Regret</span><b data-testid="bg-regret">{revealed ? fmt(view.regret, 2) : 'after Reveal'}</b></li>
    <li><span>Pulls of best machine</span><b data-testid="bg-share">{revealed ? (view.pulls ? `${Math.round(view.bestShare * 100)}%` : '–') : 'after Reveal'}</b></li>
  </ul>

  <div class="widget-row">
    <button type="button" class="btn btn-small btn-primary" aria-pressed={revealed} data-testid="bg-reveal" onclick={() => (revealed = !revealed)}>{revealed ? 'Hide true values' : 'Reveal true values'}</button>
  </div>
  <p class="widget-hint">Each pull pays a random amount around the machine’s hidden value (spread 1, so one pull says little). Regret adds up, for every pull, the best value minus the value of the machine you pulled.</p>
</div>

<style>
  .lab { font-size: 0.88rem; font-weight: 600; align-self: center; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .machines { list-style: none; margin: 0.6rem 0 0; padding: 0; display: grid; gap: 0.3rem; }
  .machines li { display: grid; grid-template-columns: 6.2rem 2.6rem 1fr 1fr; gap: 0.4rem; align-items: center; padding: 0.1rem 0.25rem; border-radius: 8px; border: 2px solid transparent; font-variant-numeric: tabular-nums; }
  .machines li.head span:nth-child(n+2) { text-align: right; }
  .machines li.head { font-size: 0.78rem; color: var(--text-muted); font-weight: 600; border: 0; }
  .machines li.isbest { border-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 10%, transparent); }
  .machines li.lastpulled .n, .machines li.lastpulled .avg { font-weight: 700; }
  .pullbtn { display: flex; align-items: center; justify-content: center; gap: 0.45rem; min-height: 44px; padding: 0.2rem 0.5rem; width: 100%; }
  .pullbtn .num { font-weight: 800; font-size: 1.15rem; color: var(--c-value); min-width: 1.2rem; text-align: right; }
  .pullbtn .act { font-size: 0.85rem; }
  .n, .avg, .tv { text-align: right; font-size: 0.95rem; }
  .tag { color: var(--c-good); font-size: 0.78rem; margin-left: 0.25rem; }
  .readouts { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts span { min-width: 0; }
  .readouts b { font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
  .status { margin: 0.6rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; min-height: 1.4em; }
  .btn-primary[aria-pressed='true'] { color: var(--bg); }
</style>
