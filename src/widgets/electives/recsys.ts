// P11.3: the maths behind the movie embedding explorer. The data are SYNTHETIC (see recsysData.json "license").
// Score of user u for movie i:  mu + b_i + b_u + p_u . q_i  (Koren, Bell and Volinsky 2009, Equation 4).
import data from './recsysData.json' with { type: 'json' };

export type Movie = { t: string; g: number; b: number; q: [number, number]; n: number };
export type UserRow = { b: number; p: [number, number]; r: [number, number][] };
export type Fit = { b: number; p: [number, number] };

export const MU: number = data.mu;
export const LAMBDA: number = data.lambda;
export const GENRES: string[] = data.genres;
export const MOVIES = data.movies as Movie[];
export const USERS = data.users as UserRow[];
export const EVAL = data.eval as Record<string, number>;
export const N_MOVIES = MOVIES.length;
export const N_USERS = USERS.length;
export const N_RATINGS: number = data.n_ratings;
export const TOP_K = 5;

export const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
export const norm = (a: number[]) => Math.sqrt(dot(a, a));

/** Solve the 3x3 ridge system  (X'X + lambda I) w = X'y  with rows X_i = [1, q_i], y_i = r - mu - b_i.
 * This is the same least-squares step that ALS uses for one user. No ratings gives w = 0. */
export function fitUser(ratings: [number, number][], lam = LAMBDA): Fit {
  const A = [[lam, 0, 0], [0, lam, 0], [0, 0, lam]];
  const y = [0, 0, 0];
  for (const [i, r] of ratings) {
    const x = [1, MOVIES[i].q[0], MOVIES[i].q[1]];
    const t = r - MU - MOVIES[i].b;
    for (let a = 0; a < 3; a++) {
      y[a] += x[a] * t;
      for (let c = 0; c < 3; c++) A[a][c] += x[a] * x[c];
    }
  }
  // Gaussian elimination with partial pivoting
  const m = A.map((row, a) => [...row, y[a]]);
  for (let c = 0; c < 3; c++) {
    let piv = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[piv][c])) piv = r;
    [m[c], m[piv]] = [m[piv], m[c]];
    for (let r = c + 1; r < 3; r++) {
      const f = m[r][c] / m[c][c];
      for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k];
    }
  }
  const w = [0, 0, 0];
  for (let r = 2; r >= 0; r--) {
    let s = m[r][3];
    for (let k = r + 1; k < 3; k++) s -= m[r][k] * w[k];
    w[r] = s / m[r][r];
  }
  return { b: w[0], p: [w[1], w[2]] };
}

export const interaction = (f: Fit, i: number) => dot(f.p, MOVIES[i].q);
export const score = (f: Fit, i: number) => MU + MOVIES[i].b + f.b + interaction(f, i);

/** Movie indices the user has not rated, best score first (ties by index). */
export function recommend(f: Fit, rated: Set<number>, k = TOP_K): number[] {
  const idx: number[] = [];
  for (let i = 0; i < N_MOVIES; i++) if (!rated.has(i)) idx.push(i);
  idx.sort((a, b) => score(f, b) - score(f, a) || a - b);
  return idx.slice(0, k);
}

export function cosine(i: number, j: number) {
  return dot(MOVIES[i].q, MOVIES[j].q) / (norm(MOVIES[i].q) * norm(MOVIES[j].q));
}

/** The k other movies whose factor vectors point most nearly the same way (largest cosine). */
export function neighbours(i: number, k = 4): { j: number; cos: number }[] {
  const out: { j: number; cos: number }[] = [];
  for (let j = 0; j < N_MOVIES; j++) if (j !== i) out.push({ j, cos: cosine(i, j) });
  out.sort((a, b) => b.cos - a.cos || a.j - b.j);
  return out.slice(0, k);
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : 0);

/** Two example "you" profiles used by the preset buttons: ratings as [movie index, stars]. */
export const PRESETS: Record<string, [number, number][]> = {
  space: [[0, 5], [1, 5], [2, 4], [20, 1], [30, 1], [40, 2]],
  comedy: [[24, 5], [25, 5], [26, 4], [0, 2], [12, 1], [36, 2]],
};
