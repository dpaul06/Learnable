// P11.4: the recorded forecasts of the lesson's widget, written by scripts/p11-4-build-notebook.py.
import DATA from './forecastData.json';
import { makeLab, METHODS, type MethodId, type ForecastData } from './forecastCore';

export { METHODS };
export type { MethodId };
const lab = makeLab(DATA as ForecastData);
export const { L, H, SCALE, SHIFT_AT, ORIGINS, SERIES, N_ORIGINS, LICENSE, forecast, truth, maeAt, maeAll, maeStep, mase } = lab;
