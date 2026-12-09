<script lang="ts">
  // P10.E1 signature visual: a prompt playground with PRE-COMPUTED outputs. Nothing runs in the browser.
  // Every output is the real greedy output of SmolLM2-360M-Instruct for the exact prompt shown (data built offline).
  import data from './promptPlaygroundData.json';
  import {
    TASK_INFO, ORDER_NOTE, REASON_OPTIONS, PLAIN, keyOf, count, wilson, pct,
    type TaskId, type Task, type Setting
  } from './promptPlaygroundFns';

  const tasks = data.tasks as unknown as Record<TaskId, Task>;
  let task = $state<TaskId>('sent');
  let st = $state<Setting>({ ...PLAIN });
  let idx = $state(0);

  const info = $derived(TASK_INFO.find((t) => t.id === task)!);
  const T = $derived(tasks[task]);
  const key = $derived(keyOf(task, st));
  const cfg = $derived(T.configs[key]);
  const n = $derived(T.items.length);
  const right = $derived(count(cfg.k));
  const ci = $derived(wilson(right, n));
  const valid = $derived(cfg.v ? count(cfg.v) : -1);
  const plain = $derived(T.configs[keyOf(task, PLAIN)]);
  const plainRight = $derived(count(plain.k));
  const all = $derived(Object.values(T.configs).map((c) => count(c.k)));
  const lo = $derived(Math.min(...all));
  const hi = $derived(Math.max(...all));
  const nAll = $derived(all.length);

  function pickTask(t: TaskId) {
    task = t;
    st = { ...PLAIN };
    idx = 0;
  }
  function set(patch: Partial<Setting>) {
    const next = { ...st, ...patch };
    if (task === 'math' && next.ex === '0' && next.reason === 'steps') next.reason = 'phrase';
    st = next;
  }
  const promptSegs = $derived(
    cfg.s.map(([kind, text]) => [kind, text.replace('{ITEM}', T.items[idx])] as [string, string])
  );
  const kindLabel: Record<string, string> = { ins: 'Instruction', fmt: 'Format request', ex: 'Example', q: 'Your input' };
  function label(kind: string, i: number): string {
    if (kind !== 'ex') return kindLabel[kind];
    return `Example ${cfg.s.slice(0, i + 1).filter((s) => s[0] === 'ex').length}`;
  }
  const out = $derived(cfg.o[idx]);
  const ok = $derived(cfg.k[idx] === '1');
  const constrainedNote = $derived(
    task === 'sent'
      ? 'Allowed by the mask: only the words positive or negative (with or without a leading space), then the end token.'
      : 'Allowed by the mask: only text that fits {"name": "letters, spaces or hyphens", "age": digits}, then the end token.'
  );
  const summary = $derived(
    `${info.name}. ${right} of ${n} test items correct, ${pct(right / n)}.` +
      (valid >= 0 ? ` ${valid} of ${n} outputs were valid JSON.` : '')
  );
</script>

