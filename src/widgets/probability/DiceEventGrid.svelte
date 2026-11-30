<script lang="ts">
  // P1.D1: the 36 outcomes of two dice as a grid. Pick (or paint) two events A and B and see "not A", "A or B",
  // "A and B" highlighted, with their probabilities and the inclusion-exclusion check P(A or B) = P(A) + P(B) - P(A and B).
  const FACES = [1, 2, 3, 4, 5, 6];
  const CELLS = FACES.flatMap((a) => FACES.map((b) => [a, b] as const)); // row = first die, column = second die

  const PRESETS: { id: string; label: string; test: (a: number, b: number) => boolean }[] = [
    { id: 'sixes', label: 'at least one six', test: (a, b) => a === 6 || b === 6 },
    { id: 'sum10', label: 'sum is at least 10', test: (a, b) => a + b >= 10 },
    { id: 'sum7', label: 'sum is 7', test: (a, b) => a + b === 7 },
    { id: 'doubles', label: 'doubles (both dice equal)', test: (a, b) => a === b },
    { id: 'even', label: 'sum is even', test: (a, b) => (a + b) % 2 === 0 },
    { id: 'first-even', label: 'first die is even', test: (a) => a % 2 === 0 },
    { id: 'low', label: 'sum is at most 4', test: (a, b) => a + b <= 4 },
  ];
  const setFrom = (id: string) => {
    const p = PRESETS.find((q) => q.id === id)!;
    return CELLS.map(([a, b]) => p.test(a, b));
  };

  type View = 'A' | 'B' | 'and' | 'or' | 'notA' | 'AnotB';
  const VIEWS: { id: View; label: string; words: string; math: string }[] = [
    { id: 'A', label: 'A', words: 'A', math: 'A' },
    { id: 'B', label: 'B', words: 'B', math: 'B' },
    { id: 'and', label: 'A and B', words: 'A and B', math: 'A ∩ B' },
    { id: 'or', label: 'A or B', words: 'A or B (or both)', math: 'A ∪ B' },
    { id: 'notA', label: 'not A', words: 'not A', math: 'Ω ∖ A' },
    { id: 'AnotB', label: 'A but not B', words: 'A but not B', math: 'A ∖ B' },
  ];

  let presetA = $state('sixes');
  let presetB = $state('sum10');
  let A = $state(setFrom('sixes'));
  let B = $state(setFrom('sum10'));
  let view = $state<View>('or');
  let edit = $state<'A' | 'B'>('A');

  const inView = (i: number, v: View) =>
    v === 'A' ? A[i] : v === 'B' ? B[i] : v === 'and' ? A[i] && B[i] : v === 'or' ? A[i] || B[i] : v === 'notA' ? !A[i] : A[i] && !B[i];
  const count = (f: (i: number) => boolean) => CELLS.reduce((s, _, i) => s + (f(i) ? 1 : 0), 0);
  const nA = $derived(count((i) => A[i]));
  const nB = $derived(count((i) => B[i]));
  const nAnd = $derived(count((i) => A[i] && B[i]));
  const nOr = $derived(count((i) => A[i] || B[i]));
  const nView = $derived(count((i) => inView(i, view)));
  const V = $derived(VIEWS.find((v) => v.id === view)!);
  const pr = (k: number) => `${k}/36 = ${fmt3(k / 36)}`;
  const fmt3 = (x: number) => String(+x.toFixed(3));

  const label = (id: string, custom: boolean) => (custom ? 'custom (you edited it)' : PRESETS.find((p) => p.id === id)!.label);

  function chooseA(id: string) {
    presetA = id;
    A = setFrom(id);
  }
  function chooseB(id: string) {
    presetB = id;
    B = setFrom(id);
  }
  function toggle(i: number) {
    if (edit === 'A') {
      A = A.map((v, j) => (j === i ? !v : v));
      presetA = 'custom';
    } else {
      B = B.map((v, j) => (j === i ? !v : v));
      presetB = 'custom';
    }
  }
</script>

