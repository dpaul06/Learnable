// P3.B4: forest voting, kept apart from the Svelte file so tests can check it. The trees come from forestData.ts.
import { GRID, TRAIN_X, TRAIN_Y, TEST_X, TEST_Y, FORESTS } from './forestData';

export type Mode = 'bag' | 'rf';
export const MAX_TREES = 100;

/** Class (0 or 1) that one tree gives to the point (px, py). A tree is a flat list of 5-number nodes. */
export function treePredict(tree: number[], px: number, py: number): number {
  let k = 0;
  for (;;) {
    const f = tree[5 * k];
    if (f < 0) return tree[5 * k + 4];
    k = (f === 0 ? px : py) <= tree[5 * k + 1] ? tree[5 * k + 2] : tree[5 * k + 3];
  }
}

/** Number of the first B trees that vote for class 1, at every grid cell (row by row, y from the bottom). */
export function gridVotes(mode: Mode, B: number): Uint8Array {
  const { x0, dx, nx, y0, dy, ny } = GRID;
  const out = new Uint8Array(nx * ny);
  const trees = FORESTS[mode].trees;
  for (let b = 0; b < B; b++) {
    const t = trees[b];
    for (let j = 0; j < ny; j++) {
      const py = y0 + dy * (j + 0.5);
      for (let i = 0; i < nx; i++) out[j * nx + i] += treePredict(t, x0 + dx * (i + 0.5), py);
    }
  }
  return out;
}

/** Class 1 only when strictly more than half of the B trees vote for it (a tie goes to class 0, as in scikit-learn). */
export const voteClass = (votes: number, B: number) => (2 * votes > B ? 1 : 0);

export type Scores = { train: number; test: number; oob: number; oobCovered: number; one: number };

export function scores(mode: Mode, B: number): Scores {
  const F = FORESTS[mode];
  const n = TRAIN_X.length;
  const trVotes = new Array(n).fill(0);
  const oobVotes = new Array(n).fill(0);
  const oobN = new Array(n).fill(0);
  const teVotes = new Array(TEST_X.length).fill(0);
  let one = 0;
  for (let b = 0; b < B; b++) {
    const t = F.trees[b];
    const bag = F.inbag[b];
    for (let i = 0; i < n; i++) {
      const p = treePredict(t, TRAIN_X[i][0], TRAIN_X[i][1]);
      trVotes[i] += p;
      if (bag[i] === '0') {
        oobVotes[i] += p;
        oobN[i] += 1;
      }
    }
    for (let i = 0; i < TEST_X.length; i++) {
      const p = treePredict(t, TEST_X[i][0], TEST_X[i][1]);
      teVotes[i] += p;
      if (b === 0 && p === TEST_Y[i]) one += 1;
    }
  }
  let tr = 0, oob = 0, cov = 0, te = 0;
  for (let i = 0; i < n; i++) {
    if (voteClass(trVotes[i], B) === TRAIN_Y[i]) tr += 1;
    if (oobN[i] > 0) {
      cov += 1;
      if (voteClass(oobVotes[i], oobN[i]) === TRAIN_Y[i]) oob += 1;
    }
  }
  for (let i = 0; i < TEST_X.length; i++) if (voteClass(teVotes[i], B) === TEST_Y[i]) te += 1;
  return { train: tr / n, test: te / TEST_X.length, oob: cov ? oob / cov : NaN, oobCovered: cov, one: one / TEST_X.length };
}
