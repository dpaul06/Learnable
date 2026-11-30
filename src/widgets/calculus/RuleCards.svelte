<script lang="ts">
  // P1.C2: rule cards. Pick a rule and its ingredients and a point x. The card fills the rule in with numbers, and a central
  // finite difference of the combined function (computed without the rule) checks it. A toggle shows a common mistake and how far it is off.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { clamp } from '../kit/math';
  import { MENU, EXP_BASES, LOG_BASES, POWERS, RULE_NAMES, RULE_TEXT, MISTAKE_TEXT, evaluate, agreement, type RuleKey, type Spec } from './rules';
  import { g, sci } from './numfmt';

  let { initial = 'product' }: { initial?: RuleKey } = $props();

  const RULES = Object.keys(RULE_NAMES) as RuleKey[];
  let rule = $state<RuleKey>(initial);
  let n = $state(3);
  let a = $state('2');
  let b = $state('2');
  let f = $state('sq');
  let gg = $state('exp');
  let sign = $state<1 | -1>(1);
  let x = $state(1);
  let mistake = $state(false);

  const spec = $derived<Spec>({ rule, n, a, b, f, gg, sign });
  const R = $derived(evaluate(spec, x));
  const ok = $derived(R.state === 'ok');

  const sgn = (v: number) => g(v, 7);
  const minus = (v: number) => String(v).replace('-', '−');

  // ---- the verdict ----
  const tol = $derived(1e-6 * Math.max(1, Math.abs(R.exact)));
  const ruleAgrees = $derived(ok && R.diff <= tol);
  const wrongDiff = $derived(ok ? Math.abs(R.wrong - R.fd) : NaN);
  const wrongTol = $derived(ok ? 1e-6 * Math.max(1, Math.abs(R.fd)) : NaN);
  const wrongSame = $derived(ok && wrongDiff <= wrongTol);
  const wrongUndefined = $derived(ok && !Number.isFinite(R.wrong));

  const verdict = $derived.by(() => {
    if (!ok) return { id: R.state, cls: R.state === 'nodiff' ? 'bad' : 'warn', text: R.message };
    if (mistake) {
      if (wrongUndefined) return { id: 'mistake-undefined', cls: 'bad', text: `The mistaken formula does not even give a number here (it divides by 0), while the finite difference gives ${sgn(R.fd)}.` };
      if (wrongSame && rule === 'ln') return { id: 'mistake-same', cls: 'warn', text: `For base e, ln e = 1, so the mistaken formula 1 / x is the same as the rule (${sgn(R.wrong)}). It only becomes a mistake for another base: try base 2 or 10.` };
      if (wrongSame && rule === 'power' && n === 0) return { id: 'mistake-same', cls: 'warn', text: `For n = 0 the derivative is 0 everywhere, so this slip happens to give the right answer (${sgn(R.wrong)}). Try another n.` };
      if (wrongSame) return { id: 'mistake-same', cls: 'warn', text: `Here the mistaken formula happens to give the same number as the finite difference (${sgn(R.wrong)}). That is a coincidence of these ingredients, not a reason to trust it: change x or the functions and it breaks.` };
      const rel = Math.abs(R.fd) > 1e-9 ? ` (${g((wrongDiff / Math.abs(R.fd)) * 100, 3)}% of the true slope)` : '';
      return { id: 'mistake-off', cls: 'bad', text: `The mistaken formula gives ${sgn(R.wrong)} but the finite difference says ${sgn(R.fd)}: off by ${g(wrongDiff, 4)}${rel}. The rule gives ${sgn(R.exact)}.` };
    }
    if (ruleAgrees) return { id: 'ok', cls: 'good', text: `The rule and the finite difference agree to ${agreement(R.exact, R.fd)}. The finite difference never used the rule, so the rule passes this check.` };
    return { id: 'mismatch', cls: 'bad', text: `The rule gives ${sgn(R.exact)} but the finite difference gives ${sgn(R.fd)}.` };
  });

  // ---- the picture: the combined function, the tangent of slope (rule), and the mistaken slope ----
  const m = $derived(ok ? R.exact : 1);
  const w = $derived(clamp(2.2 / Math.max(Math.abs(m), 1), 0.002, 2.2));
  const samples = $derived.by(() => {
    const out: { t: number; v: number }[] = [];
    for (let i = 0; i <= 160; i++) { const t = x - w + (2 * w * i) / 160; out.push({ t, v: R.F(t) }); }
    return out;
  });
  const cy = $derived.by(() => {
    if (ok) return R.F(x);
    const vs = samples.map((s) => s.v).filter((v) => Number.isFinite(v));
    return vs.length ? clamp(vs.reduce((p, q) => p + q, 0) / vs.length, -1e6, 1e6) : 0;
  });
  const ry = $derived(ok ? 2.2 : 3);
  const xr = $derived<[number, number]>([x - w, x + w]);
  const yr = $derived<[number, number]>([cy - ry, cy + ry]);
  const pieces = $derived.by(() => {
    const out: { t: number; v: number }[][] = [[]];
    let prev: number | null = null;
    for (const s of samples) {
      const bad = !Number.isFinite(s.v) || (prev !== null && Math.abs(s.v - prev) > 20 * ry);
      if (bad) { if (out[out.length - 1].length) out.push([]); prev = Number.isFinite(s.v) ? s.v : null; if (!Number.isFinite(s.v)) continue; }
      out[out.length - 1].push(s);
      prev = s.v;
    }
    return out.filter((p) => p.length > 1);
  });
  const fmtLine = (v: number) => (w < 0.05 ? v.toFixed(5) : v.toFixed(3));

  const plotLabel = $derived(ok
    ? `Graph of ${R.title} near x = ${g(x)}. The orange line has the slope the rule gives, ${sgn(R.exact)}${mistake ? `; the red dashed line has the slope of the mistaken formula, ${sgn(R.wrong)}` : ''}.`
    : `Graph of ${R.title} near x = ${g(x)}. ${R.message}`);

  const needsN = $derived(rule === 'power');
  function pick(r: RuleKey) { rule = r; mistake = false; }
