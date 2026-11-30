<script lang="ts">
  // P1.A1: composition f(g(x)) versus g(f(x)). Numbers flow through two "machines" in each order.
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';

  type Fn = { id: string; name: string; run: (x: number) => number; bad: (x: number) => string | null };
  const FNS: Fn[] = [
    { id: 'add3', name: 'x + 3', run: (x) => x + 3, bad: () => null },
    { id: 'sub1', name: 'x − 1', run: (x) => x - 1, bad: () => null },
    { id: 'dbl', name: '2x', run: (x) => 2 * x, bad: () => null },
    { id: 'sq', name: 'x²', run: (x) => x * x, bad: () => null },
    { id: 'sqrt', name: '√x', run: (x) => Math.sqrt(x), bad: (x) => (x < 0 ? `undefined: √ needs an input of 0 or more, not ${fmt(x)}` : null) },
    { id: 'rec', name: '1/x', run: (x) => 1 / x, bad: (x) => (x === 0 ? 'undefined: cannot divide by 0' : null) },
  ];

  let x = $state(2);
  let fid = $state('add3');
  let gid = $state('dbl');
  const F = $derived(FNS.find((q) => q.id === fid)!);
  const G = $derived(FNS.find((q) => q.id === gid)!);

  // Run a chain of functions; stop at the first undefined step.
  function chain(input: number, first: Fn, second: Fn) {
    const e1 = first.bad(input);
    if (e1) return { mid: NaN, out: NaN, err: `${first.name}: ${e1}` };
    const mid = first.run(input);
    const e2 = second.bad(mid);
    if (e2) return { mid, out: NaN, err: `${second.name}: ${e2}` };
    return { mid, out: second.run(mid), err: '' };
  }
  const fg = $derived(chain(x, G, F)); // f(g(x)): g first
  const gf = $derived(chain(x, F, G)); // g(f(x)): f first
  const same = $derived(!fg.err && !gf.err && Math.abs(fg.out - gf.out) < 1e-9);
  const v = (n: number) => (Number.isNaN(n) ? '—' : fmt(n, 3));
</script>

<div class="widget comp">
  <p class="widget-title">Two machines, two orders</p>
  <div class="pick">
    <label>f is <select bind:value={fid} aria-label="Choose f">{#each FNS as q (q.id)}<option value={q.id}>{q.name}</option>{/each}</select></label>
    <label>g is <select bind:value={gid} aria-label="Choose g">{#each FNS as q (q.id)}<option value={q.id}>{q.name}</option>{/each}</select></label>
  </div>
  <Slider label="Input x" bind:value={x} min={-5} max={5} step={0.5} />

  <div class="row first" data-testid="row-fg">
    <p class="rowtitle"><strong>f(g(x))</strong>: g first, then f</p>
    <div class="flow">
      <span class="val">{v(x)}</span><span class="arrow">→</span>
      <span class="box">g: {G.name}</span><span class="arrow">→</span>
      <span class="val">{v(fg.mid)}</span><span class="arrow">→</span>
      <span class="box">f: {F.name}</span><span class="arrow">→</span>
      <span class="val out" data-testid="out-fg">{v(fg.out)}</span>
    </div>
    {#if fg.err}<p class="err">{fg.err}</p>{/if}
  </div>

  <div class="row second" data-testid="row-gf">
    <p class="rowtitle"><strong>g(f(x))</strong>: f first, then g</p>
    <div class="flow">
      <span class="val">{v(x)}</span><span class="arrow">→</span>
      <span class="box">f: {F.name}</span><span class="arrow">→</span>
      <span class="val">{v(gf.mid)}</span><span class="arrow">→</span>
      <span class="box">g: {G.name}</span><span class="arrow">→</span>
      <span class="val out" data-testid="out-gf">{v(gf.out)}</span>
    </div>
    {#if gf.err}<p class="err">{gf.err}</p>{/if}
  </div>

  <p class={`status ${fg.err || gf.err ? 'warn' : ''}`} aria-live="polite" data-testid="comp-status">
    {#if fg.err || gf.err}
      At least one order breaks: an intermediate value fell outside a function's domain.
    {:else if same}
      Same answer here. That is luck for this pair and input, not a rule: try another input or another pair.
    {:else}
      Different answers: {v(fg.out)} versus {v(gf.out)}. Order matters.
    {/if}
  </p>
</div>

<style>
  .pick { display: flex; flex-wrap: wrap; gap: 0.75rem 1.5rem; margin-bottom: 0.5rem; font-weight: 600; }
  select { font: inherit; min-height: 40px; padding: 0.2rem 0.5rem; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--bg-elev); color: var(--text); }
  .row { margin-top: 0.8rem; padding: 0.5rem 0.7rem; border-radius: var(--radius-sm); background: var(--bg-sunken); }
  .rowtitle { margin: 0 0 0.35rem; font-size: 0.9rem; }
  .flow { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; }
  .arrow { color: var(--text-muted); }
  .box { padding: 0.25rem 0.55rem; border: 2px solid var(--text-muted); border-radius: var(--radius-sm); font-family: var(--font-mono); font-size: 0.88rem; background: var(--bg-elev); }
  .val { font-family: var(--font-mono); font-weight: 700; padding: 0.15rem 0.35rem; }
  .first .val { color: var(--c-value); }
  .second .val { color: var(--c-second); }
  .out { border-bottom: 3px solid currentColor; }
  .err { margin: 0.35rem 0 0; font-size: 0.85rem; color: var(--c-bad); }
</style>
