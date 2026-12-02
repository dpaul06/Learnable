// P5.11 helpers: boxes are [x1, y1, x2, y2] in pixels of a small drawn scene, y pointing down.

export type Box = [number, number, number, number];

export const boxArea = (b: Box) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);

export type IouParts = { iw: number; ih: number; inter: number; areaA: number; areaB: number; union: number; iou: number; hasOverlap: boolean };

/** Intersection over union of two boxes with the arithmetic parts. A box with no overlap has an intersection of 0. */
export function iouParts(a: Box, b: Box): IouParts {
  const iw = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const ih = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  const hasOverlap = iw > 0 && ih > 0;
  const inter = hasOverlap ? iw * ih : 0;
  const areaA = boxArea(a);
  const areaB = boxArea(b);
  const union = areaA + areaB - inter;
  return { iw, ih, inter, areaA, areaB, union, iou: union > 0 ? inter / union : 0, hasOverlap };
}

export const iouOf = (a: Box, b: Box) => iouParts(a, b).iou;

// ---------------------------------------------------------------------------------------------------------------------
// The NMS scene: a 160 x 100 picture with four drawn objects (two squares, two circles) and twelve predicted boxes.
export type Cls = 'circle' | 'square';
export type Obj = { cls: Cls; box: Box };
export type Pred = { cls: Cls; score: number; box: Box };

export const SCENE_W = 160;
export const SCENE_H = 100;

export const OBJECTS: Obj[] = [
  { cls: 'square', box: [14, 22, 54, 62] },
  { cls: 'circle', box: [34, 18, 74, 58] },
  { cls: 'circle', box: [44, 26, 84, 66] },
  { cls: 'square', box: [116, 30, 150, 64] },
];

// Listed from the highest score down; the number shown in the picture is the position in this list (1 = highest score).
export const PREDS: Pred[] = [
  { cls: 'square', score: 0.92, box: [15, 23, 55, 62] },
  { cls: 'square', score: 0.9, box: [117, 30, 150, 63] },
  { cls: 'circle', score: 0.88, box: [35, 19, 75, 58] },
  { cls: 'square', score: 0.81, box: [12, 20, 52, 61] },
  { cls: 'circle', score: 0.79, box: [45, 27, 85, 66] },
  { cls: 'circle', score: 0.67, box: [32, 15, 72, 56] },
  { cls: 'square', score: 0.58, box: [20, 28, 58, 66] },
  { cls: 'circle', score: 0.52, box: [48, 30, 86, 68] },
  { cls: 'square', score: 0.46, box: [112, 34, 148, 66] },
  { cls: 'square', score: 0.35, box: [36, 20, 74, 59] },
  { cls: 'circle', score: 0.31, box: [95, 60, 125, 92] },
  { cls: 'square', score: 0.22, box: [80, 8, 110, 30] },
];

export type Status = 'pending' | 'kept' | 'removed';
export type NmsStep = {
  kind: 'start' | 'keep' | 'compare' | 'done';
  status: Status[];
  cur: number; // index of the box being kept, or -1
  ious: Record<number, number>; // IoU of each compared box with the kept box
  removedBy: number[]; // for removed boxes, the kept box that removed them (else -1)
  text: string;
};

const clsName = (c: Cls) => c;
const f2 = (v: number) => v.toFixed(2);

/** Greedy NMS recorded step by step. Boxes are removed when their IoU with a kept box is strictly above thr.
 *  With perClass the classes are handled one after the other (circles, then squares); otherwise all boxes are in one group. */
