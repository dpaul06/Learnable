// P11.4: scoring of the recorded forecasts (pure functions; the data are passed in so a test can load the JSON itself).
export type MethodId = 'naive' | 'snaive24' | 'snaive168' | 'linear' | 'dlinear' | 'mlp' | 'patch';

export const METHODS: { id: MethodId; label: string; dash: string }[] = [
  { id: 'naive', label: 'Naive', dash: '' },
  { id: 'snaive24', label: 'Seasonal naive (24)', dash: '6 3' },
  { id: 'snaive168', label: 'Seasonal naive (168)', dash: '2 3' },
  { id: 'linear', label: 'Linear (least squares)', dash: '10 3 2 3' },
  { id: 'dlinear', label: 'DLinear-style', dash: '4 2 1 2 1 2' },
  { id: 'mlp', label: 'Small MLP', dash: '8 2' },
  { id: 'patch', label: 'Patch transformer', dash: '' },
];

export interface ForecastData {
  L: number; H: number; scale: number; shiftAt: number; license: string;
  origins: number[]; series: number[];
  methods: { id: string; forecasts: number[][] }[];
}

export function makeLab(DATA: ForecastData) {
  const { L, H, origins: ORIGINS, series: SERIES } = DATA;
  const SCALE = DATA.scale;
  const N_ORIGINS = ORIGINS.length;
  const FC: Record<string, number[][]> = {};
  for (const m of DATA.methods) FC[m.id] = m.forecasts;
  /** The H forecast values of one method from origin index oi (hours origin+1 ... origin+H). */
  const forecast = (id: MethodId, oi: number): number[] => FC[id][oi];
  /** The true values for the same hours. */
  const truth = (oi: number): number[] => SERIES.slice(ORIGINS[oi] + 1, ORIGINS[oi] + H + 1);
  /** Mean absolute error of the first h steps from one origin. */
  function maeAt(id: MethodId, oi: number, h: number): number {
    const f = FC[id][oi], t = truth(oi);
    let s = 0;
    for (let k = 0; k < h; k++) s += Math.abs(f[k] - t[k]);
    return s / h;
  }
  /** Mean of maeAt over all origins (rolling-origin score for horizon 1..h). */
  function maeAll(id: MethodId, h: number): number {
    let s = 0;
    for (let oi = 0; oi < N_ORIGINS; oi++) s += maeAt(id, oi, h);
    return s / N_ORIGINS;
  }
  /** MAE at exactly step h (1-based), averaged over origins. */
  function maeStep(id: MethodId, h: number): number {
    let s = 0;
    for (let oi = 0; oi < N_ORIGINS; oi++) s += Math.abs(FC[id][oi][h - 1] - SERIES[ORIGINS[oi] + h]);
    return s / N_ORIGINS;
  }
  const mase = (mae: number): number => mae / SCALE;
  return { L, H, SCALE, SHIFT_AT: DATA.shiftAt, ORIGINS, SERIES, N_ORIGINS, LICENSE: DATA.license, forecast, truth, maeAt, maeAll, maeStep, mase };
}
