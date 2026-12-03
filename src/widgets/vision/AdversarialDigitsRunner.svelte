<script module lang="ts">
  // The namespace and the data download live at module level, so that every cell on the page really shares them
  // (a copy of MlpDataRunner for P5.17, which needs this: state kept per component instance is not shared between cells).
  import { getPyodide } from '../../lib/pyodide';
  const BASE: string = (import.meta as any).env?.BASE_URL ?? '/';
  const DATA_URL = `${BASE.replace(/\/?$/, '/')}data/digits-8x8.txt`;
  let shared: Promise<any> | null = null;
  let dataPromise: Promise<string> | null = null;
  function loadData() {
    dataPromise ??= fetch(DATA_URL).then((r) => {
      if (!r.ok) throw new Error('Could not download the data file. Check your connection and try again.');
      return r.text();
    }).catch((e) => { dataPromise = null; throw e; });
    return dataPromise;
  }
  function namespace() {
    shared ??= (async () => {
      const py: any = await getPyodide();
      await py.loadPackage('numpy');
      py.FS.writeFile('digits-8x8.txt', await loadData());
      return py.globals.get('dict')();
    })().catch((e) => { shared = null; throw e; });
    return shared;
  }
</script>

<script lang="ts">
  // Editable Python cell for P5.17. Like CodeRunner, nothing downloads until "Run" (Python and NumPy, about 9 MB, plus a 118 KB data file).
  // Unlike CodeRunner, all cells of this lesson share one namespace, like cells in a notebook: later cells use the functions
  // defined by earlier ones. The data file is copied into Pyodide's file system as digits-8x8.txt first.
  // Each cell can show its output in advance (computed on the machine used for the lesson).

  let { code, title = 'Try it: Python', expected = '' }: { code: string; title?: string; expected?: string } = $props();


  const initial = code.replace(/^\n+|\s+$/g, '');
  let source = $state(initial);
  let output = $state('');
  let status = $state<'idle' | 'loading' | 'running' | 'done' | 'error'>('idle');
  let everLoaded = $state(false);
  const rows = $derived(Math.min(30, Math.max(4, source.split('\n').length + 1)));

  async function run() {
    output = '';
    status = everLoaded ? 'running' : 'loading';
    try {
      const py: any = await getPyodide();
      const ns = await namespace();
      const dec = new TextDecoder();
      py.setStdout({ write: (buf: Uint8Array) => { status = 'running'; output += dec.decode(buf, { stream: true }); return buf.length; } });
      py.setStderr({ write: (buf: Uint8Array) => { output += dec.decode(buf, { stream: true }); return buf.length; } });
      const result = await py.runPythonAsync(source, { globals: ns });
      if (result !== undefined && result !== null) output += String(result) + '\n';
      everLoaded = true;
      status = 'done';
      if (!output) output = '(no output: add a print() to see results)';
    } catch (e: any) {
      everLoaded = true;
      status = 'error';
      const msg = String(e?.message ?? e).trim().split('\n');
      output += msg.slice(-4).join('\n');
      if (/NameError/.test(output)) output += '\n(Run the cells above first, in order: this cell uses what they define.)';
    }
  }

  function onKeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); }
    if (e.key === 'Tab' && !e.shiftKey) {
      const ta = e.currentTarget as HTMLTextAreaElement;
      e.preventDefault();
      const { selectionStart: s, selectionEnd: end } = ta;
      source = source.slice(0, s) + '    ' + source.slice(end);
      requestAnimationFrame(() => ta.setSelectionRange(s + 4, s + 4));
    }
  }
</script>

<div class="runner adv-runner" data-testid="adv-runner">
  <div class="runner-head">
    <span class="runner-title">{title}</span>
    <span class="runner-actions">
      {#if source !== initial}
        <button class="btn btn-small" type="button" onclick={() => { source = initial; output = ''; status = 'idle'; }}>Reset</button>
      {/if}
      <button class="btn btn-small btn-primary" type="button" onclick={run} disabled={status === 'loading' || status === 'running'}>
        {status === 'loading' ? 'Loading Python…' : status === 'running' ? 'Running…' : '▶ Run'}
      </button>
    </span>
  </div>
  <textarea
    class="runner-code"
    bind:value={source}
    {rows}
    spellcheck="false"
    autocapitalize="off"
    autocomplete="off"
    aria-label="Python code, editable. Press Control+Enter to run."
    onkeydown={onKeydown}
  ></textarea>
  {#if !everLoaded && status === 'idle'}
    <p class="runner-note">First run downloads about 9 MB (Python 6, NumPy 3; once) and a 118 KB data file. The cells of this lesson share their variables, so run them in order.</p>
  {/if}
  {#if output || status === 'loading'}
    <pre class="runner-out" class:error={status === 'error'} aria-live="polite">{status === 'loading' && !output ? 'Downloading Python and NumPy…' : output}</pre>
  {:else if expected}
    <div class="expected">
      <span class="expected-label">Output (computed in advance; run the cell to reproduce it)</span>
      <pre class="expected-out">{expected}</pre>
    </div>
  {/if}
</div>

<style>
  .runner { margin: 1.5rem 0; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-elev); overflow: hidden; }
  .runner-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.4rem 0.5rem 0.4rem 0.9rem; background: var(--bg-sunken); border-bottom: 1px solid var(--border); }
  .runner-title { font-weight: 700; font-size: 0.9rem; min-width: 0; }
  .runner-actions { display: flex; gap: 0.4rem; flex: none; }
  .runner-code {
    display: block; width: 100%; margin: 0; padding: 0.85rem 1rem; border: 0; resize: vertical;
    font-family: var(--font-mono); font-size: 0.8rem; line-height: 1.55; tab-size: 4;
    color: var(--text); background: var(--bg-elev); white-space: pre; overflow-x: auto;
  }
  .runner-code:focus-visible { outline-offset: -3px; }
  .runner-note { margin: 0; padding: 0.5rem 1rem 0.7rem; font-size: 0.8rem; color: var(--text-muted); }
  .runner-out, .expected-out { margin: 0; border: 0; border-top: 1px dashed var(--border); border-radius: 0; background: var(--bg-sunken); color: var(--text); font-size: 0.78rem; max-height: 24rem; overflow: auto; }
  .runner-out { white-space: pre; }
  .expected-out { white-space: pre; border-top: 0; }
  .runner-out.error { color: var(--c-bad); white-space: pre-wrap; }
  .expected { border-top: 1px dashed var(--border); background: var(--bg-sunken); }
  .expected-label { display: block; padding: 0.4rem 1rem 0; font-size: 0.75rem; color: var(--text-muted); }
</style>
