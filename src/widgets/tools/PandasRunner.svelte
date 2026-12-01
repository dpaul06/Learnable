<script lang="ts">
  // Editable Python cell for the pandas lesson. Like CodeRunner, nothing downloads until "Run", but:
  //  - it states the real download size of pandas (about 8 MB on top of Python), and
  //  - it copies the Titanic CSV into Pyodide's file system first, so pd.read_csv("titanic.csv") works.
  // The last expression of a cell is shown like in a notebook. Every run starts in a fresh namespace.
  import { getPyodide } from '../../lib/pyodide';

  let { code, title = 'Try it: pandas', expected = '' }: { code: string; title?: string; expected?: string } = $props();

  // Measured from the jsDelivr files for Pyodide v314.0.8 (see lesson-plans/P2.5.md): Python about 6 MB,
  // NumPy about 3 MB, pandas about 4.2 MB, its helper packages (dateutil, pytz, six) about 0.75 MB.
  const SIZE_NOTE =
    'First run downloads about 14 MB (Python 6, NumPy 3, pandas 5; once) and a 117 KB data file.';

  const BASE: string = (import.meta as any).env?.BASE_URL ?? '/';
  const CSV_URL = `${BASE.replace(/\/?$/, '/')}data/titanic.csv`;

  const initial = code.replace(/^\n+|\s+$/g, '');
  let source = $state(initial);
  let output = $state('');
  let status = $state<'idle' | 'loading' | 'running' | 'done' | 'error'>('idle');
  let everLoaded = $state(false);

  const rows = $derived(Math.min(24, Math.max(3, source.split('\n').length + 1)));

  let csvPromise: Promise<string> | null = null;
  function loadCsv() {
    csvPromise ??= fetch(CSV_URL).then((r) => {
      if (!r.ok) throw new Error('Could not download the data file. Check your connection and try again.');
      return r.text();
    }).catch((e) => { csvPromise = null; throw e; });
    return csvPromise;
  }

  async function run() {
    output = '';
    status = everLoaded ? 'running' : 'loading';
    try {
      const py: any = await getPyodide();
      const [csv] = await Promise.all([loadCsv(), py.loadPackage('pandas')]);
      py.FS.writeFile('titanic.csv', csv);
      // Same table width for every cell, so printed tables fit a phone screen.
      await py.runPythonAsync('import pandas as pd\npd.set_option("display.width", 56)\npd.set_option("display.max_columns", 20)\nimport warnings\nwarnings.simplefilter("always")');
      // A raw handler gets every byte, including a last line without a newline (df.info() ends that way).
      const dec = new TextDecoder();
      py.setStdout({ write: (buf: Uint8Array) => { status = 'running'; output += dec.decode(buf, { stream: true }); return buf.length; } });
      py.setStderr({ write: (buf: Uint8Array) => { output += dec.decode(buf, { stream: true }); return buf.length; } });
      const ns = py.globals.get('dict')();
      try {
        const result = await py.runPythonAsync(source, { globals: ns });
        if (result !== undefined && result !== null) output += String(result) + '\n';
      } finally {
        ns.destroy?.();
      }
      everLoaded = true;
      status = 'done';
      if (!output) output = '(no output: put an expression on the last line, or use print())';
    } catch (e: any) {
      everLoaded = true;
      status = 'error';
      const msg = String(e?.message ?? e).trim().split('\n');
      output += msg.slice(-4).join('\n');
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

<div class="runner pandas-runner">
  <div class="runner-head">
    <span class="runner-title">{title}</span>
    <span class="runner-actions">
      {#if source !== initial}
        <button class="btn btn-small" type="button" onclick={() => { source = initial; output = ''; status = 'idle'; }}>Reset</button>
      {/if}
      <button class="btn btn-small btn-primary" type="button" onclick={run} disabled={status === 'loading' || status === 'running'}>
        {status === 'loading' ? 'Loading pandas…' : status === 'running' ? 'Running…' : '▶ Run'}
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
    <p class="runner-note">Runs real pandas in your browser. {SIZE_NOTE}</p>
  {/if}
  {#if output || status === 'loading'}
    <pre class="runner-out" class:error={status === 'error'} aria-live="polite">{status === 'loading' && !output ? 'Downloading Python and pandas…' : output}</pre>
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
