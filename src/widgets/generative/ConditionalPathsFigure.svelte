<script lang="ts">
  // P8.12: the path that ONE noise point and ONE data point trace as time runs. Straight line of flow matching, (1 - t) eps + t x,
  // against the arc of a variance-preserving diffusion, sqrt(abar) x + sqrt(1 - abar) eps with abar(u) = exp(-(0.1 u + 9.95 u^2))
  // (the continuous version of the linear DDPM schedule, Song et al. 2021, Appendix C). Dots mark 10 equal time intervals.
  const E = [-2.2, 1.5]; // the noise point
  const X = [2.2, 1.5]; // the data point
  const ox = 160, oy = 78, k = 62, y0 = 1.5; // origin, pixels per unit, and the height of the chord
  const px = (p: number[]) => `${(ox + k * p[0]).toFixed(1)} ${(oy - k * (p[1] - y0)).toFixed(1)}`;
  const abar = (u: number) => Math.exp(-(0.1 * u + 9.95 * u * u));
  const flow = (t: number) => [(1 - t) * E[0] + t * X[0], (1 - t) * E[1] + t * X[1]];
  const vp = (u: number) => { const a = Math.sqrt(abar(u)), s = Math.sqrt(1 - abar(u)); return [a * X[0] + s * E[0], a * X[1] + s * E[1]]; };
  const steps = Array.from({ length: 11 }, (_, i) => i / 10);
  const fine = Array.from({ length: 101 }, (_, i) => i / 100);
  // time runs from noise to data for both: flow t = 0 -> 1, diffusion u = 1 -> 0
  const flowLine = `M${px(flow(0))}L${px(flow(1))}`;
  const vpCurve = fine.map((i, n) => `${n ? 'L' : 'M'}${px(vp(1 - i))}`).join('');
  const flowDots = steps.map((t) => flow(t));
  const vpDots = steps.map((t) => vp(1 - t));
  const d = (p: number[], r = 3.4) => `M${(ox + k * p[0] - r).toFixed(1)} ${(oy - k * (p[1] - y0)).toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const dia = (p: number[], r = 4.4) => { const x = ox + k * p[0], y = oy - k * (p[1] - y0); return `M${x.toFixed(1)} ${(y - r).toFixed(1)}L${(x + r).toFixed(1)} ${y.toFixed(1)}L${x.toFixed(1)} ${(y + r).toFixed(1)}L${(x - r).toFixed(1)} ${y.toFixed(1)}Z`; };
</script>

<svg viewBox="0 0 320 112" role="img" aria-label="One noise point at the left and one data point at the right. Flow matching joins them with a straight line and evenly spaced dots. The diffusion path is an arc that bends upwards, and its dots are bunched near the noise end and far apart near the data end.">
  <path d={flowLine} class="flow" />
  <path d={vpCurve} class="vp" />
  <path d={flowDots.map((p) => d(p)).join('')} class="fdots" />
  <path d={vpDots.map((p) => dia(p)).join('')} class="vdots" />
  <text x={ox + k * E[0] - 6} y={oy - k * (E[1] - y0) + 22} class="t">noise ε</text>
  <text x={ox + k * X[0] - 38} y={oy - k * (X[1] - y0) + 22} class="t">data x</text>
</svg>
<ul class="legend">
  <li><svg width="30" height="14" aria-hidden="true"><line x1="1" x2="29" y1="7" y2="7" class="flow" /><circle cx="15" cy="7" r="3.4" class="fdots" /></svg><span>flow matching: a straight line, dots 0.1 apart in time</span></li>
  <li><svg width="30" height="14" aria-hidden="true"><line x1="1" x2="29" y1="7" y2="7" class="vp" /><path d="M15 2.6L19.4 7L15 11.4L10.6 7Z" class="vdots" /></svg><span>diffusion noising of the same pair: a bent arc, dots 0.1 apart in time</span></li>
</ul>

<style>
  svg { display: block; width: 100%; max-width: 320px; margin: 0 auto; }
  .flow { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .vp { fill: none; stroke: var(--c-second); stroke-width: 2; stroke-dasharray: 7 4; }
  .fdots { fill: var(--c-value); stroke: var(--bg); stroke-width: 0.8; }
  .vdots { fill: var(--c-second); stroke: var(--bg); stroke-width: 0.8; }
  .t { fill: var(--text); font-size: 12.5px; font-family: var(--font-sans); }
  .legend { list-style: none; margin: 0.3rem 0.25rem 0; padding: 0; display: grid; gap: 0.25rem; font-size: 0.88rem; }
  .legend li { display: flex; align-items: center; gap: 0.5rem; }
  .legend svg { flex: none; width: 30px; max-width: none; margin: 0; }
</style>