export function nmsSteps(preds: Pred[], thr: number, perClass: boolean): NmsStep[] {
  const n = preds.length;
  const status: Status[] = Array(n).fill('pending');
  const removedBy: number[] = Array(n).fill(-1);
  const steps: NmsStep[] = [];
  const snap = (kind: NmsStep['kind'], cur: number, ious: Record<number, number>, text: string) =>
    steps.push({ kind, status: [...status], cur, ious: { ...ious }, removedBy: [...removedBy], text });
  const sorted = (idx: number[]) => [...idx].sort((a, b) => preds[b].score - preds[a].score || a - b);
  const all = preds.map((_, i) => i);
  const groups: { name: string; idx: number[] }[] = perClass
    ? (['circle', 'square'] as Cls[]).map((c) => ({ name: c, idx: all.filter((i) => preds[i].cls === c) }))
    : [{ name: 'all boxes', idx: all }];
  snap('start', -1, {}, perClass
    ? `Start: ${n} boxes. Per-class NMS handles each class on its own, circles first and then squares, always from the highest score down.`
    : `Start: ${n} boxes, sorted by score, highest first. All classes are mixed in one list.`);
  for (const g of groups) {
    let rest = sorted(g.idx);
    while (rest.length > 0) {
      const top = rest[0];
      status[top] = 'kept';
      snap('keep', top, {}, `Keep box ${top + 1} (${clsName(preds[top].cls)}, score ${f2(preds[top].score)}): it has the highest score among the ${rest.length} remaining${perClass ? ` ${g.name} boxes` : ''}.`);
      const others = rest.slice(1);
      const ious: Record<number, number> = {};
      const gone: number[] = [];
      for (const j of others) {
        const v = iouOf(preds[top].box, preds[j].box);
        ious[j] = v;
        if (v > thr) {
          status[j] = 'removed';
          removedBy[j] = top;
          gone.push(j);
        }
      }
      const msg =
        others.length === 0
          ? `Nothing is left to compare with box ${top + 1}.`
          : gone.length === 0
            ? `Compare the ${others.length} remaining boxes with box ${top + 1}. None has an IoU above ${f2(thr)}, so none is removed.`
            : `Compare the ${others.length} remaining boxes with box ${top + 1} and remove those with an IoU above ${f2(thr)}: ${gone.map((j) => `box ${j + 1} (IoU ${f2(ious[j])})`).join(', ')}.`;
      snap('compare', top, ious, msg);
      rest = others.filter((j) => status[j] === 'pending');
    }
  }
  const kept = status.filter((s) => s === 'kept').length;
  snap('done', -1, {}, `Done: ${kept} of ${n} boxes kept, ${n - kept} removed.`);
  return steps;
}

export const keptIndices = (steps: NmsStep[]) => {
  const last = steps[steps.length - 1];
  return last.status.map((s, i) => (s === 'kept' ? i : -1)).filter((i) => i >= 0);
};

// ---------------------------------------------------------------------------------------------------------------------
// Label placement: a short number for each predicted box, put at a corner where it does not cover another label.
export type LabelPos = { x: number; y: number };
export const LABEL_W = 10.5;
export const LABEL_H = 7.2;

export function placeLabels(preds: Pred[]): LabelPos[] {
  const placed: LabelPos[] = [];
  const hit = (a: LabelPos, b: LabelPos) => Math.abs(a.x - b.x) < LABEL_W + 0.5 && Math.abs(a.y - b.y) < LABEL_H + 0.5;
  for (const p of preds) {
    const [x1, y1, x2, y2] = p.box;
    const cands: LabelPos[] = [];
    // left edge of the label (x) and top edge (y); inside corners first, then outside corners, then edge midpoints
    const xs = [x1 + 0.5, x2 - LABEL_W - 0.5, (x1 + x2 - LABEL_W) / 2];
    const ys = [y1 + 0.5, y2 - LABEL_H - 0.5, (y1 + y2 - LABEL_H) / 2];
    for (const y of [ys[0], ys[1]]) for (const x of [xs[0], xs[1]]) cands.push({ x, y });
    for (const y of [y1 - LABEL_H, y2 + 0.5]) for (const x of [xs[0], xs[1], xs[2]]) cands.push({ x, y });
    for (const y of [ys[0] + 8, ys[1] - 8, ys[2]]) for (const x of [xs[0] + 10, xs[1] - 10, xs[2]]) cands.push({ x, y });
    const ok = (c: LabelPos) => c.x >= 0 && c.y >= 0 && c.x + LABEL_W <= SCENE_W && c.y + LABEL_H <= SCENE_H;
    const pick = cands.find((c) => ok(c) && !placed.some((q) => hit(c, q))) ?? cands.find(ok) ?? cands[0];
    placed.push(pick);
  }
  return placed;
}
