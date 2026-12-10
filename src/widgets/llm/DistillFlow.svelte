<script lang="ts">
  // P10.F2: teacher -> soft targets at temperature T -> student, with the hard-label path and the combined loss.
  // Real data: three next-token positions of Pride and Prejudice, SmolLM2-360M-Instruct (teacher) and SmolLM2-135M-Instruct
  // (student, a separately trained model, not a distilled one). Everything is precomputed over the whole vocabulary.
  import data from './distillData.json';
  import { distillShow, distillRow, distillLosses, ALPHAS } from './distillFns';

  const positions = data.positions;
  let pos = $state(1);
  let tIdx = $state(data.grid.indexOf(1));
  let aIdx = $state(2);

  const P = $derived(positions[pos]);
  const R = $derived(distillRow(P, tIdx));
  const T = $derived(data.grid[tIdx]);
  const alpha = $derived(ALPHAS[aIdx]);
  const L = $derived(distillLosses(P, tIdx, alpha));
  const maxH = Math.log(data.vocab);
  const labels = ['Confident', 'Some doubt', 'Open'];
  const ctx = $derived(P.context.replace(/\n+/g, ' ').trim());
  const f = (x: number, d = 3) => x.toFixed(d);
  const pc = (x: number) => (x >= 0.9995 ? '1.000' : x < 0.0005 && x > 0 ? '<0.001' : x.toFixed(3));
</script>

