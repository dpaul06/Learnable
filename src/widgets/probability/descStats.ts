// P1.D12: descriptive statistics for the "add outliers" and "bin width" widgets.
// Quantiles use linear interpolation between order statistics, the default of np.percentile (Hyndman-Fan type 7).
// The data sets are made up for teaching; they do not come from any real survey.
import { fmt } from '../kit/math';

/** Quantile of already sorted data by linear interpolation: position h = (n - 1) p, then blend the two neighbours. */
export function quantileSorted(sorted: number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return NaN;
  const h = (n - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.min(lo + 1, n - 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

export type Summary = {
  n: number;
  mean: number;
  median: number;
  /** sample standard deviation, divides by n - 1 (NaN when n < 2) */
  sd: number;
  q1: number;
  q3: number;
  iqr: number;
  /** median absolute deviation from the median, not rescaled */
  mad: number;
  min: number;
  max: number;
  /** Tukey fences: Q1 - 1.5 IQR and Q3 + 1.5 IQR */
  fenceLo: number;
  fenceHi: number;
  /** the whiskers end at the most extreme data values that are inside the fences */
  whiskerLo: number;
  whiskerHi: number;
  /** values beyond the fences, in increasing order */
  outliers: number[];
};

export function summarize(values: number[]): Summary {
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  const mean = s.reduce((a, b) => a + b, 0) / n;
  const median = quantileSorted(s, 0.5);
  const sd = n > 1 ? Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : NaN;
  const q1 = quantileSorted(s, 0.25);
  const q3 = quantileSorted(s, 0.75);
  const iqr = q3 - q1;
  const dev = s.map((v) => Math.abs(v - median)).sort((a, b) => a - b);
  const mad = quantileSorted(dev, 0.5);
  const fenceLo = q1 - 1.5 * iqr;
  const fenceHi = q3 + 1.5 * iqr;
  const inside = s.filter((v) => v >= fenceLo && v <= fenceHi);
  return {
    n,
    mean,
    median,
    sd,
    q1,
    q3,
    iqr,
    mad,
    min: s[0],
    max: s[n - 1],
    fenceLo,
    fenceHi,
    whiskerLo: inside[0],
    whiskerHi: inside[inside.length - 1],
    outliers: s.filter((v) => v < fenceLo || v > fenceHi),
  };
}

export type Preset = {
  key: 'symmetric' | 'skewed' | 'bimodal' | 'typo';
  name: string;
  /** what the numbers pretend to be (all made up) */
  what: string;
  unit: string;
  values: number[];
  /** axis range */
  lo: number;
  hi: number;
  /** where "Add an outlier" puts the new value */
  outlierAt: number;
};

export const PRESETS: Preset[] = [
  {
    key: 'symmetric',
    name: 'Symmetric',
    what: 'quiz scores out of 100 (made up)',
    unit: 'score',
    values: [38, 41, 44, 46, 48, 50, 51, 52, 53, 54, 55, 56, 58, 59, 61, 63, 65, 67, 70, 73],
    lo: 0,
    hi: 100,
    outlierAt: 95,
  },
  {
    key: 'skewed',
    name: 'Right-skewed',
    what: 'yearly incomes in thousands (made up)',
    unit: 'income',
    values: [22, 25, 28, 30, 32, 33, 35, 36, 38, 40, 42, 45, 48, 52, 57, 63, 72, 85, 110, 150],
    lo: 0,
    hi: 300,
    outlierAt: 285,
  },
  {
    key: 'bimodal',
    name: 'Two groups',
    what: 'waiting times in minutes at two kinds of counter (made up)',
    unit: 'minutes',
    values: [12, 14, 15, 17, 18, 19, 20, 21, 23, 25, 52, 55, 57, 59, 60, 62, 64, 67, 70, 72],
    lo: 0,
    hi: 100,
    outlierAt: 95,
  },
  {
    key: 'typo',
    name: 'One typo',
    what: 'ages of 20 customers (made up), one typed wrongly as 120',
    unit: 'age',
    values: [19, 22, 24, 25, 27, 28, 29, 31, 33, 34, 36, 38, 40, 42, 45, 48, 52, 55, 61, 120],
    lo: 0,
    hi: 130,
    outlierAt: 124,
  },
];

export const MAX_POINTS = 30;
export const MIN_POINTS = 5;

/**
 * Stack dots that would overlap on screen. Dots are processed in increasing value; each one goes in the
 * lowest row whose last dot is at least one dot width to the left. Returns the row of every dot (same order as `xs`).
 */
export function stackRows(xs: number[], diameter: number): number[] {
  const order = xs.map((x, i) => i).sort((a, b) => xs[a] - xs[b] || a - b);
  const last: number[] = [];
  const rows = new Array<number>(xs.length).fill(0);
  for (const i of order) {
    let r = 0;
    while (r < last.length && xs[i] - last[r] < diameter) r++;
    last[r] = xs[i];
    rows[i] = r;
  }
  return rows;
}

const sgn = (d: number) => (d >= 0 ? '+' : '−') + fmt(Math.abs(d), 2);

/** Status sentence: what moved since the start, and why. Deterministic from the two summaries. */
export function statusText(start: Summary, now: Summary, preset: Preset, touched: boolean): string {
  if (!touched) {
    return `Start: ${now.n} values, ${preset.what}. The mean is ${fmt(now.mean, 2)} and the median is ${fmt(now.median, 2)}. Drag a point, or add an outlier, and watch which of the two moves.`;
  }
  const dMean = now.mean - start.mean;
  const dMed = now.median - start.median;
  let why: string;
  if (Math.abs(dMed) < 1e-9 && Math.abs(dMean) < 1e-9) {
    why = 'Neither moved from the start.';
  } else if (Math.abs(dMed) < 1e-9) {
    why = 'The median did not move: it depends on the order of the values, not on how far out the extreme ones lie. The mean uses every value, so it moved.';
  } else if (Math.abs(dMean) > 2 * Math.abs(dMed)) {
    why = 'The mean moved more than twice as far as the median. The mean uses the size of every value, so a change far from the middle moves it, while the median depends mostly on the order near the middle.';
  } else if (Math.abs(dMed) > 2 * Math.abs(dMean)) {
    why = 'The median moved more than twice as far as the mean, which can happen when the change is near the middle of the order.';
  } else {
    why = 'They moved by similar amounts.';
  }
  const k = now.outliers.length;
  const rule =
    k === 0
      ? 'No point lies beyond the whiskers.'
      : `${k} point${k === 1 ? ' lies' : 's lie'} beyond the whiskers and ${k === 1 ? 'is' : 'are'} drawn as hollow rings.`;
  return `Since the start the mean moved ${sgn(dMean)} (to ${fmt(now.mean, 2)}) and the median moved ${sgn(dMed)} (to ${fmt(now.median, 2)}). ${why} The standard deviation went from ${fmt(start.sd, 2)} to ${fmt(now.sd, 2)}, the IQR from ${fmt(start.iqr, 2)} to ${fmt(now.iqr, 2)}. ${rule}`;
}

// ---------------------------------------------------------------------------------------------- histogram data

/** 60 made-up measurements in two clusters (14.4 to 65.5), used by the bin-width widget. */
export const HIST_DATA: number[] = [
  14.4, 16.7, 17.2, 18.4, 19.1, 19.5, 19.6, 19.6, 20.0, 20.6, 20.9, 21.5, 21.6, 21.8, 21.9, 22.0, 22.6, 24.0, 24.5, 24.6, 24.9, 25.0, 25.5, 25.8,
  26.0, 26.2, 28.5, 29.1, 40.4, 42.4, 43.9, 48.2, 48.6, 48.7, 48.7, 48.8, 49.7, 49.7, 49.9, 50.5, 51.1, 51.2, 52.6, 53.1, 54.5, 54.6, 55.3, 55.6,
  55.7, 56.6, 56.9, 57.7, 57.9, 58.5, 58.6, 59.0, 59.4, 61.7, 62.9, 65.5,
];
export const HIST_LO = 0;
export const HIST_HI = 80;
/** bin widths that divide the axis range exactly */
export const HIST_WIDTHS = [1, 2, 4, 5, 8, 10, 16, 20, 40, 80];

/** Counts per bin for bins [0, w), [w, 2w), ...; a value on an edge goes to the bin on its right. */
export function histCounts(data: number[], w: number): number[] {
  const nb = Math.round((HIST_HI - HIST_LO) / w);
  const c = new Array<number>(nb).fill(0);
  for (const v of data) c[Math.min(nb - 1, Math.floor((v - HIST_LO) / w))]++;
  return c;
}

export type HistFacts = { bins: number; tallest: number; empty: number; innerEmpty: number; innerRuns: number; singles: number; filled: number };

export function histFacts(counts: number[]): HistFacts {
  const first = counts.findIndex((c) => c > 0);
  const last = counts.length - 1 - [...counts].reverse().findIndex((c) => c > 0);
  return {
    bins: counts.length,
    tallest: Math.max(...counts),
    empty: counts.filter((c) => c === 0).length,
    innerEmpty: counts.slice(first, last + 1).filter((c) => c === 0).length,
    innerRuns: counts.slice(first, last + 1).filter((c, i, a) => c === 0 && (i === 0 || a[i - 1] > 0)).length,
    singles: counts.filter((c) => c === 1).length,
    filled: counts.filter((c) => c > 0).length,
  };
}

export function histStatus(w: number, f: HistFacts, n: number): string {
  const base = `Bin width ${fmt(w, 1)}: ${f.bins} bar${f.bins === 1 ? '' : 's'}, ${f.empty} empty. The tallest holds ${f.tallest} of the ${n} values, and ${f.singles} of the ${f.filled} filled bars hold a single value.`;
  let note: string;
  if (f.bins === 1) note = ' One bar holds every value, so the shape is gone.';
  else if (w <= 2) note = ' Narrow bins follow individual values, so the outline is jagged.';
  else if (f.innerRuns === 1) note = ' One stretch of empty bars between filled ones shows a gap in the data: two clusters.';
  else if (f.innerRuns > 1) note = ' Several stretches of empty bars between filled ones show gaps in the data.';
  else if (f.bins <= 5) note = ' With bins this wide no empty bar is left to show the gap between the two clusters.';
  else note = '';
  return base + note;
}
