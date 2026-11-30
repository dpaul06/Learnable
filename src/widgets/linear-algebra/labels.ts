// Label placement for arrow plots: put each label next to its anchor, but never outside the plot,
// never on top of an axis number, and never on top of another label.
import type { Scales } from '../kit/Plot.svelte';
import { niceTicks } from '../kit/math';

export type Rect = { l: number; t: number; r: number; b: number };
export type Anchor = { x: number; y: number; ang: number };
export type LabelIn = { text: string; x: number; y: number; ang: number; size?: number; /** other anchors to try, in order, when nothing is free at the main one */ alt?: Anchor[] };
export type LabelOut = { text: string; x: number; y: number; rect: Rect };

const hit = (p: Rect, q: Rect, pad = 0) => p.l < q.r + pad && p.r > q.l - pad && p.t < q.b + pad && p.b > q.t - pad;

/** Where Plot.svelte draws its axis numbers (same tick rules, axes through the origin), as pixel rectangles. */
export function tickRects(s: Scales, x: [number, number], y: [number, number]): Rect[] {
  const out: Rect[] = [];
  const cw = 8; // generous width of one character of the 11.5 px axis numbers (wide fonts such as DejaVu Sans need about 7.4)
  const ax = x[0] < 0 && x[1] > 0 ? s.sx(0) : s.box.left;
  const ay = y[0] < 0 && y[1] > 0 ? s.sy(0) : s.box.bottom;
  const num = (t: number) => String(+t.toFixed(10)).replace('-', '−');
  for (const t of niceTicks(x[0], x[1], Math.max(3, Math.round(s.width / 70)))) {
    if (t === 0) continue;
    const w = num(t).length * cw;
    const base = Math.min(ay + 16, s.height - 4);
    out.push({ l: s.sx(t) - w / 2, r: s.sx(t) + w / 2, t: base - 11, b: base + 3 });
  }
  for (const t of niceTicks(y[0], y[1], Math.max(3, Math.round(s.height / 55)))) {
    if (t === 0) continue;
    const w = num(t).length * cw;
    const right = Math.max(ax - 6, 12);
    out.push({ l: right - w, r: right, t: s.sy(t) - 7, b: s.sy(t) + 5 });
  }
  // Plot.svelte also draws the axis names (xLabel at the right end of the x-axis, yLabel at the top of the y-axis).
  // Reserve a generous box for each (up to about 4 characters of 13 px italic text).
  out.push({ l: s.box.right - 40, r: s.box.right, t: Math.min(ay - 6, s.height - 4) - 13, b: Math.min(ay - 6, s.height - 4) + 3 });
  out.push({ l: ax + 4, r: ax + 46, t: s.box.top, b: s.box.top + 16 });
  return out;
}

/** `soft` areas are avoided when some free spot exists, and ignored otherwise. */
export function placeLabels(items: LabelIn[], s: Scales, avoid: Rect[], soft: Rect[] = []): LabelOut[] {
  const placed: LabelOut[] = [];
  const inset = 4;
  const inside = (r: Rect) => r.l >= s.box.left + inset && r.r <= s.box.right - inset && r.t >= s.box.top + inset && r.b <= s.box.bottom - inset;
  for (const it of items) {
    const size = it.size ?? 16;
    const w = it.text.length * size * 0.7 + 4; // 0.7 em per character covers wide fonts (DejaVu Sans) as well as narrow ones
    const h = size + 3;
    const make = (an: Anchor, ang: number, dist: number): LabelOut => {
      const ux = Math.cos(ang), uy = Math.sin(ang);
      const cx = an.x + ux * dist + (ux * w) / 2;
      const cy = an.y + uy * dist + (uy * h) / 2;
      return { text: it.text, x: cx, y: cy + size * 0.35, rect: { l: cx - w / 2, r: cx + w / 2, t: cy - h / 2, b: cy + h / 2 } };
    };
    const offsets = [0, 40, -40, 80, -80, 120, -120, 160, 180].map((d) => (d * Math.PI) / 180);
    let pick: LabelOut | undefined;
    for (const an of [{ x: it.x, y: it.y, ang: it.ang }, ...(it.alt ?? [])]) {
      for (const useSoft of soft.length ? [true, false] : [false]) {
        for (const dist of [14, 24, 36]) {
          for (const o of offsets) {
            const c = make(an, an.ang + o, dist);
            if (inside(c.rect) && !avoid.some((r) => hit(c.rect, r, 2)) && !(useSoft && soft.some((r) => hit(c.rect, r, 2))) && !placed.some((p) => hit(c.rect, p.rect, 2))) { pick = c; break; }
          }
          if (pick) break;
        }
        if (pick) break;
      }
      if (pick) break;
    }
    if (!pick) {
      // Nothing free close by: look farther out, in every direction, before giving up.
      const ok = (c: LabelOut) => inside(c.rect) && !avoid.some((r) => hit(c.rect, r, 2)) && !placed.some((p) => hit(c.rect, p.rect, 2));
      search: for (const dist of [50, 70, 95, 125, 160]) {
        for (let k = 0; k < 16; k++) {
          const c = make({ x: it.x, y: it.y, ang: it.ang }, it.ang + (k * Math.PI) / 8, dist);
          if (ok(c)) { pick = c; break search; }
        }
      }
    }
    if (!pick) {
      // Nothing is free: keep it inside the plot at least.
      const c = make({ x: it.x, y: it.y, ang: it.ang }, it.ang, 14);
      const dx = Math.max(0, s.box.left + inset - c.rect.l) - Math.max(0, c.rect.r - (s.box.right - inset));
      const dy = Math.max(0, s.box.top + inset - c.rect.t) - Math.max(0, c.rect.b - (s.box.bottom - inset));
      pick = { ...c, x: c.x + dx, y: c.y + dy, rect: { l: c.rect.l + dx, r: c.rect.r + dx, t: c.rect.t + dy, b: c.rect.b + dy } };
    }
    placed.push(pick);
  }
  return placed;
}
