// Singular value decompositions for the P1.B13 widgets.
//  - svd2: closed-form SVD of a 2x2 matrix A = U diag(s1, s2) V^T (U, V are 2x2 orthogonal).
//  - jacobiSvd: one-sided Jacobi SVD of a small dense matrix (used for the 64 x 64 picture).
//  - makePicture: the procedural 64 x 64 grayscale picture (no image file is shipped).

export type V = { x: number; y: number };

export type Svd2 = {
  s1: number;
  s2: number;
  /** angle of the rotation V^T (counterclockwise, radians): V^T = Rot(theta) */
  theta: number;
  /** angle of the rotation inside U (radians): U = Rot(phi) diag(1, refl ? -1 : 1) */
  phi: number;
  /** true when det A < 0, so that U is a reflection */
  refl: boolean;
  v1: V;
  v2: V;
  u1: V;
  u2: V;
  kind: 'zero' | 'rank1' | 'equal' | 'rank2';
};

/**
 * A = [[a, b], [c, d]] = Rot(phi) diag(s1, s2signed) Rot(theta), found from the sums and differences of the
 * entries (E, F, G, H below); s2signed is negative when det A < 0, and then the sign is moved into U.
 * The classification uses a tolerance relative to the largest singular value, so exact-on-paper cases such as
 * rank 1 or a rotation are recognised despite rounding.
 */
export function svd2(a: number, b: number, c: number, d: number): Svd2 {
  const E = (a + d) / 2, F = (a - d) / 2, G = (c + b) / 2, H = (c - b) / 2;
  const Q = Math.hypot(E, H), R = Math.hypot(F, G);
  const s1 = Q + R;
  const s2signed = Q - R;
  const a1 = Math.atan2(G, F), a2 = Math.atan2(H, E);
  const theta = (a2 - a1) / 2, phi = (a2 + a1) / 2;
  const tol = 1e-9 * s1;
  const s2 = Math.abs(s2signed);
  const refl = s1 > 0 && s2signed < -tol;
  const v1 = { x: Math.cos(theta), y: -Math.sin(theta) };
  const v2 = { x: Math.sin(theta), y: Math.cos(theta) };
  const u1 = { x: Math.cos(phi), y: Math.sin(phi) };
  const sg = refl ? -1 : 1;
  const u2 = { x: -sg * Math.sin(phi), y: sg * Math.cos(phi) };
  const kind = s1 <= 1e-12 ? 'zero' : s2 <= tol ? 'rank1' : Math.abs(s1 - s2) <= tol ? 'equal' : 'rank2';
  return { s1, s2: s2 <= tol ? 0 : s2, theta, phi, refl, v1, v2, u1, u2, kind };
}

/** the 2x2 matrix (row-major [m11, m12, m21, m22]) of the factorisation after `stage` (0 to 3, fractions allowed) */
export function stageMatrix(f: Svd2, stage: number): [number, number, number, number] {
  const rot = (t: number): [number, number, number, number] => [Math.cos(t), -Math.sin(t), Math.sin(t), Math.cos(t)];
  const mul = (p: number[], q: number[]): [number, number, number, number] => [
    p[0] * q[0] + p[1] * q[2], p[0] * q[1] + p[1] * q[3],
    p[2] * q[0] + p[3] * q[2], p[2] * q[1] + p[3] * q[3],
  ];
  const t1 = Math.min(1, Math.max(0, stage));
  const t2 = Math.min(1, Math.max(0, stage - 1));
  const t3 = Math.min(1, Math.max(0, stage - 2));
  let m = rot(f.theta * t1);
  m = mul([1 + (f.s1 - 1) * t2, 0, 0, 1 + (f.s2 - 1) * t2], m);
  // U: the rotation by phi (turned gradually) after the flip (done gradually when det < 0)
  const flip = f.refl ? 1 - 2 * t3 : 1;
  m = mul(rot(f.phi * t3), mul([1, 0, 0, flip], m));
  return m;
}

/**
 * One-sided Jacobi SVD of an m x n matrix (m >= n), stored row by row. It rotates pairs of columns until all
 * columns are perpendicular; then the column norms are the singular values. Returns W = U diag(s) (columns are
 * s_j u_j, sorted by decreasing s_j), V (n x n, columns v_j) and s. Then A = W V^T and A_k = sum_{j<k} W[:, j] V[:, j]^T.
 */
export function jacobiSvd(A: number[][], sweeps = 60) {
  const m = A.length, n = A[0].length;
  const W = A.map((r) => r.slice());
  const V = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sw = 0; sw < sweeps; sw++) {
    let rotated = false;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        let al = 0, be = 0, ga = 0;
        for (let i = 0; i < m; i++) { al += W[i][p] * W[i][p]; be += W[i][q] * W[i][q]; ga += W[i][p] * W[i][q]; }
        if (Math.abs(ga) <= 1e-15 * Math.sqrt(al * be) || ga === 0) continue;
        rotated = true;
        const zeta = (be - al) / (2 * ga);
        const t = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const cs = 1 / Math.sqrt(1 + t * t), sn = cs * t;
        for (let i = 0; i < m; i++) { const x = W[i][p], y = W[i][q]; W[i][p] = cs * x - sn * y; W[i][q] = sn * x + cs * y; }
        for (let i = 0; i < n; i++) { const x = V[i][p], y = V[i][q]; V[i][p] = cs * x - sn * y; V[i][q] = sn * x + cs * y; }
      }
    }
    if (!rotated) break;
  }
  const norms = Array.from({ length: n }, (_, j) => Math.sqrt(W.reduce((s, r) => s + r[j] * r[j], 0)));
  const order = norms.map((_, j) => j).sort((x, y) => norms[y] - norms[x]);
  return {
    s: order.map((j) => norms[j]),
    W: W.map((r) => order.map((j) => r[j])),
    V: V.map((r) => order.map((j) => r[j])),
  };
}

export const PIC_N = 64;

/** The picture: a house, a sun and a tree, 64 x 64 pixels, grey levels 0..255, made only from whole numbers. */
export function makePicture(): number[][] {
  const N = PIC_N;
  const im: number[][] = [];
  for (let r = 0; r < N; r++) {
    const row: number[] = [];
    for (let c = 0; c < N; c++) {
      let v = r < 40 ? 120 + 2 * r : 70 + Math.floor((c * 20) / N); // sky (brighter towards the horizon), ground
      if ((r - 12) ** 2 + (c - 50) ** 2 <= 49) v = 250; // sun
      if (r >= 28 && r < 52 && c >= 14 && c < 40) v = 150; // house
      if (r >= 14 && r < 28 && Math.abs(c - 26) <= r - 14 && Math.abs(c - 26) <= 13) v = 40; // roof
      if (r >= 40 && r < 52 && c >= 24 && c < 30) v = 30; // door
      if (r >= 32 && r < 38 && ((c >= 17 && c < 23) || (c >= 31 && c < 37))) v = 235; // windows
      if (r >= 44 && r < 52 && c >= 52 && c < 55) v = 50; // trunk
      if ((r - 36) ** 2 + (c - 54) ** 2 <= 64 && r < 45) v = 95; // crown
      row.push(v);
    }
    im.push(row);
  }
  return im;
}
