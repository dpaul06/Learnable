// P10.G6: inputs of the energy and emissions estimator. Every number is quoted from the source named next to it,
// or is simple arithmetic on quoted numbers (see scripts/p10-g6/cells.py and lesson-plans/P10.G6.md).
// Units: hours = accelerator-hours (one chip for one hour), watts = average draw per accelerator,
// ci = grid carbon intensity in kg CO2e per kWh (the same number as tonnes per MWh).

export type Preset = {
  id: string;
  label: string;
  hours: number;
  watts: number;
  pue: number;
  ci: number;
  /** published facility energy in MWh, when the source states one */
  pubMWh: number | null;
  /** published emissions in tonnes CO2e */
  pubT: number;
  source: string;
  how: string;
};

const LB_PER_KG = 2.2046226218;

export const PRESETS: Preset[] = [
  {
    id: 'nas-s',
    label: 'Search: 2019 estimate',
    hours: 8 * 274120,
    watts: 1515.43 / 8,
    pue: 1.58,
    ci: 0.954 / LB_PER_KG,
    pubMWh: 656.347,
    pubT: 626155 / LB_PER_KG / 1000,
    source: 'Strubell et al. 2019, Table 3 (NAS row: 8 P100 GPUs, 1,515.43 W, 274,120 h; PUE 1.58; 0.954 lb CO2e per kWh)',
    how: 'A projection for a search Google had run, assuming full-size Transformer (Big) runs on P100 GPUs and the average US grid.',
  },
  {
    id: 'nas-p',
    label: 'Search: proxy-task correction',
    hours: 979e6 * 0.00012,
    watts: 189,
    pue: 1.58,
    ci: 0.954 / LB_PER_KG,
    pubMWh: null,
    pubT: 33544 / LB_PER_KG / 1000,
    source: 'Patterson et al. 2021, Appendix C (979M train steps, 0.00012 h per step, one P100 at 189 W, same PUE and grid as Strubell et al.)',
    how: 'The search used a smaller proxy model and batch, so each step cost less. Patterson et al. report 15.2 t.',
  },
  {
    id: 'nas-a',
    label: 'Search: as actually run',
    hours: 6.8 * 24 * 200,
    watts: 208,
    pue: 1.1,
    ci: 0.431,
    pubMWh: 7.5,
    pubT: 3.2,
    source: 'Patterson et al. 2021, Table 4 and Appendix D (200 TPU v2 chips for 6.8 days, measured 208 W, PUE 1.10, 0.431 kg per kWh)',
    how: 'Recomputed by Patterson et al. from measured chip power, the real hardware and the real data centre: 3.2 t, 88 times lower than the projection.',
  },
  {
    id: 'gpt3',
    label: 'GPT-3 (175B)',
    hours: 10000 * 14.8 * 24,
    watts: 330,
    pue: 1.1,
    ci: 0.429,
    pubMWh: 1287,
    pubT: 552.1,
    source: 'Patterson et al. 2021, Table 4 and Appendix A (10,000 V100 GPUs for about 14.8 days; 330 W measured by OpenAI; PUE 1.10; US average 0.429 kg per kWh)',
    how: 'The chip count is an estimate from a vendor statement (Appendix A).',
  },
  {
    id: 'bloom',
    label: 'BLOOM (176B), power only',
    hours: 1082990,
    watts: 400,
    pue: 1.0,
    ci: 0.057,
    pubMWh: 433.196,
    pubT: 24.69,
    source: 'Luccioni et al. 2023, Table 1 and Section 4.2 (1,082,990 A100 GPU hours; TDP 400 W; French grid 57 g per kWh)',
    how: 'Power is the chip rating (TDP), not a measurement, and the 24.69 t applies no PUE. With PUE 1.2 the paper’s Table 4 gives 30 t.',
  },
  {
    id: 'llama2',
    label: 'Llama 2 70B (model card)',
    hours: 1720320,
    watts: 400,
    pue: 1.0,
    ci: 291.42 / (1720320 * 0.4 / 1000),
    pubMWh: null,
    pubT: 291.42,
    source: 'Llama 2 model card: 1,720,320 GPU hours, 400 W, 291.42 tCO2eq. The card gives no grid figure: the one used here is implied by dividing.',
    how: '400 W is the GPU’s rated power. The card gives no grid or PUE, so 0.4235 is an implied combined factor (grid times any overhead applied), with PUE set to 1.',
  },
  {
    id: 'llama31',
    label: 'Llama 3.1 405B (model card)',
    hours: 30.84e6,
    watts: 700,
    pue: 1.0,
    ci: 8930 / (30.84e6 * 0.7 / 1000),
    pubMWh: null,
    pubT: 8930,
    source: 'Llama 3.1 model card: 30.84M GPU hours on H100, 700 W, 8,930 tons CO2eq location-based (0 market-based). The grid figure used here is implied by dividing.',
    how: 'The card’s location-based figure counts the local grid; its market-based figure is 0 because Meta matches its electricity with renewable purchases. 700 W is the GPU’s rated power, so the grid value here is an implied combined factor, with PUE set to 1.',
  },
];

export type Ref = { label: string; v: number; src: string };

export const CI_REFS: Ref[] = [
  { label: 'Hydropower, LUMI', v: 0.024, src: 'Groeneveld et al. 2024, App. B (one estimate)' },
  { label: 'France, Jean Zay', v: 0.057, src: 'Luccioni et al. 2023' },
  { label: 'OPT run', v: 0.231, src: 'Luccioni et al. 2023, Table 4' },
  { label: 'Gopher run', v: 0.33, src: 'Luccioni et al. 2023, Table 4' },
  { label: 'US cloud region', v: 0.394, src: 'Luccioni et al. 2023, Section 4.4' },
  { label: 'US average', v: 0.429, src: 'Patterson et al. 2021' },
  { label: 'Australia 2022', v: 0.61, src: 'Groeneveld et al. 2024, App. B' },
];

export const PUE_REFS: Ref[] = [
  { label: 'Gopher data centre', v: 1.08, src: 'Luccioni et al. 2023, Table 4' },
  { label: 'Google / GPT-3', v: 1.1, src: 'Patterson et al. 2021' },
  { label: 'BLOOM', v: 1.2, src: 'Luccioni et al. 2023, Table 4' },
  { label: '2018 average', v: 1.58, src: 'Strubell et al. 2019' },
];

export function energy(hours: number, watts: number, pue: number, ci: number) {
  const accMWh = (hours * watts) / 1e6;
  const facMWh = accMWh * pue;
  return { accMWh, facMWh, tonnes: facMWh * ci };
}
