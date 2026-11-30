// Loads Pyodide (CPython compiled to WebAssembly) from its CDN, once per page, only on demand.
// Measured download: ~6 MB for Python, ~3 MB more for NumPy. The browser caches it afterwards.

export const PYODIDE_VERSION = '314.0.8';
const BASE = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
export const DOWNLOAD_ESTIMATE = { python: 6, numpy: 3 }; // MB

type Pyodide = {
  runPythonAsync(code: string, opts?: { globals?: unknown }): Promise<unknown>;
  loadPackagesFromImports(code: string): Promise<void>;
  setStdout(opts: { batched: (s: string) => void }): void;
  setStderr(opts: { batched: (s: string) => void }): void;
  globals: { get(name: string): any };
};

let pending: Promise<Pyodide> | null = null;

function injectScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not download Python. Check your connection and try again.'));
    document.head.append(s);
  });
}

export function getPyodide(): Promise<Pyodide> {
  pending ??= (async () => {
    await injectScript(`${BASE}pyodide.js`);
    return (window as any).loadPyodide({ indexURL: BASE }) as Promise<Pyodide>;
  })().catch((e) => { pending = null; throw e; });
  return pending;
}

/** Runs code in a fresh namespace and returns everything it printed. */
export async function runPython(code: string, onOutput: (text: string) => void) {
  const py = await getPyodide();
  await py.loadPackagesFromImports(code);
  py.setStdout({ batched: (s) => onOutput(s + '\n') });
  py.setStderr({ batched: (s) => onOutput(s + '\n') });
  const namespace = py.globals.get('dict')();
  try {
    const result = await py.runPythonAsync(code, { globals: namespace });
    if (result !== undefined && result !== null) onOutput(String(result) + '\n');
  } finally {
    namespace.destroy?.();
  }
}
