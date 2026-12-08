// P10.B7: helpers for the training-stability widgets (spike gallery and stability lab).
// The curves in stabilityData.json are recorded runs of a small character-level GPT on this project's own machine.

export type Series = {
  loss: (number | null)[]; // mean training loss of each bin of steps; null = the run stopped (non-finite loss)
  diag: (number | null)[]; // the scenario's diagnostic (e.g. max attention logit) per bin
  gnorm: (number | null)[]; // largest gradient norm in each bin
};

export type Run = {
  label: string;
  series: Series;
  finalLoss: number | null; // mean over the last 100 steps; null when the run stopped
  clipFrac: number; // share of steps whose gradient norm was above 1
  peakLoss: number; // largest single-step loss
  peakDiag: number; // largest diagnostic value
  stoppedAt: number | null;
};

export type Scenario = {
  id: string;
  short: string; // button label
  title: string; // what the failure looks like
  causeShort: string;
  fixShort: string;
  cause: string;
  fix: string;
  published: string; // what large-scale reports say
  diagKey: string;
  diagLabel: string;
  diagLog: boolean;
  fail: Run;
  fixed: Run;
  view?: { steps: number; bin: number }; // zoomed scenario: its own step range and bin size
  stat?: { label: string; fail: number; fixed: number }; // replaces 'last 100 steps' when a scenario is about one event
};

export type StabilityData = {
  bin: number;
  steps: number;
  model: string;
  scenarios: Scenario[];
  references: Record<string, number>;
};

export const finite = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);

export function yRange(vals: (number | null)[], log: boolean): [number, number] {
  const v = vals.filter(finite).filter((x) => (log ? x > 0 : true));
  if (!v.length) return log ? [1, 10] : [0, 1];
  let lo = Math.min(...v);
  let hi = Math.max(...v);
  if (log) {
    lo = 10 ** Math.floor(Math.log10(lo));
    hi = 10 ** Math.ceil(Math.log10(hi));
    if (hi <= lo) hi = lo * 10;
    return [lo, hi];
  }
  const pad = (hi - lo) * 0.06 || 0.1;
  return [Math.max(0, lo - pad), hi + pad];
}

export function niceTicks(lo: number, hi: number, n = 5): number[] {
  const raw = (hi - lo) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) out.push(Math.round(t * 1e6) / 1e6);
  return out;
}

export function logTicks(lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let e = Math.round(Math.log10(lo)); e <= Math.round(Math.log10(hi)); e++) out.push(10 ** e);
  return out;
}

export function fmtNum(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a >= 1e3) return `${+(v / 1e3).toFixed(1)}k`;
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

/** SVG path for a series; breaks the line at null (a stopped run draws nothing after its last finite point). */
export function pathFor(vals: (number | null)[], sx: (i: number) => number, sy: (v: number) => number): string {
  let d = '';
  let pen = false;
  vals.forEach((v, i) => {
    if (!finite(v)) {
      pen = false;
      return;
    }
    d += `${pen ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`;
    pen = true;
  });
  return d;
}
