<script lang="ts">
  // Editable Python cell that runs in the browser via Pyodide. Opt-in: nothing downloads until "Run".
  import { runPython, DOWNLOAD_ESTIMATE } from '../lib/pyodide';

  let { code, title = 'Try it: Python' }: { code: string; title?: string } = $props();

  const initial = code.replace(/^\n+|\s+$/g, '');
  let source = $state(initial);
  let output = $state('');
  let status = $state<'idle' | 'loading' | 'running' | 'done' | 'error'>('idle');
  let everLoaded = $state(false);

  const usesNumpy = $derived(/\bimport numpy|\bfrom numpy/.test(source));
  const sizeNote = $derived(
    `First run downloads about ${DOWNLOAD_ESTIMATE.python + (usesNumpy ? DOWNLOAD_ESTIMATE.numpy : 0)} MB (once; your browser keeps it).`,
  );
  const rows = $derived(Math.min(24, Math.max(4, source.split('\n').length + 1)));

  async function run() {
    output = '';
    status = everLoaded ? 'running' : 'loading';
    try {
      await runPython(source, (text) => { status = 'running'; output += text; });
      everLoaded = true;
      status = 'done';
      if (!output) output = '(no output: add a print() to see results)';
    } catch (e: any) {
      everLoaded = true;
      status = 'error';
      // Python tracebacks are long; the last lines carry the useful part.
      const msg = String(e?.message ?? e).trim().split('\n');
      output += msg.slice(-4).join('\n');
    }
  }

  function onKeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); }
    if (e.key === 'Tab' && !e.shiftKey) {
      // Insert 4 spaces instead of leaving the editor (Esc then Tab still leaves).
      const ta = e.currentTarget as HTMLTextAreaElement;
      e.preventDefault();
      const { selectionStart: s, selectionEnd: end } = ta;
      source = source.slice(0, s) + '    ' + source.slice(end);
      requestAnimationFrame(() => ta.setSelectionRange(s + 4, s + 4));
    }
  }
</script>

<div class="runner">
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
    <p class="runner-note">Runs real Python in your browser. {sizeNote}</p>
  {/if}
  {#if output || status === 'loading'}
    <pre class="runner-out" class:error={status === 'error'} aria-live="polite">{status === 'loading' && !output ? 'Downloading Python…' : output}</pre>
  {/if}
</div>

<style>
  .runner { margin: 1.5rem 0; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-elev); overflow: hidden; }
  .runner-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.4rem 0.5rem 0.4rem 0.9rem; background: var(--bg-sunken); border-bottom: 1px solid var(--border); }
  .runner-title { font-weight: 700; font-size: 0.9rem; }
  .runner-actions { display: flex; gap: 0.4rem; }
  .runner-code {
    display: block; width: 100%; margin: 0; padding: 0.85rem 1rem; border: 0; resize: vertical;
    font-family: var(--font-mono); font-size: 0.875rem; line-height: 1.55; tab-size: 4;
    color: var(--text); background: var(--bg-elev); white-space: pre; overflow-x: auto;
  }
  .runner-code:focus-visible { outline-offset: -3px; }
  .runner-note { margin: 0; padding: 0.5rem 1rem 0.7rem; font-size: 0.8rem; color: var(--text-muted); }
  .runner-out { margin: 0; border: 0; border-top: 1px dashed var(--border); border-radius: 0; background: var(--bg-sunken); color: var(--text); white-space: pre-wrap; font-size: 0.85rem; max-height: 22rem; overflow: auto; }
  .runner-out.error { color: var(--c-bad); }
</style>
