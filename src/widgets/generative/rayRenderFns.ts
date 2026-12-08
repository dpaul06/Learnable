// P8.14: the discrete volume-rendering sum of NeRF (Mildenhall et al. 2020, Eq. 3) for one ray.
//   alpha_i = 1 - exp(-sigma_i * delta_i)
//   T_i     = exp(-sum_{j<i} sigma_j * delta_j)       (= product of (1 - alpha_j) for j < i)
//   w_i     = T_i * alpha_i
//   colour  = sum_i w_i * c_i                         (what is left over, T_end, sees a black background)

export const N_SAMPLES = 6;

export const PALETTE = [
  { id: 'red', name: 'red', rgb: [0.9, 0.1, 0.1] },
  { id: 'green', name: 'green', rgb: [0.1, 0.7, 0.2] },
  { id: 'blue', name: 'blue', rgb: [0.2, 0.4, 0.9] },
  { id: 'yellow', name: 'yellow', rgb: [0.9, 0.9, 0.2] },
  { id: 'white', name: 'white', rgb: [1.0, 1.0, 1.0] },
] as const;

export type ColourId = (typeof PALETTE)[number]['id'];

export function rgbOf(id: ColourId): number[] {
  return [...PALETTE.find((p) => p.id === id)!.rgb];
}

export type RayResult = { alpha: number[]; T: number[]; w: number[]; colour: number[]; tEnd: number; wSum: number };

export function renderRay(sigma: number[], colours: ColourId[], delta: number): RayResult {
  const n = sigma.length;
  const alpha: number[] = [];
  const T: number[] = [];
  const w: number[] = [];
  let acc = 0; // running sum of sigma_j * delta_j
  const colour = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const a = 1 - Math.exp(-sigma[i] * delta);
    const t = Math.exp(-acc);
    alpha.push(a);
    T.push(t);
    w.push(t * a);
    const c = rgbOf(colours[i]);
    for (let k = 0; k < 3; k++) colour[k] += t * a * c[k];
    acc += sigma[i] * delta;
  }
  return { alpha, T, w, colour, tEnd: Math.exp(-acc), wSum: w.reduce((s, v) => s + v, 0) };
}

export type Preset = { id: string; label: string; sigma: number[]; colours: ColourId[]; delta: number };

export const PRESETS: Preset[] = [
  { id: 'lesson', label: 'Lesson example', sigma: [0.1, 0.4, 2, 3, 0, 0], colours: ['blue', 'yellow', 'red', 'green', 'white', 'white'], delta: 0.5 },
  { id: 'wall', label: 'Empty, then a red wall', sigma: [0, 0, 0, 0, 6, 6], colours: ['white', 'white', 'white', 'white', 'red', 'red'], delta: 0.5 },
  { id: 'fog', label: 'Blue fog, red wall', sigma: [0.5, 0.5, 0.5, 0.5, 6, 6], colours: ['blue', 'blue', 'blue', 'blue', 'red', 'red'], delta: 0.5 },
  { id: 'front', label: 'Green sheet in front', sigma: [0, 0, 8, 0, 6, 6], colours: ['white', 'white', 'green', 'white', 'red', 'red'], delta: 0.5 },
];