<div class="df" data-testid="df-root">
  <div class="df-row" role="group" aria-label="Position in the text">
    {#each positions as p, i (p.label)}
      <button type="button" class="df-pill" aria-pressed={pos === i} data-testid={`df-pos-${i}`} onclick={() => (pos = i)}>{labels[i]}</button>
    {/each}
  </div>
  <p class="df-ctx" data-testid="df-ctx">
    <span class="df-q">…{ctx}</span> <span class="df-next">next token in the book:</span> <strong data-testid="df-actual">{distillShow(P.actual)}</strong>
  </p>

  <div class="df-sl">
    <label for="df-t"><span>Temperature <em>T</em></span><output for="df-t" data-testid="df-t">{T}</output></label>
    <input id="df-t" type="range" min="0" max={data.grid.length - 1} step="1" bind:value={tIdx} data-testid="df-t-slider" aria-valuetext={`temperature ${T}`} />
  </div>
  <div class="df-sl">
    <label for="df-a"><span>Weight of the soft loss α</span><output for="df-a" data-testid="df-alpha">{alpha}</output></label>
    <input id="df-a" type="range" min="0" max={ALPHAS.length - 1} step="1" bind:value={aIdx} data-testid="df-a-slider" aria-valuetext={`alpha ${alpha}`} />
  </div>

  <svg class="df-svg" viewBox="0 0 320 150" role="img" aria-label="Diagram. The teacher's scores are divided by T and turned into soft targets. The student's scores go through the same step. The two distributions give the soft loss, multiplied by T squared. The true token and the student's probabilities at temperature 1 give the hard loss. The two losses are mixed with the weight alpha.">
    <defs>
      <marker id="df-arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L8 4 L0 8 Z" class="df-head" /></marker>
    </defs>
    <rect x="1" y="8" width="76" height="38" rx="6" class="df-box df-teacher" />
    <text x="39" y="25" text-anchor="middle" class="df-t1">Teacher</text>
    <text x="39" y="38" text-anchor="middle" class="df-t2">360M</text>
    <line x1="78" y1="27" x2="102" y2="27" class="df-line" marker-end="url(#df-arr)" />
    <text x="90" y="21" text-anchor="middle" class="df-t3">÷T</text>
    <rect x="104" y="8" width="78" height="38" rx="6" class="df-box df-teacher" />
    <text x="143" y="24" text-anchor="middle" class="df-t1">p<tspan class="df-sub" dy="3">T</tspan></text>
    <text x="143" y="39" text-anchor="middle" class="df-t2" data-testid="df-d-h">H = {f(R.entropy, 2)}</text>

    <rect x="1" y="62" width="76" height="38" rx="6" class="df-box df-student" />
    <text x="39" y="79" text-anchor="middle" class="df-t1">Student</text>
    <text x="39" y="92" text-anchor="middle" class="df-t2">135M</text>
    <line x1="78" y1="81" x2="102" y2="81" class="df-line" marker-end="url(#df-arr)" />
    <text x="90" y="75" text-anchor="middle" class="df-t3">÷T</text>
    <rect x="104" y="62" width="78" height="38" rx="6" class="df-box df-student" />
    <text x="143" y="78" text-anchor="middle" class="df-t1">q<tspan class="df-sub" dy="3">T</tspan></text>
    <text x="143" y="93" text-anchor="middle" class="df-t2">H = {f(R.student_entropy, 2)}</text>

    <rect x="1" y="116" width="76" height="30" rx="6" class="df-box df-label" />
    <text x="39" y="130" text-anchor="middle" class="df-t1">true token</text>
    <text x="39" y="141" text-anchor="middle" class="df-t2">one-hot</text>

    <rect x="212" y="12" width="106" height="52" rx="6" class="df-box df-loss" />
    <text x="265" y="28" text-anchor="middle" class="df-t1">soft loss</text>
    <text x="265" y="42" text-anchor="middle" class="df-t2">T² · KL(p‖q)</text>
    <text x="265" y="57" text-anchor="middle" class="df-t1" data-testid="df-d-soft">{f(L.soft, 3)}</text>
    <line x1="183" y1="27" x2="210" y2="30" class="df-line" marker-end="url(#df-arr)" />
    <line x1="183" y1="81" x2="210" y2="52" class="df-line" marker-end="url(#df-arr)" />

    <rect x="212" y="96" width="106" height="50" rx="6" class="df-box df-loss" />
    <text x="265" y="111" text-anchor="middle" class="df-t1">hard loss</text>
    <text x="265" y="124" text-anchor="middle" class="df-t2">−ln q(true), T = 1</text>
    <text x="265" y="139" text-anchor="middle" class="df-t1" data-testid="df-d-hard">{f(L.hard, 3)}</text>
    <path d="M39 100 V106 H210" class="df-line df-fill-none" marker-end="url(#df-arr)" />
    <path d="M78 131 H210" class="df-line df-fill-none" marker-end="url(#df-arr)" />
    <text x="84" y="118" class="df-t3">student at T = 1</text>
  </svg>

  <div class="df-bars" data-testid="df-bars" role="list" aria-label="Probability of each token, teacher in blue and student in pink">
    <div class="df-key"><span><i class="df-sw df-swt"></i>teacher</span><span><i class="df-sw df-sws"></i>student</span><span class="df-keyn">T = {T}; numbers: teacher, student</span></div>
    {#each P.tokens as tk, i (i)}
      <div class="df-brow" role="listitem" data-testid={`df-row-${i}`}>
        <span class="df-tok">{distillShow(tk)}{#if i === P.actual_in_top}<b class="df-chk" title="the token that the book has"> ✓</b>{/if}</span>
        <span class="df-tracks">
          <span class="df-bar df-bt" style={`width:${(R.p[i] * 100).toFixed(2)}%`}></span>
          <span class="df-bar df-bs" style={`width:${(R.q[i] * 100).toFixed(2)}%`}></span>
        </span>
        <span class="df-nums">{pc(R.p[i])} {pc(R.q[i])}</span>
      </div>
    {/each}
    <div class="df-brow" role="listitem" data-testid="df-row-rest">
      <span class="df-tok">all other tokens</span>
      <span class="df-tracks">
        <span class="df-bar df-bt" style={`width:${(R.p_rest * 100).toFixed(2)}%`}></span>
        <span class="df-bar df-bs" style={`width:${(R.q_rest * 100).toFixed(2)}%`}></span>
      </span>
      <span class="df-nums" data-testid="df-rest-nums">{pc(R.p_rest)} {pc(R.q_rest)}</span>
    </div>
  </div>
  <p class="df-cap">The ten bars are the teacher’s ten likeliest tokens (a dot stands for a space, ↵ for a new line). A ✓ marks the token the book has.</p>

  <dl class="df-read">
    <div><dt>Teacher entropy at <em>T</em></dt><dd data-testid="df-entropy">{f(R.entropy, 2)} of at most {f(maxH, 2)} nats</dd></div>
    <div><dt>Teacher’s likeliest token</dt><dd data-testid="df-top1">{f(R.p[0], 3)}</dd></div>
    <div><dt>KL(p<sub>T</sub>‖q<sub>T</sub>), whole vocabulary</dt><dd data-testid="df-kl">{f(R.kl, 3)}</dd></div>
    <div><dt>Soft loss <em>T</em>² · KL</dt><dd data-testid="df-soft">{f(L.soft, 3)}</dd></div>
    <div><dt>Hard loss</dt><dd data-testid="df-hard">{f(L.hard, 3)}</dd></div>
    <div class="df-total"><dt>Combined: α · soft + (1 − α) · hard</dt><dd data-testid="df-total">{f(L.total, 3)}</dd></div>
  </dl>
</div>

<style>
  .df { max-width: 34rem; margin-inline: auto; display: grid; gap: 0.45rem; min-width: 0; }
  .df button:focus-visible, .df input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .df-row { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .df-pill { min-height: 44px; padding: 0.2rem 0.7rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elevated, var(--bg)); border: 1px solid var(--border); border-radius: 999px; cursor: pointer; }
  .df-pill[aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .df-ctx { margin: 0; font-size: 0.86rem; line-height: 1.4; overflow-wrap: anywhere; }
  .df-q { font-style: italic; }
  .df-next { color: var(--text-muted); }
  .df-sl { display: grid; gap: 0.1rem; }
  .df-sl label { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.88rem; font-weight: 600; }
  .df-sl output { font-family: var(--font-mono); color: var(--accent); }
  .df-sl input { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); touch-action: pan-y; }
  .df-svg { width: 100%; height: auto; }
  .df-box { stroke-width: 1.2; fill: var(--bg-elevated, var(--bg)); stroke: var(--border); }
  .df-teacher { fill: color-mix(in srgb, var(--c-value) 16%, var(--bg)); stroke: var(--c-value); }
  .df-student { fill: color-mix(in srgb, var(--c-second) 16%, var(--bg)); stroke: var(--c-second); }
  .df-label { stroke: var(--c-neutral); }
  .df-loss { stroke: var(--text-muted); }
  .df-t1 { font-size: 11px; font-weight: 700; fill: var(--text); }
  .df-t2 { font-size: 9.5px; fill: var(--text); }
  .df-t3 { font-size: 9px; fill: var(--text-muted); }
  .df-sub { font-size: 8px; }
  .df-line { stroke: var(--text-muted); stroke-width: 1.4; }
  .df-fill-none { fill: none; }
  .df-head { fill: var(--text-muted); }
  .df-bars { display: grid; gap: 0.1rem; }
  .df-key { display: flex; flex-wrap: wrap; gap: 0.2rem 0.9rem; font-size: 0.78rem; align-items: center; }
  .df-keyn { color: var(--text-muted); }
  .df-sw { display: inline-block; width: 14px; height: 8px; border-radius: 2px; margin-right: 0.3rem; }
  .df-swt { background: var(--c-value); }
  .df-sws { background: var(--c-second); }
  .df-brow { display: grid; grid-template-columns: 6.3rem minmax(0, 1fr) 5.8rem; gap: 0.4rem; align-items: center; font-size: 0.8rem; }
  .df-tok { font-family: var(--font-mono); overflow-wrap: anywhere; line-height: 1.15; }
  .df-chk { color: var(--c-good); }
  .df-tracks { display: grid; gap: 2px; min-width: 0; }
  .df-bar { display: block; height: 7px; border-radius: 2px; min-width: 1px; }
  .df-bt { background: var(--c-value); }
  .df-bs { background: var(--c-second); }
  .df-nums { font-family: var(--font-mono); font-size: 0.68rem; text-align: right; line-height: 1.2; white-space: nowrap; }
  .df-cap { margin: 0; font-size: 0.78rem; color: var(--text-muted); }
  .df-read { margin: 0; display: grid; gap: 0.15rem; font-size: 0.85rem; }
  .df-read div { display: flex; justify-content: space-between; gap: 0.6rem; border-bottom: 1px dotted var(--border); padding: 0.1rem 0; }
  .df-read dt { color: var(--text-muted); min-width: 0; }
  .df-read dd { margin: 0; font-family: var(--font-mono); font-weight: 600; text-align: right; min-width: 0; }
  .df-total dt { color: var(--text); font-weight: 600; }
</style>