<div class="widget evgrid">
  <p class="widget-title">Events on the 36 outcomes of two dice</p>

  <div class="pick">
    <label for="ev-a">Event A</label>
    <select id="ev-a" value={presetA} onchange={(e) => chooseA(e.currentTarget.value)}>
      {#if presetA === 'custom'}<option value="custom" disabled>{label('custom', true)}</option>{/if}
      {#each PRESETS as p}<option value={p.id}>{p.label}</option>{/each}
    </select>
    <label for="ev-b">Event B</label>
    <select id="ev-b" value={presetB} onchange={(e) => chooseB(e.currentTarget.value)}>
      {#if presetB === 'custom'}<option value="custom" disabled>{label('custom', true)}</option>{/if}
      {#each PRESETS as p}<option value={p.id}>{p.label}</option>{/each}
    </select>
  </div>

  <div class="chips" role="group" aria-label="Show this combination of A and B">
    {#each VIEWS as v}
      <button type="button" class="btn btn-small" aria-pressed={view === v.id} onclick={() => (view = v.id)}>{v.label}</button>
    {/each}
  </div>

  <div class="chips" role="group" aria-label="Tap a cell to change which event">
    <span class="lbl">Tapping a cell changes:</span>
    <button type="button" class="btn btn-small" aria-pressed={edit === 'A'} onclick={() => (edit = 'A')}>A</button>
    <button type="button" class="btn btn-small" aria-pressed={edit === 'B'} onclick={() => (edit = 'B')}>B</button>
  </div>

  <div class="grid" role="group" aria-label="Grid of the 36 outcomes: rows are the first die, columns are the second die">
    <span class="corner" aria-hidden="true"></span>
    {#each FACES as b}<span class="colh" aria-hidden="true">{b}</span>{/each}
    {#each FACES as a, r}
      <span class="rowh" aria-hidden="true">{a}</span>
      {#each FACES as b, c}
        {@const i = r * 6 + c}
        <button
          type="button"
          class="cell"
          class:on={inView(i, view)}
          aria-pressed={edit === 'A' ? A[i] : B[i]}
          aria-label={`First die ${a}, second die ${b}, sum ${a + b}. In A: ${A[i] ? 'yes' : 'no'}. In B: ${B[i] ? 'yes' : 'no'}. ${inView(i, view) ? 'Highlighted.' : 'Not highlighted.'}`}
          onclick={() => toggle(i)}
        >
          <span class="pair">{a},{b}</span>
          <span class="memb"><span class="mA">{A[i] ? 'A' : ''}</span><span class="mB">{B[i] ? 'B' : ''}</span></span>
        </button>
      {/each}
    {/each}
  </div>
  <p class="widget-hint">Rows: first die. Columns: second die. Each cell shows “first,second” and the letters of the events it belongs to. Highlighted cells are in “{V.words}”.</p>

  <div class="readouts">
    <span data-testid="pa">|A| = {nA}, so P(A) = {pr(nA)}</span>
    <span data-testid="pb">|B| = {nB}, so P(B) = {pr(nB)}</span>
    <span data-testid="pand">|A ∩ B| = {nAnd}, so P(A and B) = {pr(nAnd)}</span>
    <span data-testid="por">|A ∪ B| = {nOr}, so P(A or B) = {pr(nOr)}</span>
    <span class="full" data-testid="ie">Check: P(A) + P(B) − P(A and B) = {nA} / 36 + {nB} / 36 − {nAnd} / 36 = {nA + nB - nAnd} / 36, and counting A ∪ B directly gives {nOr} / 36.</span>
    <span class="full" data-testid="view">Highlighted, “{V.words}” ({V.math}): {nView} outcomes, P = {pr(nView)}.{#if view === 'notA'} This equals 1 − P(A) = 1 − {nA}/36.{/if}</span>
  </div>
  <div class="status" class:good={nAnd === 0} aria-live="polite" data-testid="disjoint">
    {#if nAnd === 0}No outcome is in both A and B: the events are mutually exclusive (disjoint), so P(A or B) = P(A) + P(B) exactly.{#if nA === 0 || nB === 0} (An empty event is mutually exclusive with every event.){/if}
    {:else}{nAnd} outcome{nAnd === 1 ? ' is' : 's are'} in both A and B, so adding P(A) and P(B) counts {nAnd === 1 ? 'it' : 'them'} twice. Subtract the overlap once.{/if}
  </div>
</div>

<style>
  .pick { display: grid; grid-template-columns: auto 1fr; gap: 0.4rem 0.6rem; align-items: center; margin: 0 0.25rem; }
  .pick label { font-size: 0.9rem; font-weight: 600; }
  select {
    min-height: 40px; min-width: 0; max-width: 100%; padding: 0.3rem 0.5rem; font: inherit; font-size: 0.9rem;
    color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm);
  }
  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; margin: 0.6rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .lbl { font-size: 0.85rem; color: var(--text-muted); }
  .grid { display: grid; grid-template-columns: 18px repeat(6, minmax(0, 1fr)); gap: 2px; margin: 0.8rem 0 0; }
  .colh, .rowh { display: grid; place-items: center; font-size: 0.8rem; font-weight: 700; color: var(--text-muted); }
  .colh { height: 20px; }
  .cell {
    display: grid; align-content: center; justify-items: center; gap: 1px; min-height: 46px; min-width: 0; padding: 1px;
    font: inherit; color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: 6px; cursor: pointer;
  }
  .cell.on { background: color-mix(in srgb, var(--c-value) 24%, var(--bg-elev)); border: 2px solid var(--c-value); padding: 0; font-weight: 700; }
  .pair { font-size: 0.78rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .memb { display: flex; gap: 3px; height: 14px; font-size: 0.72rem; font-weight: 700; line-height: 14px; }
  .mA { color: var(--c-value); }
  .mB { color: var(--c-second); }
  .readouts { font-size: 0.82rem; }
  .readouts span { overflow-wrap: anywhere; }
</style>
