// P5.14: logic of the click-to-segment toy. It imitates the interface of SAM (prompts in, three candidate masks out),
// not its network: the candidate masks are precomputed from a hand-made hierarchy (part, object, whole) of a drawn scene.
import spec from './foundationScene.json' with { type: 'json' };

export const W: number = spec.w;
export const H: number = spec.h;
export const CELL = 10; // svg units per cell

type Shape = { label: string; type: string; box?: number[]; c?: number[]; r?: number; apex?: number[]; y1?: number; half?: number };
const shapes = spec.shapes as Shape[];
const labelsInfo = spec.labels as Record<string, { name: string; color: string }>;
const groups = spec.groups as Record<string, { name: string; members: string[] }>;
const levels = spec.levels as Record<string, string[]>;

function inside(sh: Shape, x: number, y: number): boolean {
  if (sh.type === 'rect') { const b = sh.box!; return b[0] <= x && x < b[2] && b[1] <= y && y < b[3]; }
  if (sh.type === 'circle') { const c = sh.c!; return (x - c[0]) ** 2 + (y - c[1]) ** 2 <= sh.r! ** 2; }
  const [ax, ay] = sh.apex!;
  if (!(ay <= y && y < sh.y1!)) return false;
  const hw = ((y - ay) / (sh.y1! - ay)) * sh.half!;
  return Math.abs(x - ax) <= hw;
}

/** label id of every cell, row by row */
export const LABELS: string[] = (() => {
  const out: string[] = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    let lab = '';
    for (const sh of shapes) if (inside(sh, c + 0.5, r + 0.5)) lab = sh.label;
    out.push(lab);
  }
  return out;
})();

export const labelAt = (c: number, r: number): string => LABELS[r * W + c];
export const displayName = (id: string): string => (groups[id]?.name ?? labelsInfo[id]?.name ?? id);

const cache = new Map<string, Uint8Array>();
/** 1 for every cell of the named label or group */
export function maskOf(name: string): Uint8Array {
  let m = cache.get(name);
  if (m) return m;
  const members = groups[name]?.members ?? [name];
  m = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) if (members.includes(LABELS[i])) m[i] = 1;
  cache.set(name, m);
  return m;
}
export const area = (m: Uint8Array): number => { let s = 0; for (let i = 0; i < m.length; i++) s += m[i]; return s; };

export function iou(a: Uint8Array, b: Uint8Array): number {
  let i = 0, u = 0;
  for (let k = 0; k < a.length; k++) { i += a[k] & b[k]; u += a[k] | b[k]; }
  return u === 0 ? 0 : i / u;
}

export type Candidate = { level: 0 | 1 | 2; name: string; mask: Uint8Array; area: number };

/** the three candidate masks for a click on cell (c, r): smallest, middle, largest. They can coincide. */
export function candidatesAt(c: number, r: number): Candidate[] {
  const lv = levels[labelAt(c, r)];
  return lv.map((name, i) => ({ level: i as 0 | 1 | 2, name: displayName(name), mask: maskOf(name), area: area(maskOf(name)) }));
}

export type Extra = { c: number; r: number; kind: 'plus' | 'minus' };

/** a candidate is kept if it holds every "include" point and none of the "exclude" points */
export function keeps(cand: Candidate, extras: Extra[]): boolean {
  return extras.every((e) => (cand.mask[e.r * W + e.c] === 1) === (e.kind === 'plus'));
}

export type Box = [number, number, number, number]; // x0, y0, x1, y1 in cells, x1 and y1 exclusive

export function bboxOf(m: Uint8Array): Box {
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let i = 0; i < m.length; i++) if (m[i]) {
    const x = i % W, y = Math.floor(i / W);
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (x + 1 > x1) x1 = x + 1; if (y + 1 > y1) y1 = y + 1;
  }
  return [x0, y0, x1, y1];
}
export function boxIou(a: Box, b: Box): number {
  const iw = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const ih = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const inter = iw * ih;
  const u = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter;
  return u === 0 ? 0 : inter / u;
}

/** every distinct mask of the scene: each label and each group that appears in the hierarchy */
export function allMasks(): { name: string; mask: Uint8Array; area: number; box: Box }[] {
  const ids = new Set<string>();
  Object.values(levels).forEach((l) => l.forEach((n) => ids.add(n)));
  return [...ids].map((id) => { const mask = maskOf(id); return { name: displayName(id), mask, area: area(mask), box: bboxOf(mask) }; });
}

/** the three masks whose bounding box fits the drawn box best, best first (ties: the larger mask first) */
export function boxCandidates(box: Box): (Candidate & { boxIou: number })[] {
  return allMasks()
    .map((m) => ({ level: 0 as 0 | 1 | 2, name: m.name, mask: m.mask, area: m.area, boxIou: boxIou(box, m.box) }))
    .sort((a, b) => b.boxIou - a.boxIou || b.area - a.area)
    .slice(0, 3);
}

/** SVG path of the cells of a mask, one rectangle per run of cells in a row */
export function maskPath(m: Uint8Array): string {
  let d = '';
  for (let r = 0; r < H; r++) {
    let c = 0;
    while (c < W) {
      if (m[r * W + c]) {
        let e = c;
        while (e < W && m[r * W + e]) e++;
        d += `M${c * CELL} ${r * CELL}h${(e - c) * CELL}v${CELL}h${-(e - c) * CELL}z`;
        c = e;
      } else c++;
    }
  }
  return d;
}

/** the drawn scene: one path per label */
export const SCENE_PATHS: { id: string; color: string; d: string }[] = Object.keys(labelsInfo).map((id) => {
  const m = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) if (LABELS[i] === id) m[i] = 1;
  return { id, color: labelsInfo[id].color, d: maskPath(m) };
});
