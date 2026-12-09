// P10.D5: labels and helpers for the thinking-budget simulation widget. All numbers it shows come from thinkingBudgetData.json.

export type MixKey = 'easy' | 'mixed' | 'hard';
export type SpreadKey = 'scattered' | 'trap';

/** An assumed length of one sample, the same for every sample. Not a measurement. */
export const TOKENS_PER_SAMPLE = 500;

export const MIX_NAMES: Record<MixKey, string> = { easy: 'Mostly easy', mixed: 'Mixed', hard: 'Mostly hard' };
export const SPREAD_NAMES: Record<SpreadKey, string> = { scattered: 'Wrong answers scattered', trap: 'One popular wrong answer' };

export const METHODS: { key: 'pass' | 'vote' | 'verifier'; name: string }[] = [
  { key: 'pass', name: 'Pass at k (any sample right)' },
  { key: 'vote', name: 'Majority vote' },
  { key: 'verifier', name: 'Best of k, with a verifier' },
];

export const tokensText = (k: number) => (k * TOKENS_PER_SAMPLE).toLocaleString('en-US');

const pts = (d: number) => {
  const v = Math.round(d * 1000) / 10; // percentage points, one decimal
  if (v === 0) return '0.0';
  return (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1);
};

/** One sentence about what the last step up in k bought, in percentage points. */
export function gainText(ks: number[], ki: number, curves: Record<string, number[]>, spread: string = 'scattered'): string {
  if (ki === 0) {
    return 'With one sample the three methods are the same thing: the single answer. Raise k to see them separate.';
  }
  const a = ks[ki - 1];
  const b = ks[ki];
  const d = (name: string) => curves[name][ki] - curves[name][ki - 1];
  const times = Math.round((b / a) * 100) / 100;
  let s = `From k = ${a} to k = ${b} the cost grows ${times} times. Pass at k ${pts(d('pass'))} points, majority vote ${pts(d('vote'))}, verifier ${pts(d('verifier'))}.`;
  if (b === 2 && d('vote') < -0.0005) s += ' Two samples that disagree tie, and the tie is broken at random.';
  else if (spread === 'trap' && b > 2 && d('vote') <= -0.005) s += ' The vote got worse: more samples make the popular wrong answer more certain to win.';
  return s;
}
