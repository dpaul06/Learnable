// P4.5: the small network of the lesson, 3 -> 4 (ReLU) -> 2 (softmax), on a batch of up to N = 4 examples.
// All numbers are made up for teaching. The forward pass is written with the row-batch convention
// (rows of X are examples): Z1 = X W1^T + b1, H1 = ReLU(Z1), Z2 = H1 W2^T + b2, P = softmax(Z2, along each row).

export type Mat = number[][];

export const X_ALL: Mat = [[1, 0, -1], [2, 1, 0], [0, 1, 2], [1, 1, 1]];
export const W1: Mat = [[1, -1, 0], [0, 1, 1], [1, 1, -1], [-1, 0, 1]]; // shape (4, 3) = (d_out, d_in)
export const B1 = [0, 1, -1, 0];
export const W2: Mat = [[1, 0, 1, -1], [-1, 1, 0, 1]]; // shape (2, 4)
export const B2 = [0, 0.5];
export const Y = [0, 1, 1, 1]; // true class of each example (made up)

export const T = (M: Mat): Mat => M[0].map((_, j) => M.map((r) => r[j]));
export const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);

/** Row-batch layer: X (N, d_in) times W^T (d_in, d_out) plus b (d_out,), the bias added to every row. */
export function layer(X: Mat, W: Mat, b: number[]): Mat {
  return X.map((x) => W.map((w, j) => dot(x, w) + b[j]));
}
export const relu = (Z: Mat): Mat => Z.map((r) => r.map((v) => Math.max(0, v)));
export function softmaxRows(Z: Mat): Mat {
  return Z.map((r) => {
    const m = Math.max(...r);
    const e = r.map((v) => Math.exp(v - m));
    const s = e.reduce((a, v) => a + v, 0);
    return e.map((v) => v / s);
  });
}

export function forward(n: number) {
  const X = X_ALL.slice(0, n);
  const Z1 = layer(X, W1, B1);
  const H1 = relu(Z1);
  const Z2 = layer(H1, W2, B2);
  const P = softmaxRows(Z2);
  const loss = P.map((p, i) => -Math.log(p[Y[i]]));
  const mean = loss.reduce((a, v) => a + v, 0) / n;
  return { X, Z1, H1, Z2, P, loss, mean };
}

/** Number text with a true minus sign. fixed: always `dec` decimals; otherwise whole numbers plainly and others trimmed. */
export function fmtCell(v: number, dec = 2, fixed = false): string {
  if (Math.abs(v) < 0.5 * 10 ** -dec) v = 0;
  const s = fixed ? v.toFixed(dec) : Number.isInteger(v) ? String(v) : v.toFixed(dec).replace(/0+$/, '').replace(/\.$/, '');
  return s.replace('-', '−');
}
