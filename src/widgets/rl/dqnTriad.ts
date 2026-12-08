// P9.5: the two-state example of Sutton and Barto (Section 11.2) behind the deadly triad.
// Two states have estimated values w and 2w (one weight, features 1 and 2). The only transition is the first state -> the second state
// with reward 0, and it is the ONLY one ever updated (off-policy: other transitions are never trained on). The TD error is
// delta = 0 + gamma*(2w) - w, the semi-gradient update is w <- w + alpha*delta*1.
// With a "target network" the value of the next state comes from a frozen copy wMinus that is refreshed every C updates.

export type TriadRun = { w: number[]; wMinus: number[] };

export function runTriad(opts: { gamma: number; alpha: number; target: boolean; C?: number; w0?: number; updates?: number }): TriadRun {
  const { gamma, alpha, target } = opts;
  const C = opts.C ?? 10;
  const updates = opts.updates ?? 40;
  let w = opts.w0 ?? 10;
  let wm = w;
  const ws = [w];
  const wms = [wm];
  for (let k = 1; k <= updates; k++) {
    const next = target ? 2 * wm : 2 * w;
    w = w + alpha * (gamma * next - w);
    if (target && k % C === 0) wm = w;
    ws.push(w);
    wms.push(wm);
  }
  return { w: ws, wMinus: wms };
}

/** Growth factor of w per update without a target network: 1 + alpha*(2*gamma - 1). */
export function factorPerUpdate(gamma: number, alpha: number): number {
  return 1 + alpha * (2 * gamma - 1);
}

/** Growth factor of w per copy (every C updates) with a frozen target: the weight moves a fraction 1-(1-alpha)^C of the way from w to 2*gamma*w. */
export function factorPerCopy(gamma: number, alpha: number, C: number): number {
  const keep = Math.pow(1 - alpha, C);
  return 2 * gamma * (1 - keep) + keep;
}
