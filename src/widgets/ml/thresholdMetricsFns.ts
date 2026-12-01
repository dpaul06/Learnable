// P3.A9: the numbers behind the threshold widget (pure functions, no framework).
// The scores are made up: 100 positives and 100 negatives whose log-odds are evenly spaced quantiles of two bell
// curves (means +1.2816 and -1.2816, spread 1), turned into scores with the sigmoid and rounded to 3 decimals.
// At threshold 0.5 this gives recall 0.9 and false positive rate 0.1, the numbers of the Bayes' theorem lesson (P1.D6).
// "Negatives per positive" r counts every negative score r times, so the ROC curve and AUC do not depend on r.

export const POS: number[] = [
  0.215, 0.291, 0.337, 0.370, 0.398, 0.422, 0.442, 0.461, 0.477, 0.493,
  0.507, 0.520, 0.533, 0.545, 0.556, 0.566, 0.576, 0.586, 0.595, 0.604,
  0.612, 0.621, 0.629, 0.636, 0.644, 0.651, 0.658, 0.665, 0.671, 0.678,
  0.684, 0.690, 0.696, 0.702, 0.707, 0.713, 0.718, 0.724, 0.729, 0.734,
  0.739, 0.744, 0.749, 0.754, 0.758, 0.763, 0.767, 0.772, 0.776, 0.781,
  0.785, 0.789, 0.793, 0.797, 0.801, 0.805, 0.809, 0.813, 0.817, 0.821,
  0.825, 0.828, 0.832, 0.836, 0.839, 0.843, 0.847, 0.850, 0.854, 0.857,
  0.861, 0.864, 0.868, 0.871, 0.874, 0.878, 0.881, 0.885, 0.888, 0.891,
  0.895, 0.898, 0.902, 0.905, 0.909, 0.912, 0.916, 0.919, 0.923, 0.927,
  0.930, 0.934, 0.938, 0.942, 0.947, 0.952, 0.957, 0.962, 0.969, 0.979,
];

export const NEG: number[] = [
  0.021, 0.031, 0.038, 0.043, 0.048, 0.053, 0.058, 0.062, 0.066, 0.070,
  0.073, 0.077, 0.081, 0.084, 0.088, 0.091, 0.095, 0.098, 0.102, 0.105,
  0.109, 0.112, 0.115, 0.119, 0.122, 0.126, 0.129, 0.132, 0.136, 0.139,
  0.143, 0.146, 0.150, 0.153, 0.157, 0.161, 0.164, 0.168, 0.172, 0.175,
  0.179, 0.183, 0.187, 0.191, 0.195, 0.199, 0.203, 0.207, 0.211, 0.215,
  0.219, 0.224, 0.228, 0.233, 0.237, 0.242, 0.246, 0.251, 0.256, 0.261,
  0.266, 0.271, 0.276, 0.282, 0.287, 0.293, 0.298, 0.304, 0.310, 0.316,
  0.322, 0.329, 0.335, 0.342, 0.349, 0.356, 0.364, 0.371, 0.379, 0.388,
  0.396, 0.405, 0.414, 0.424, 0.434, 0.444, 0.455, 0.467, 0.480, 0.493,
  0.507, 0.523, 0.539, 0.558, 0.578, 0.602, 0.630, 0.663, 0.709, 0.785,
];

export const RATIOS = [1, 4, 9, 99] as const;
export const N_POS = POS.length;
export const N_NEG_POOL = NEG.length;

export type Counts = { tp: number; fn: number; fp: number; tn: number };

/** Confusion-matrix counts when every score at or above t is called positive. */
export function counts(t: number, r: number): Counts {
  const tp = POS.filter((s) => s >= t).length;
  const fpPool = NEG.filter((s) => s >= t).length;
  return { tp, fn: N_POS - tp, fp: fpPool * r, tn: (N_NEG_POOL - fpPool) * r };
}

export type Metrics = {
  accuracy: number;
  precision: number | null; // null when nothing is predicted positive
  recall: number;
  specificity: number;
  fpr: number;
  f1: number | null; // null when 2TP + FP + FN = 0 (cannot happen here: positives exist)
  baseline: number; // accuracy of always predicting the larger class
};

export function metrics(c: Counts): Metrics {
  const n = c.tp + c.fn + c.fp + c.tn;
  const pos = c.tp + c.fn;
  const neg = c.fp + c.tn;
  const predPos = c.tp + c.fp;
  const d = 2 * c.tp + c.fp + c.fn;
  return {
    accuracy: (c.tp + c.tn) / n,
    precision: predPos > 0 ? c.tp / predPos : null,
    recall: c.tp / pos,
    specificity: c.tn / neg,
    fpr: c.fp / neg,
    f1: d > 0 ? (2 * c.tp) / d : null,
    baseline: Math.max(pos, neg) / n,
  };
}

/** Distinct scores, largest first: the thresholds at which the ROC and PR curves change. */
export const THRESHOLDS: number[] = Array.from(new Set([...POS, ...NEG])).sort((a, b) => b - a);

export type RocPoint = { fpr: number; tpr: number };
/** ROC points from (0, 0) down through every distinct score threshold; the last point is (1, 1). */
export function rocPoints(): RocPoint[] {
  const pts: RocPoint[] = [{ fpr: 0, tpr: 0 }];
  for (const u of THRESHOLDS) {
    pts.push({ fpr: NEG.filter((s) => s >= u).length / N_NEG_POOL, tpr: POS.filter((s) => s >= u).length / N_POS });
  }
  return pts;
}

/** Area under the ROC curve by the trapezoid rule (the same number as the probability a random positive outscores a random negative, ties counting half). */
export function auc(): number {
  const p = rocPoints();
  let a = 0;
  for (let i = 1; i < p.length; i++) a += ((p[i].fpr - p[i - 1].fpr) * (p[i].tpr + p[i - 1].tpr)) / 2;
  return a;
}

/** The same number by comparing every positive with every negative. */
export function aucByPairs(): number {
  let wins = 0;
  for (const p of POS) for (const n of NEG) wins += p > n ? 1 : p === n ? 0.5 : 0;
  return wins / (N_POS * N_NEG_POOL);
}

export type PrPoint = { recall: number; precision: number };
/** Precision-recall points at every distinct score threshold, for r negatives per pool negative. */
export function prPoints(r: number): PrPoint[] {
  return THRESHOLDS.map((u) => {
    const c = counts(u, r);
    return { recall: c.tp / N_POS, precision: c.tp / (c.tp + c.fp) };
  });
}

/** Average precision as scikit-learn defines it: the sum over thresholds of (recall step) x (precision at that threshold). */
export function averagePrecision(r: number): number {
  let prev = 0;
  let ap = 0;
  for (const p of prPoints(r)) {
    ap += (p.recall - prev) * p.precision;
    prev = p.recall;
  }
  return ap;
}

/** Share of positives among all examples. */
export const positiveRate = (r: number) => N_POS / (N_POS + N_NEG_POOL * r);
