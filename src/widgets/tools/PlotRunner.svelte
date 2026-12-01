<script module lang="ts">
  /** Measured with a real page load of Pyodide v314.0.8 (see the P2.4 plan): Python about 6 MB, Matplotlib with its
   *  packages and NumPy about 13 MB more. Pyodide's own files are cached by the browser after the first run. */
  export const PLOT_DOWNLOAD_MB = { python: 6, matplotlib: 13 };

  // Runs before the learner's code: Matplotlib's Agg backend draws into memory (there is no window in a web page),
  // and larger fonts and a lower dpi keep text readable when the picture is scaled to a phone.
  const PRELUDE = `
import warnings
warnings.filterwarnings("ignore", message=".*non-interactive.*")
import matplotlib
matplotlib.use("agg")
import matplotlib.pyplot as plt
matplotlib.rcParams.update({"figure.dpi": 110, "font.size": 12})
plt.close("all")
`;
  // Runs after it: save the current figure (plt.gcf()) to PNG bytes in memory and return them as base64 text.
  const EPILOGUE = `
def __plot_png():
    import io, base64
    import matplotlib.pyplot as plt
    if not plt.get_fignums():
        return ""
    buf = io.BytesIO()
    plt.gcf().savefig(buf, format="png")
    plt.close("all")
    return base64.b64encode(buf.getvalue()).decode("ascii")
__plot_png()
`;
</script>

<script lang="ts">
  // Editable Python cell that runs in the browser (Pyodide) and shows the Matplotlib figure it draws.
  // Opt-in: nothing downloads until "Run". A pre-rendered picture of the starting code is shown first.
  import { getPyodide } from '../../lib/pyodide';
  import { withBase } from '../../lib/base';
  import { plotState, enqueue } from './plotState.svelte';

  let {
    code,
    title = 'Try it: a live plot',
    poster,
    alt,
    width,
    height,
  }: { code: string; title?: string; poster?: string; alt: string; width?: number; height?: number } = $props();

  const initial = code.replace(/^\n+|\s+$/g, '');
  let source = $state(initial);
  let output = $state('');
  let live = $state(''); // base64 PNG of the last run, '' when there is none
  let status = $state<'idle' | 'loading' | 'running' | 'done' | 'error'>('idle');
  let phase = $state('');
  const total = PLOT_DOWNLOAD_MB.python + PLOT_DOWNLOAD_MB.matplotlib;
  const rows = $derived(Math.min(30, Math.max(4, source.split('\n').length + 1)));
  const busy = $derived(status === 'loading' || status === 'running');

  async function execute() {
    output = '';
    status = plotState.loaded ? 'running' : 'loading';
    phase = 'Downloading Python…';
    try {
      const py = await getPyodide();
      if (!plotState.loaded) phase = 'Loading Matplotlib and NumPy…';
      // Pyodide announces package loading ("Loading numpy") on its own channel; keep that out of the learner's output.
      await (py.loadPackagesFromImports as any)(PRELUDE + source, { messageCallback: () => {}, errorCallback: () => {} });
      plotState.loaded = true;
      status = 'running';
      py.setStdout({ batched: (s) => (output += s + '\n') });
      py.setStderr({ batched: (s) => (output += s + '\n') });
      const ns = py.globals.get('dict')();
      try {
        await py.runPythonAsync(PRELUDE, { globals: ns });
        await py.runPythonAsync(source, { globals: ns });
        const png = (await py.runPythonAsync(EPILOGUE, { globals: ns })) as string;
        live = png || '';
        if (!png) output += '(no figure was drawn: create one with fig, ax = plt.subplots())\n';
      } finally {
        ns.destroy?.();
      }
      status = 'done';
    } catch (e: any) {
      status = 'error';
      // Python tracebacks are long; the last lines carry the useful part.
      output += String(e?.message ?? e).trim().split('\n').slice(-4).join('\n');
    }
  }

  function run() {
    enqueue(execute);
  }

  function reset() {
    source = initial;
    output = '';
    live = '';
    status = 'idle';
  }

  function onKeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); if (!busy) run(); }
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

