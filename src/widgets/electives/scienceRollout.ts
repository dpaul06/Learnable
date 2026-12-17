// P11.10: reads the data written by scripts/p11-10-reference.py (a toy weather, Lorenz 1996, with learned emulators).
import DATA from './scienceRolloutData.json' with { type: 'json' };

export const SD: number = DATA.sd;
export const LEADS: number[] = DATA.leads;
export const MEMBERS: number = DATA.members;
export const ONE_STEP: Record<string, number> = DATA.oneStep;
export const EPSILONS: number[] = DATA.levels.map((l) => l.eps);

export type LineId = 'persist' | 'lin' | 'quad' | 'quadExact' | 'perfect' | 'ensMeanErr' | 'ensSpread';
export interface Line { id: LineId; label: string; short: string; css: string }

export const SINGLE_LINES: Line[] = [
  { id: 'persist', label: 'Copy of the start state', short: 'copy', css: 'l-persist' },
  { id: 'lin', label: 'Linear emulator', short: 'linear', css: 'l-lin' },
  { id: 'quad', label: 'Quadratic emulator', short: 'quadratic', css: 'l-quad' },
  { id: 'quadExact', label: 'Quadratic emulator, exact start', short: 'quad., exact start', css: 'l-exact' },
  { id: 'perfect', label: 'Perfect model', short: 'perfect model', css: 'l-perfect' },
];
export const ENSEMBLE_LINES: Line[] = [
  { id: 'quad', label: 'One quadratic forecast', short: 'one forecast', css: 'l-quad' },
  { id: 'ensMeanErr', label: 'Mean of 20 forecasts', short: 'ensemble mean', css: 'l-mean' },
  { id: 'ensSpread', label: 'Spread of the 20 forecasts', short: 'spread', css: 'l-spread' },
];

export function level(eps: number) {
  const l = DATA.levels.find((x) => x.eps === eps);
  if (!l) throw new Error('unknown level');
  return l;
}
export function value(eps: number, id: LineId, k: number): number {
  return (level(eps) as unknown as Record<string, number[]>)[id][k];
}
/** Roughness of the forecast map relative to the true one: 1 means as rough as the truth. */
export function roughness(eps: number, kind: 'single' | 'mean', k: number): number {
  const l = level(eps) as unknown as Record<string, number[]>;
  return (kind === 'single' ? l.sharp_quad : l.sharp_ensMean)[k];
}
