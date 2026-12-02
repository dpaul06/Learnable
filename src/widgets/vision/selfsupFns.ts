// P5.16 helpers: the stored embeddings of the tiny contrastive run (made by tests/data/P5.16-train.py) and the loss computed from them
// in the browser. A snapshot is 16 numbers (x, y of 4 first views, then of 4 second views) followed by the stored loss.
import data from './selfsupData.json';

export const N = 4; // images
export const NAMES = ['circle', 'square', 'triangle', 'cross'];
export type RunKey = '0.1' | '0.5' | '1' | 'pos';
export const STEP_EVERY: number = data.step_every;
const runs = data.runs as Record<RunKey, number[][]>;
export const SNAPSHOTS = runs['0.5'].length;
export const MAX_STEP = (SNAPSHOTS - 1) * STEP_EVERY;

export type Pt = { img: number; view: 0 | 1; x: number; y: number; deg: number };

export function snapshot(key: RunKey, idx: number): { pts: Pt[]; storedLoss: number } {
  const s = runs[key][idx];
  const pts: Pt[] = [];
  for (let v = 0; v < 2; v++)
    for (let i = 0; i < N; i++) {
      const k = (v * N + i) * 2;
      pts.push({ img: i, view: v as 0 | 1, x: s[k], y: s[k + 1], deg: (Math.atan2(s[k + 1], s[k]) * 180) / Math.PI });
    }
  return { pts, storedLoss: s[16] };
}

const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;

/** NT-Xent over the 2N views (SimCLR): for each view, softmax over the other 2N-1 views, target = its partner. Mean over all views. */
export function ntXent(pts: Pt[], tau: number): number {
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    let denom = 0;
    let pos = 0;
    for (let j = 0; j < pts.length; j++) {
      if (j === i) continue;
      const e = Math.exp(dot(pts[i], pts[j]) / tau);
      denom += e;
      if (pts[j].img === pts[i].img) pos = e;
    }
    total += -Math.log(pos / denom);
  }
  return total / pts.length;
}

export function stats(pts: Pt[]) {
  let pSum = 0, pN = 0, nSum = 0, nN = 0;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const c = dot(pts[i], pts[j]);
      if (pts[i].img === pts[j].img) { pSum += c; pN++; } else { nSum += c; nN++; }
    }
  return { pos: pSum / pN, neg: nSum / nN };
}

/** Spread of the four image centres in degrees: the largest gap-free arc is 360 minus the largest gap between sorted angles. */
export function arcCovered(pts: Pt[]): number {
  const a = pts.map((p) => (p.deg + 360) % 360).sort((x, y) => x - y);
  let maxGap = 0;
  for (let i = 0; i < a.length; i++) maxGap = Math.max(maxGap, (i + 1 < a.length ? a[i + 1] : a[0] + 360) - a[i]);
  return 360 - maxGap;
}

/** Label angles pushed apart to at least `min` degrees, keeping their order around the circle. */
export function spreadLabels(degs: number[], min: number): number[] {
  const idx = degs.map((d, i) => i).sort((a, b) => degs[a] - degs[b]);
  const pos = idx.map((i) => degs[i]);
  for (let it = 0; it < 60; it++) {
    for (let k = 0; k < pos.length; k++) {
      const nxt = (k + 1) % pos.length;
      let gap = pos[nxt] - pos[k] + (nxt === 0 ? 360 : 0);
      if (gap < min) {
        const push = (min - gap) / 2;
        pos[k] -= push;
        pos[nxt] += push;
      }
    }
  }
  const out = new Array(degs.length).fill(0);
  idx.forEach((i, k) => (out[i] = pos[k]));
  return out;
}
