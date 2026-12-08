<script lang="ts">
  // P9.2 signature widget, part 2: four agents play the same 10-armed bandit (Sutton and Barto 2018, Chapter 2):
  // greedy, epsilon-greedy (slider), optimistic initial values (Q1 = 5, alpha = 0.1) and UCB (slider). Two views:
  //   "One bandit": step by step on one set of machines; "Many bandits": averages over many random bandits (the testbed of Section 2.3).
  // The maths lives in banditFns.ts. Lite Mode and reduced motion switch off autoplay (Step stays), and the testbed then draws only when finished.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { Agent, Testbed, METHODS, OPT_Q0, OPT_ALPHA, makeBandit, mix, argmax, type MethodId, type Curves } from './banditFns';

  const K = 10;
  const STEPS = 1000;
  const TESTBED_SEED = 2018;
  const RUN_CHOICES = [20, 100, 500, 2000];

  let { initialSeed = 21 }: { initialSeed?: number } = $props();
  // svelte-ignore state_referenced_locally
  let seed = $state(initialSeed);
  let eps = $state(0.1);
  let c = $state(2);
  let view = $state<'one' | 'many'>('one');
  let metric = $state<keyof Curves>('reward');
  let lite = $state(false);
  let reduced = $state(false);
  const calm = $derived(lite || reduced);
  let playing = $state(false);
  let tick = $state(0);

  // ---- one bandit ----
  let q = $state.raw<number[]>([]);
  let agents = $state.raw<Agent[]>([]);
  let hist = $state.raw<Record<MethodId, number[]>>({ greedy: [], eps: [], optimistic: [], ucb: [] });
  function reset() {
    stop();
    q = makeBandit(seed, K);
    agents = METHODS.map((m, i) => new Agent(q, m.id, { eps, c }, mix(seed, i + 1)));
    hist = { greedy: [], eps: [], optimistic: [], ucb: [] };
    tick++;
  }
  function advance(n: number) {
    for (let j = 0; j < n && agents[0].t < STEPS; j++) {
      agents.forEach((ag, i) => {
        ag.step();
        hist[METHODS[i].id].push(ag.sum / ag.t);
      });
    }
    if (agents[0].t >= STEPS) stop();
    tick++;
  }
  let raf = 0;
  let last = 0;
  function loop(now: number) {
    if (now - last > 90) { advance(1); last = now; }
    if (playing) raf = requestAnimationFrame(loop);
  }
  function stop() { playing = false; cancelAnimationFrame(raf); }
  function toggle() {
    if (playing) { stop(); return; }
    if (calm || agents[0].t >= STEPS) return;
    playing = true;
    last = 0;
    raf = requestAnimationFrame(loop);
  }

  // ---- many bandits ----
  let bed = $state.raw<Testbed | null>(null);
  let bedTotal = $state(0);
  let bedTick = $state(0);
  let running = $state(false);
  let bedRaf = 0;
  let bedParams = $state({ eps: 0.1, c: 2 });
  function startBed(total: number) {
    cancelAnimationFrame(bedRaf);
    bedParams = { eps, c };
    bed = new Testbed(TESTBED_SEED, STEPS, K, { eps, c });
    bedTotal = total;
    running = true;
    bedTick++;
    const frame = () => {
      const t0 = performance.now();
      while (bed && bed.runs < bedTotal && performance.now() - t0 < 25) bed.addRun();
      if (!bed || bed.runs >= bedTotal) { running = false; bedTick++; return; }
      if (!calm) bedTick++;
      bedRaf = requestAnimationFrame(frame);
    };
    bedRaf = requestAnimationFrame(frame);
  }
  function stale() { return bed !== null && (bedParams.eps !== eps || bedParams.c !== c); }
  function paramsChanged() {
    reset();
    cancelAnimationFrame(bedRaf);
    running = false;
  }

  onMount(() => {
    reset();
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; if (reduced) stop(); };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    return () => { stop(); cancelAnimationFrame(bedRaf); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });

  // ---- styles per method: colour plus dash plus marker ----
  const STYLE: Record<MethodId, { cls: string; mark: 'square' | 'circle' | 'triangle' | 'diamond' }> = {
    greedy: { cls: 'm-greedy', mark: 'square' },
    eps: { cls: 'm-eps', mark: 'circle' },
    optimistic: { cls: 'm-opt', mark: 'triangle' },
    ucb: { cls: 'm-ucb', mark: 'diamond' },
  };
  const label = (id: MethodId) => {
    const p = view === 'many' && bed ? bedParams : { eps, c };
    return id === 'greedy' ? 'Greedy (ε = 0)' : id === 'eps' ? `ε-greedy (ε = ${fmt(p.eps, 2)})` : id === 'optimistic' ? `Optimistic (Q₁ = ${OPT_Q0}, α = ${OPT_ALPHA})` : `UCB (c = ${fmt(p.c, 1)})`;
  };
  const markPath = (m: string, x: number, y: number, r = 4.5) =>
    m === 'square' ? `M${x - r} ${y - r}h${2 * r}v${2 * r}h${-2 * r}Z`
      : m === 'circle' ? `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
      : m === 'triangle' ? `M${x} ${y - r - 1}L${x + r + 1} ${y + r}L${x - r - 1} ${y + r}Z`
      : `M${x} ${y - r - 1}L${x + r + 1} ${y}L${x} ${y + r + 1}L${x - r - 1} ${y}Z`;

  // ---- derived data for the one-bandit view ----
  const one = $derived.by(() => {
    void tick;
    if (!agents.length) return null;
    const t = agents[0].t;
    const best = argmax(q);
    const rows = agents.map((ag, i) => {
      const fav = ag.N.reduce((b, v, a) => (v > ag.N[b] ? a : b), 0);
      return { id: METHODS[i].id, ag, fav, favShare: t ? ag.N[fav] / t : 0, avg: t ? ag.sum / t : NaN, bestShare: t ? ag.optimal / t : NaN };
    });
    return { t, best, rows, qmax: q[best] };
  });
  const XMAX1 = $derived.by(() => { const t = one?.t ?? 0; return Math.min(STEPS, Math.max(50, Math.ceil(t / 50) * 50)); });
  const Y1: [number, number] = $derived.by(() => {
    const lo = Math.min(...q, 0) - 0.3;
    const hi = Math.max(...q, 1) + 0.5;
    return [Math.floor(lo * 2) / 2, Math.ceil(hi * 2) / 2];
  });
  const path1 = (id: MethodId, s: { sx: (x: number) => number; sy: (y: number) => number }) => {
    void tick;
    const h = hist[id];
    let d = '';
    for (let i = 0; i < h.length; i++) d += `${i === 0 ? 'M' : 'L'}${s.sx(i + 1).toFixed(1)} ${s.sy(Math.max(Y1[0], Math.min(Y1[1], h[i]))).toFixed(1)}`;
    return d;
  };
  const marks1 = (id: MethodId, i: number) => {
    void tick;
    const h = hist[id];
    const out: { t: number; v: number }[] = [];
    const first = 6 + i * 7;
    const gap = Math.max(30, Math.round(XMAX1 / 4));
    for (let t = first; t <= h.length; t += gap) out.push({ t, v: h[t - 1] });
    return out;
  };
  const status1 = $derived.by(() => {
    const o = one;
    if (!o) return '';
    if (o.t === 0) return `Ten machines. Press Step or +10 steps: all four agents play the same machines, each with its own luck.`;
    const g = o.rows[0];
    const e = o.rows[1];
    const u = o.rows[3];
    const gtxt = g.fav === o.best ? `Greedy has found the best machine (${o.best + 1}) and pulls it ${(g.favShare * 100).toFixed(1)}% of the time.` : `Greedy pulls machine ${g.fav + 1} (true value ${fmt(q[g.fav], 2)}) ${(g.favShare * 100).toFixed(1)}% of the time; the best machine is ${o.best + 1} (${fmt(o.qmax, 2)}), which it pulled ${g.ag.N[o.best]} times.`;
    return `After ${o.t} steps. ${gtxt} ε-greedy picked the best machine ${(e.bestShare * 100).toFixed(1)}% of the time, UCB ${(u.bestShare * 100).toFixed(1)}%.`;
  });

  // ---- derived data for the many-bandits view ----
  const many = $derived.by(() => {
    void bedTick;
    if (!bed || bed.runs === 0) return null;
    const b = bed;
    const get = (id: MethodId, kind: keyof Curves) => b.mean(id, kind);
    const series = METHODS.map((m) => ({ id: m.id, y: get(m.id, metric) }));
    const at = (id: MethodId, kind: keyof Curves, from: number, to: number) => {
      const arr = get(id, kind);
      let s = 0;
      for (let t = from; t < to; t++) s += arr[t];
      return s / (to - from);
    };
    const table = METHODS.map((m) => ({
      id: m.id,
      reward: at(m.id, 'reward', STEPS - 100, STEPS),
      optimal: at(m.id, 'optimal', STEPS - 100, STEPS),
      regret: b.mean(m.id, 'regret')[STEPS - 1],
    }));
    return { runs: b.runs, series, table, bestMean: b.bestMean() };
  });
  const YM = $derived.by(() => {
    if (metric === 'reward') return [0, 2] as [number, number];
    if (metric === 'optimal') return [0, 1] as [number, number];
    const mx = many ? Math.max(...many.series.map((s) => s.y[STEPS - 1])) : 100;
    const step = mx > 400 ? 200 : mx > 150 ? 100 : 50;
    return [0, Math.max(step, Math.ceil((mx * 1.05) / step) * step)] as [number, number];
  });
  const idxs = (() => { const o: number[] = []; for (let t = 0; t < STEPS; t++) if (t < 40 || t % 5 === 4 || t === STEPS - 1) o.push(t); return o; })();
  const pathM = (y: Float64Array, s: { sx: (x: number) => number; sy: (y: number) => number }) =>
    idxs.map((t, j) => `${j === 0 ? 'M' : 'L'}${s.sx(t + 1).toFixed(1)} ${s.sy(y[t]).toFixed(1)}`).join('');
  const marksM = (y: Float64Array, i: number) => [90 + 40 * i, 340 + 40 * i, 590 + 40 * i, 840 + 40 * i].map((t) => ({ t, v: y[t - 1] }));
  const metricName = (m: keyof Curves) => (m === 'reward' ? 'Average reward' : m === 'optimal' ? '% optimal action' : 'Cumulative regret');
  const fmtM = (m: keyof Curves, v: number) => (m === 'optimal' ? `${(v * 100).toFixed(1)}%` : fmt(v, 2));
  const statusM = $derived.by(() => {
    if (running) return `Running: ${bed?.runs ?? 0} of ${bedTotal} bandits done.`;
    if (stale()) return 'The settings changed after this run. Press a Run button to average again with the new ε and c.';
    if (!many) return 'Press a Run button to average the four agents over many random bandits.';
    return `Averages over ${many.runs} random bandits, 1000 steps each.`;
  });
</script>

<div class="widget br" role="group" aria-label="Four agents on the bandit"
  data-testid="br-root" data-view={view} data-metric={metric} data-seed={seed} data-eps={eps} data-c={c} data-t={one?.t ?? 0}
  data-runs={many?.runs ?? 0} data-running={running} data-lite={calm} data-playing={playing}>
  <div class="widget-row" role="group" aria-label="View">
    <button type="button" class="btn btn-small" class:active={view === 'one'} aria-pressed={view === 'one'} data-testid="br-view-one" onclick={() => (view = 'one')}>One bandit, step by step</button>
    <button type="button" class="btn btn-small" class:active={view === 'many'} aria-pressed={view === 'many'} data-testid="br-view-many" onclick={() => (view = 'many')}>Average over many bandits</button>
  </div>

  <div class="widget-controls two">
    <Slider label="ε of the ε-greedy agent" bind:value={eps} min={0} max={0.5} step={0.01} digits={2} oninput={(v) => { eps = v; paramsChanged(); }} />
    <Slider label="c of the UCB agent" bind:value={c} min={0} max={4} step={0.1} digits={1} oninput={(v) => { c = v; paramsChanged(); }} />
  </div>

  {#if view === 'one'}
    <div class="widget-row">
      <button type="button" class="btn btn-small btn-primary" data-testid="br-play" disabled={calm || (one?.t ?? 0) >= STEPS} onclick={toggle}>{playing ? 'Pause' : 'Play'}</button>
      <button type="button" class="btn btn-small" data-testid="br-step" disabled={(one?.t ?? 0) >= STEPS} onclick={() => { stop(); advance(1); }}>Step</button>
      <button type="button" class="btn btn-small" data-testid="br-10" disabled={(one?.t ?? 0) >= STEPS} onclick={() => { stop(); advance(10); }}>+10 steps</button>
      <button type="button" class="btn btn-small" data-testid="br-100" disabled={(one?.t ?? 0) >= STEPS} onclick={() => { stop(); advance(100); }}>+100 steps</button>
      <button type="button" class="btn btn-small" data-testid="br-reset" onclick={reset}>Reset</button>
      <button type="button" class="btn btn-small" data-testid="br-new" onclick={() => { seed = seed + 1; reset(); }}>New machines</button>
    </div>
    {#if calm}<p class="widget-hint">Lite Mode or reduced motion is on, so there is no autoplay: use Step, +10 steps and +100 steps.</p>{/if}

    <p class="widget-hint trueq" data-testid="br-q">True values (hidden from the agents):
      {#each q as v, a (a)}<span class:bestq={a === argmax(q)}>{a + 1}: {fmt(v, 2)}{a === argmax(q) ? ' (best)' : ''}</span>{#if a < K - 1}{', '}{/if}{/each}
    </p>

    <Plot x={[0, XMAX1]} y={Y1} aspect={0.62} minHeight={230} pad={{ top: 10, right: 12, bottom: 30, left: 38 }} xLabel="step" yLabel="average reward so far"
      label={`Average reward so far for four agents on one bandit. ${status1}`}>
      {#snippet children(s)}
        <line class="ref" x1={s.sx(0)} x2={s.sx(XMAX1)} y1={s.sy(one?.qmax ?? 0)} y2={s.sy(one?.qmax ?? 0)} />
        {#each METHODS as m, i (m.id)}
          <path class={`ln ${STYLE[m.id].cls}`} d={path1(m.id, s)} />
          {#each marks1(m.id, i) as p (p.t)}
            <path class={`mk ${STYLE[m.id].cls}`} d={markPath(STYLE[m.id].mark, s.sx(p.t), s.sy(Math.max(Y1[0], Math.min(Y1[1], p.v))))} />
          {/each}
        {/each}
      {/snippet}
    </Plot>
    <ul class="legend" aria-label="Legend">
      {#each METHODS as m (m.id)}
        <li><svg width="34" height="14" aria-hidden="true"><line x1="1" x2="33" y1="7" y2="7" class={`ln ${STYLE[m.id].cls}`} /><path class={`mk ${STYLE[m.id].cls}`} d={markPath(STYLE[m.id].mark, 17, 7, 4)} /></svg><span>{label(m.id)}</span></li>
      {/each}
      <li><svg width="34" height="14" aria-hidden="true"><line x1="1" x2="33" y1="7" y2="7" class="ref" /></svg><span>Value of the best machine</span></li>
    </ul>

    <p class="widget-hint cap">Share of all steps spent on each machine (outlined bar: the best one):</p>
    <ul class="bars" aria-label="Pull counts per machine">
      {#if one}
        {#each one.rows as r, i (r.id)}
          <li data-testid={`br-row-${r.id}`} data-fav={r.fav + 1} data-share={r.favShare.toFixed(3)} data-avg={Number.isFinite(r.avg) ? r.avg.toFixed(4) : ''}>
            <span class="who"><svg width="16" height="14" aria-hidden="true"><path class={`mk ${STYLE[r.id].cls}`} d={markPath(STYLE[r.id].mark, 8, 7, 4)} /></svg><b>{METHODS[i].name}</b>
              <small>avg {Number.isFinite(r.avg) ? fmt(r.avg, 2) : '–'}, best {Number.isFinite(r.bestShare) ? (r.bestShare * 100).toFixed(1) + '%' : '–'}</small></span>
            <svg viewBox={`0 0 ${K * 20} 36`} preserveAspectRatio="none" class="barsvg" aria-hidden="true">
              {#each r.ag.N as n, a (a)}
                <rect x={a * 20 + 2} width="16" y={36 - 36 * (one.t ? n / one.t : 0)} height={36 * (one.t ? n / one.t : 0)} class={`bar ${STYLE[r.id].cls}`} class:isbest={a === one.best} />
              {/each}
            </svg>
          </li>
        {/each}
        <li class="axis" aria-hidden="true"><span class="who"></span><span class="axrow">{#each Array.from({ length: K }, (_, a) => a) as a (a)}<span class:bestq={a === one.best}>{a + 1}</span>{/each}</span></li>
      {/if}
    </ul>
    <p class="status" data-testid="br-status" aria-live="polite">{status1}</p>
  {:else}
    <div class="widget-row" role="group" aria-label="Run">
      <span class="lab">Average over</span>
      {#each RUN_CHOICES as n (n)}
        <button type="button" class="btn btn-small" data-testid={`br-run-${n}`} disabled={running} onclick={() => startBed(n)}>{n} bandits</button>
      {/each}
    </div>
    <div class="widget-row" role="group" aria-label="Measure">
      {#each [['reward', 'Average reward'], ['optimal', '% optimal action'], ['regret', 'Cumulative regret']] as [id, name] (id)}
        <button type="button" class="btn btn-small" class:active={metric === id} aria-pressed={metric === id} data-testid={`br-metric-${id}`} onclick={() => (metric = id as keyof Curves)}>{name}</button>
      {/each}
    </div>
    <p class="status" data-testid="br-bedstatus" aria-live="polite">{statusM}</p>
    <Plot x={[0, STEPS]} y={YM} aspect={0.62} minHeight={230} pad={{ top: 10, right: 12, bottom: 30, left: 44 }} xLabel="step" yLabel={metricName(metric)}
      label={`${metricName(metric)} against the step, averaged over ${many?.runs ?? 0} random bandits, for four agents. ${many ? '' : 'Nothing computed yet.'}`}>
      {#snippet children(s)}
        {#if many}
          {#if metric === 'reward'}<line class="ref" x1={s.sx(0)} x2={s.sx(STEPS)} y1={s.sy(many.bestMean)} y2={s.sy(many.bestMean)} />{/if}
          {#each many.series as sr, i (sr.id)}
            <path class={`ln ${STYLE[sr.id].cls}`} d={pathM(sr.y, s)} />
            {#each marksM(sr.y, i) as p (p.t)}
              <path class={`mk ${STYLE[sr.id].cls}`} d={markPath(STYLE[sr.id].mark, s.sx(p.t), s.sy(Math.max(YM[0], Math.min(YM[1], p.v))))} />
            {/each}
          {/each}
        {/if}
      {/snippet}
    </Plot>
    <ul class="legend" aria-label="Legend">
      {#each METHODS as m (m.id)}
        <li><svg width="34" height="14" aria-hidden="true"><line x1="1" x2="33" y1="7" y2="7" class={`ln ${STYLE[m.id].cls}`} /><path class={`mk ${STYLE[m.id].cls}`} d={markPath(STYLE[m.id].mark, 17, 7, 4)} /></svg><span>{label(m.id)}</span></li>
      {/each}
      {#if metric === 'reward'}<li><svg width="34" height="14" aria-hidden="true"><line x1="1" x2="33" y1="7" y2="7" class="ref" /></svg><span>Best possible: average best value</span></li>{/if}
    </ul>
    {#if many}
      <ul class="readouts" aria-label="Numbers at the end">
        <li class="rh"><span>Last 100 steps</span><b>reward</b><b>optimal</b><b>regret at 1000</b></li>
        {#each many.table as row (row.id)}
          <li data-testid={`br-tab-${row.id}`} data-reward={row.reward.toFixed(4)} data-optimal={row.optimal.toFixed(4)} data-regret={row.regret.toFixed(3)}>
            <span>{METHODS.find((m) => m.id === row.id)?.name}</span><b>{fmt(row.reward, 2)}</b><b>{Math.round(row.optimal * 100)}%</b><b>{fmt(row.regret, 0)}</b>
          </li>
        {/each}
      </ul>
      <p class="widget-hint">Best possible average reward on these {many.runs} bandits: {fmt(many.bestMean, 2)}. With a few bandits the curves are rough, because each step is one noisy pull: more bandits give a smoother, more reliable picture.</p>
    {/if}
  {/if}
</div>

<style>
  .br { --cg: var(--c-neutral); --ce: var(--c-value); --co: var(--c-second); --cu: var(--c-good); }
  .lab { font-size: 0.88rem; font-weight: 600; align-self: center; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-primary.active { color: var(--bg); }
  .ln { fill: none; stroke-width: 2.4; }
  .m-greedy { --col: var(--cg); }
  .m-eps { --col: var(--ce); }
  .m-opt { --col: var(--co); }
  .m-ucb { --col: var(--cu); }
  .ln.m-greedy { stroke: var(--col); stroke-dasharray: 2 4; stroke-linecap: round; }
  .ln.m-eps { stroke: var(--col); }
  .ln.m-opt { stroke: var(--col); stroke-dasharray: 9 4; }
  .ln.m-ucb { stroke: var(--col); stroke-dasharray: 14 3 3 3; }
  .mk { fill: var(--col); stroke: var(--bg); stroke-width: 1; }
  .ref { stroke: var(--text-muted); stroke-width: 1.4; stroke-dasharray: 6 3; opacity: 0.8; }
  .legend { list-style: none; margin: 0.3rem 0.25rem 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.15rem 1rem; font-size: 0.86rem; }
  .legend li { display: flex; align-items: center; gap: 0.4rem; }
  .legend svg { flex: none; }

  .bestq { font-weight: 800; color: var(--text); text-decoration: underline; }
  .cap { margin-top: 0.7rem; }
  .bars { list-style: none; margin: 0.2rem 0 0; padding: 0; display: grid; gap: 0.25rem; }
  .bars li { display: grid; grid-template-columns: 7.6rem 1fr; gap: 0.4rem; align-items: center; }
  .who { display: grid; grid-template-columns: auto 1fr; gap: 0 0.3rem; font-size: 0.85rem; align-items: center; min-width: 0; }
  .who small { grid-column: 1 / -1; font-size: 0.74rem; color: var(--text-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
  .barsvg { width: 100%; height: 36px; display: block; border-bottom: 1px solid var(--c-grid); }
  .bar { fill: var(--col); opacity: 0.75; }
  .bar.isbest { stroke: var(--text); stroke-width: 1.6; vector-effect: non-scaling-stroke; opacity: 1; }
  .axis .axrow { display: grid; grid-template-columns: repeat(10, 1fr); text-align: center; font-size: 0.78rem; color: var(--text-muted); }
  .readouts { list-style: none; margin: 0.6rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.88rem; }
  .readouts li { display: grid; grid-template-columns: 1fr 3.4rem 3.6rem 4.6rem; gap: 0.3rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts li.rh { font-size: 0.74rem; color: var(--text-muted); }
  .readouts b { font-variant-numeric: tabular-nums; text-align: right; }
  .status { margin: 0.6rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; min-height: 1.4em; }
</style>