<div class="widget pp" data-testid="pp-root" data-task={task} data-key={key} data-right={right} data-n={n} data-valid={valid} data-idx={idx}>
  <p class="widget-title">Prompt playground: the same model, different prompts</p>
  <p class="sim" data-testid="pp-note"><b>Pre-computed.</b> Nothing runs here: real greedy outputs of SmolLM2-360M-Instruct, which also received its default system message (not shown).</p>

  <div class="widget-row" role="group" aria-label="Task">
    {#each TASK_INFO as t (t.id)}
      <button type="button" class="btn btn-small" class:active={task === t.id} aria-pressed={task === t.id} data-testid={`pp-task-${t.id}`} onclick={() => pickTask(t.id)}>{t.name}</button>
    {/each}
  </div>

  <div class="ctl" role="group" aria-label="Instruction">
    <span class="lab">Instruction</span>
    <button type="button" class="btn btn-small" class:active={st.instr === 0} aria-pressed={st.instr === 0} data-testid="pp-instr-0" onclick={() => set({ instr: 0 })}>Off</button>
    <button type="button" class="btn btn-small" class:active={st.instr === 1} aria-pressed={st.instr === 1} data-testid="pp-instr-1" onclick={() => set({ instr: 1 })}>On</button>
  </div>
  <div class="ctl" role="group" aria-label="Examples in the prompt">
    <span class="lab">Examples</span>
    {#each info.exOptions as o (o.id)}
      <button type="button" class="btn btn-small" class:active={st.ex === o.id} aria-pressed={st.ex === o.id} data-testid={`pp-ex-${o.id}`} onclick={() => set({ ex: o.id })}>{o.label}</button>
    {/each}
  </div>
  {#if ORDER_NOTE[st.ex] && task === 'sent'}<p class="hint" data-testid="pp-order-note">{ORDER_NOTE[st.ex]}</p>{/if}
  {#if info.hasReason}
    <div class="ctl" role="group" aria-label="Reasoning">
      <span class="lab">Reasoning</span>
      {#each REASON_OPTIONS as o (o.id)}
        <button type="button" class="btn btn-small" class:active={st.reason === o.id} aria-pressed={st.reason === o.id} disabled={o.id === 'steps' && st.ex === '0'} data-testid={`pp-reason-${o.id}`} onclick={() => set({ reason: o.id })}>{o.label}</button>
      {/each}
    </div>
  {/if}
  {#if info.hasFmt}
    <div class="ctl" role="group" aria-label="Format request">
      <span class="lab">Format request</span>
      <button type="button" class="btn btn-small" class:active={st.fmt === 0} aria-pressed={st.fmt === 0} data-testid="pp-fmt-0" onclick={() => set({ fmt: 0 })}>Off</button>
      <button type="button" class="btn btn-small" class:active={st.fmt === 1} aria-pressed={st.fmt === 1} data-testid="pp-fmt-1" onclick={() => set({ fmt: 1 })}>On</button>
    </div>
  {/if}
  {#if info.hasCon}
    <div class="ctl" role="group" aria-label="Constrained decoding">
      <span class="lab">Constrained decoding</span>
      <button type="button" class="btn btn-small" class:active={st.con === 0} aria-pressed={st.con === 0} data-testid="pp-con-0" onclick={() => set({ con: 0 })}>Off</button>
      <button type="button" class="btn btn-small" class:active={st.con === 1} aria-pressed={st.con === 1} data-testid="pp-con-1" onclick={() => set({ con: 1 })}>On</button>
    </div>
  {/if}

  <table class="readout" data-testid="pp-table">
    <thead><tr><th scope="col">Over {n} fixed test items</th><th scope="col">Result</th></tr></thead>
    <tbody>
      <tr><th scope="row">This setting: correct</th><td class="num" data-testid="pp-score">{right} of {n} ({pct(right / n)})</td></tr>
      {#if valid >= 0}<tr><th scope="row">Output is valid JSON</th><td class="num" data-testid="pp-valid">{valid} of {n} ({pct(valid / n)})</td></tr>{/if}
      <tr><th scope="row">95% range for this score</th><td class="num" data-testid="pp-ci">{pct(ci[0])} to {pct(ci[1])}</td></tr>
      <tr><th scope="row">Plain prompt (everything off)</th><td class="num" data-testid="pp-plain">{plainRight} of {n} ({pct(plainRight / n)})</td></tr>
      <tr><th scope="row">All {nAll} settings of this task</th><td class="num" data-testid="pp-range">{pct(lo / n)} to {pct(hi / n)}</td></tr>
    </tbody>
  </table>

  <p class="lab2" id="pp-items-label">Test items: ✓ right, ✗ wrong. Choose one.</p>
  <div class="strip" role="group" aria-labelledby="pp-items-label" data-testid="pp-strip">
    {#each T.items as _, i (i)}
      <button type="button" class="chip" class:sel={i === idx} class:good={cfg.k[i] === '1'} class:bad={cfg.k[i] !== '1'} aria-pressed={i === idx} aria-label={`Item ${i + 1}: ${cfg.k[i] === '1' ? 'correct' : 'wrong'}`} data-testid={`pp-chip-${i}`} onclick={() => (idx = i)}>{i + 1}{cfg.k[i] === '1' ? '✓' : '✗'}</button>
    {/each}
  </div>

  <p class="lab2">User message for item {idx + 1} of {n} (the chat template wraps it)</p>
  <div class="prompt" data-testid="pp-prompt" tabindex="0" role="region" aria-label="Prompt text">
    {#each promptSegs as [kind, text], i (i)}
      <div class={`seg ${kind}`}><span class="tag">{label(kind, i)}</span><pre>{text}</pre></div>
    {/each}
  </div>

  <p class="lab2">Model output{st.con ? ' (decoded under the mask)' : ''}: <b class={ok ? 'good' : 'bad'} data-testid="pp-verdict">{ok ? '✓ correct' : '✗ wrong'}</b></p>
  <div class="outbox" data-testid="pp-output" tabindex="0" role="region" aria-label="Model output"><pre>{out === '' ? '(empty)' : out}</pre></div>
  <p class="gold">Expected: <code data-testid="pp-gold">{T.gold[idx]}</code></p>
  {#if st.con}<p class="hint" data-testid="pp-con-note">{constrainedNote}</p>{/if}
  <p class="sr" aria-live="polite">{summary}</p>
  <p class="widget-hint">Scoring: {task === 'math' ? 'the last number in the output must equal the answer' : task === 'sent' ? 'a repeated prompt line is wrong, else the first label word decides' : 'the text from the first { to the last } must parse as JSON and equal the expected object'}. Output limit: {data.meta.maxNew[task]} tokens.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .ctl { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; margin-top: 0.5rem; }
  .lab { font-weight: 700; font-size: 0.85rem; flex: 0 0 auto; margin-right: 0.2rem; }
  .lab2 { font-size: 0.85rem; margin: 0.7rem 0.1rem 0.25rem; font-weight: 600; }
  .hint { font-size: 0.82rem; color: var(--text-muted); margin: 0.2rem 0.1rem 0; }
  .readout { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin-top: 0.7rem; }
  .readout th, .readout td { border: 1px solid var(--border); padding: 0.25rem 0.4rem; text-align: left; vertical-align: top; }
  .readout thead th { background: var(--bg-elev); }
  .readout .num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-weight: 700; }
  .strip { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .chip { min-width: 44px; min-height: 44px; border: 2px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text); font-size: 0.82rem; font-weight: 700; cursor: pointer; padding: 0; }
  .chip.good { border-color: var(--c-good); }
  .chip.bad { border-color: var(--c-bad); border-style: dashed; }
  .chip.sel { background: var(--accent-soft); outline: 2px solid var(--accent); outline-offset: 1px; }
  .prompt { max-height: 8rem; overflow: auto; border: 1px solid var(--border); border-radius: 6px; padding: 0.3rem; background: var(--bg-elev); }
  .seg { border-left: 4px solid var(--border); padding: 0.1rem 0.4rem; margin: 0.25rem 0; }
  .seg.ins { border-left-color: var(--c-neutral); }
  .seg.fmt { border-left-color: var(--c-neutral); }
  .seg.ex { border-left-color: var(--c-neutral); }
  .seg.q { border-left-color: var(--c-neutral); }
  .tag { font-size: 0.72rem; font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.03em; }
  pre { margin: 0.1rem 0 0; white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--font-mono); font-size: 0.78rem; background: none; border: 0; padding: 0; }
  .outbox { max-height: 6.5rem; overflow: auto; border: 1px solid var(--border); border-radius: 6px; padding: 0.35rem 0.5rem; background: var(--bg); }
  .gold { font-size: 0.82rem; margin: 0.3rem 0.1rem 0; overflow-wrap: anywhere; }
  .good { color: var(--c-good); }
  .bad { color: var(--c-bad); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