</script>

<div class="widget rc-widget" data-rule={rule} data-status={verdict.id} data-x={String(x)} data-mistake={String(mistake)}>
  <p class="widget-title">Rule cards: a rule, its numbers, and a check</p>

  <div class="widget-row rc-rules" role="group" aria-label="Rule">
    {#each RULES as r (r)}
      <button type="button" class="btn btn-small" class:active={rule === r} aria-pressed={rule === r}
        data-testid={`rc-rule-${r}`} onclick={() => pick(r)}>{RULE_NAMES[r]}</button>
    {/each}
  </div>

  <div class="rc-ingredients">
    {#if rule === 'power'}
      <div class="widget-row" role="group" aria-label="Exponent n">
        <span class="rc-lab">n =</span>
        {#each POWERS as p (p)}
          <button type="button" class="btn btn-small" class:active={n === p} aria-pressed={n === p}
            data-testid={`rc-n-${p}`} onclick={() => (n = p)}>{minus(p)}</button>
        {/each}
      </div>
    {:else if rule === 'exp'}
      <div class="widget-row" role="group" aria-label="Base a">
        <span class="rc-lab">base a =</span>
        {#each EXP_BASES as p (p.key)}
          <button type="button" class="btn btn-small" class:active={a === p.key} aria-pressed={a === p.key}
            data-testid={`rc-a-${p.key}`} onclick={() => (a = p.key)}>{p.label}</button>
        {/each}
      </div>
    {:else if rule === 'ln'}
      <div class="widget-row" role="group" aria-label="Base b">
        <span class="rc-lab">base b =</span>
        {#each LOG_BASES as p (p.key)}
          <button type="button" class="btn btn-small" class:active={b === p.key} aria-pressed={b === p.key}
            data-testid={`rc-b-${p.key}`} onclick={() => (b = p.key)}>{p.label}</button>
        {/each}
      </div>
    {:else}
      <div class="widget-row rc-pair">
        <label class="rc-sel">f(x) = <select bind:value={f} data-testid="rc-f" aria-label="Function f">{#each MENU as m (m.key)}<option value={m.key}>{m.name}</option>{/each}</select></label>
        {#if rule === 'sum'}
          <span class="rc-sign" role="group" aria-label="Plus or minus">
            <button type="button" class="btn btn-small" class:active={sign === 1} aria-pressed={sign === 1} data-testid="rc-plus" onclick={() => (sign = 1)}>+</button>
            <button type="button" class="btn btn-small" class:active={sign === -1} aria-pressed={sign === -1} data-testid="rc-minus" onclick={() => (sign = -1)}>−</button>
          </span>
        {/if}
        <label class="rc-sel">g(x) = <select bind:value={gg} data-testid="rc-g" aria-label="Function g">{#each MENU as m (m.key)}<option value={m.key}>{m.name}</option>{/each}</select></label>
      </div>
    {/if}
  </div>

  <div class="widget-controls">
    <Slider label="Point x" bind:value={x} min={-3} max={3} step={0.05} digits={2} oninput={(v) => (x = +v.toFixed(2))} />
  </div>

  <div class="rc-plot">
    <Plot x={xr} y={yr} aspect={0.7} minHeight={200} maxHeight={300} pad={{ top: 10, right: 12, bottom: 28, left: 46 }} label={plotLabel}>
      {#snippet children(s)}
        {#each pieces as pts, i (i)}
          <polyline class="curve" data-testid="rc-curve" points={pts.map((q) => `${s.sx(q.t)},${s.sy(q.v)}`).join(' ')} />
        {/each}
        {#if ok}
          <line class="tangent" data-testid="rc-tangent" x1={s.sx(x - w)} y1={s.sy(R.F(x) - m * w)} x2={s.sx(x + w)} y2={s.sy(R.F(x) + m * w)} />
          {#if mistake && Number.isFinite(R.wrong)}
            <line class="wrongline" data-testid="rc-wrong-line" x1={s.sx(x - w)} y1={s.sy(R.F(x) - R.wrong * w)} x2={s.sx(x + w)} y2={s.sy(R.F(x) + R.wrong * w)} />
          {/if}
          <circle class="dot" cx={s.sx(x)} cy={s.sy(R.F(x))} r="6.5" />
        {:else}
          <line class="nox" x1={s.sx(x)} x2={s.sx(x)} y1={s.box.top} y2={s.box.bottom} />
        {/if}
      {/snippet}
    </Plot>
  </div>
  <p class="rc-legend">
    <span class="c-text">dark curve: {R.title}</span> ·
    {#if ok}<span class="c-grad">orange: tangent with the slope the rule gives</span> ·{/if}
    {#if mistake}· <span class="c-bad">red dashed: slope from the mistaken formula</span>{/if}
    · view: x from {fmtLine(x - w)} to {fmtLine(x + w)}
  </p>

  <div class="rc-cards">
    <div class="card" data-testid="rc-card-rule"><b>The rule.</b> <span class="mono">{RULE_TEXT[rule]}</span>{#if rule === 'sum'} <span class="muted">(the same for + and −)</span>{/if}</div>
    <div class="card" data-testid="rc-card-numbers">
      <b>With your numbers</b>{#if ok}{' '}(differentiating <span class="mono">{R.title}</span> at x = {g(x)}){/if}.
      {#if ok}
        {#each R.lines as ln, i (i)}<div class="mono ln" class:last={i === R.lines.length - 1}>{ln}</div>{/each}
      {:else}
        <div class="mono ln">no number at x = {g(x)}: see the message below.</div>
      {/if}
    </div>
    <div class="card" data-testid="rc-card-check">
      <b>Check without the rule</b> (central difference of {ok ? R.title : 'the function'}, step h = {ok ? g(R.h, 3) : '—'}).
      {#if ok}
        <div class="mono ln c-grad" data-testid="rc-exact">rule: <b>{sgn(R.exact)}</b></div>
        <div class="mono ln c-second" data-testid="rc-fd">finite difference (f(x + h) − f(x − h)) / (2h): <b>{sgn(R.fd)}</b></div>
        <div class="mono ln" data-testid="rc-diff">difference: <b>{sci(R.diff, 2)}</b></div>
      {/if}
    </div>
  </div>

  <div class="widget-row">
    <button type="button" class="btn btn-small" class:active={mistake} aria-pressed={mistake} data-testid="rc-mistake" onclick={() => (mistake = !mistake)}>
      {mistake ? 'Hide the common mistake' : 'Show a common mistake'}
    </button>
  </div>
  {#if mistake}
    <div class="card bad-card" data-testid="rc-card-mistake">
      <b>The mistake:</b> <span class="mono">{MISTAKE_TEXT[rule]}</span>
      {#if ok}<div class="mono ln c-bad" data-testid="rc-wrong">gives <b>{Number.isFinite(R.wrong) ? sgn(R.wrong) : 'no value'}</b>, finite difference <b>{sgn(R.fd)}</b></div>{/if}
    </div>
  {/if}

  <p class={`status ${verdict.cls}`} data-testid="rc-status" data-state={verdict.id} aria-live="polite">{verdict.text}</p>
  <p class="widget-hint">The finite difference is a central difference of the whole function, computed directly from its values with a small step (about 0.00001, kept inside the domain). It does not use any rule. The graph is zoomed so the tangent has a moderate slope; the tangent is the line through the point with the slope the rule gives, so a correct slope makes it hug the curve.</p>
</div>

<style>
  .rc-rules .active, .rc-ingredients .active, .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .rc-ingredients { margin-top: 0.1rem; }
  .rc-lab { font-weight: 600; font-size: 0.9rem; }
  .rc-pair { gap: 0.5rem 0.75rem; }
  .rc-sel { display: inline-flex; align-items: center; gap: 0.4rem; font-weight: 600; font-size: 0.9rem; }
  .rc-sel select { min-height: 36px; font: inherit; padding: 0.2rem 0.4rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); color: var(--text); }
  .rc-sign { display: inline-flex; gap: 0.3rem; }
  .rc-plot { margin-top: 0.6rem; }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .tangent { stroke: var(--c-grad); stroke-width: 5; opacity: 0.6; stroke-linecap: round; }
  .wrongline { stroke: var(--c-bad); stroke-width: 2.5; stroke-dasharray: 7 5; }
  .dot { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; }
  .nox { stroke: var(--c-bad); stroke-width: 1.5; stroke-dasharray: 3 4; }
  .rc-legend { font-size: 0.85rem; margin: 0.3rem 0.25rem 0; color: var(--text-muted); }
  .rc-cards { display: grid; gap: 0.5rem; margin-top: 0.6rem; }
  .card { padding: 0.5rem 0.75rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg); font-size: 0.92rem; }
  .bad-card { border-color: var(--c-bad); margin-top: 0.5rem; }
  .mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  .ln { font-size: 0.85rem; line-height: 1.55; overflow-wrap: anywhere; }
  .ln.last { font-weight: 600; }
  .muted { color: var(--text-muted); }
  .card span.mono { overflow-wrap: anywhere; }
</style>