<div class="runner plotrunner">
  <div class="runner-head">
    <span class="runner-title">{title}</span>
    <span class="runner-actions">
      {#if source !== initial || live}
        <button class="btn btn-small" type="button" onclick={reset}>Reset</button>
      {/if}
      <button class="btn btn-small btn-primary" type="button" onclick={run} disabled={busy} data-testid="run">
        {status === 'loading' ? 'Loading…' : status === 'running' ? 'Running…' : '▶ Run'}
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
  {#if !plotState.loaded && status === 'idle'}
    <p class="runner-note" data-testid="size-note">
      Optional: runs real Matplotlib in your browser. The first run downloads about {total} MB
      (Python {PLOT_DOWNLOAD_MB.python} MB, then Matplotlib with NumPy {PLOT_DOWNLOAD_MB.matplotlib} MB), once; your browser keeps it (less if you already ran another Python cell on this site).
      The picture below is what the code draws.
    </p>
  {/if}
  <div class="plot-frame" data-testid="plot-frame">
    {#if live}
      <img class="plot-img" src={`data:image/png;base64,${live}`} alt={`Plot drawn by your code. The starting code draws: ${alt}`} data-testid="live-plot" />
    {:else if poster}
      <img class="plot-img" src={withBase(poster)} {alt} {width} {height} loading="lazy" data-testid="poster" />
    {/if}
  </div>
  <p class="runner-status" aria-live="polite" data-testid="status">
    {#if status === 'loading'}{phase} This can take a while on a slow connection.{:else if status === 'running'}Running…{:else if status === 'done'}{live ? 'Showing the plot from your code.' : 'Done.'}{:else if status === 'error'}Your code stopped with an error. Fix it and run again.{/if}
  </p>
  {#if output}
    <pre class="runner-out" class:error={status === 'error'} data-testid="out">{output}</pre>
  {/if}
</div>

<style>
  .runner { margin: 1.5rem 0; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-elev); overflow: hidden; }
  .runner-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.4rem 0.5rem 0.4rem 0.9rem; background: var(--bg-sunken); border-bottom: 1px solid var(--border); }
  .runner-title { font-weight: 700; font-size: 0.9rem; min-width: 0; overflow-wrap: anywhere; }
  .runner-actions { display: flex; gap: 0.4rem; flex: none; }
  .runner-code {
    display: block; width: 100%; margin: 0; padding: 0.85rem 1rem; border: 0; resize: vertical;
    font-family: var(--font-mono); font-size: 0.875rem; line-height: 1.55; tab-size: 4;
    color: var(--text); background: var(--bg-elev); white-space: pre; overflow-x: auto;
  }
  .runner-code:focus-visible { outline-offset: -3px; }
  .runner-note { margin: 0; padding: 0.5rem 1rem 0.7rem; font-size: 0.8rem; color: var(--text-muted); }
  /* Plots are opaque PNGs with a white background, so dark text stays readable in dark mode; this frame only adds a border. */
  .plot-frame { padding: 0.75rem; border-top: 1px dashed var(--border); background: var(--bg-sunken); text-align: center; }
  .plot-img { display: inline-block; max-width: 100%; height: auto; background: #fff; border-radius: 4px; }
  .runner-status { margin: 0; padding: 0.4rem 1rem; font-size: 0.8rem; color: var(--text-muted); min-height: 1.6em; }
  .runner-status:empty { padding: 0; min-height: 0; }
  .runner-out { margin: 0; border: 0; border-top: 1px dashed var(--border); border-radius: 0; background: var(--bg-sunken); color: var(--text); white-space: pre-wrap; font-size: 0.85rem; max-height: 22rem; overflow: auto; }
  .runner-out.error { color: var(--c-bad); }
</style>
