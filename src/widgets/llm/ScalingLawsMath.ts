// P10.B3: the numbers behind the scaling-law widgets. Every constant is quoted from a paper (see lesson-plans/P10.B3.md).

/** Hoffmann et al. 2022, Appendix D.2, Eq. (10): L(N, D) = E + A / N^alpha + B / D^beta (their Approach 3 fit; loss in nats per token on MassiveText). */
export const HOFFMANN = { E: 1.69, A: 406.4, B: 410.7, alpha: 0.34, beta: 0.28 };

export function hoffmannLoss(N: number, D: number): number {
  return HOFFMANN.E + HOFFMANN.A / Math.pow(N, HOFFMANN.alpha) + HOFFMANN.B / Math.pow(D, HOFFMANN.beta);
}

/** Hoffmann et al. 2022, Eq. (4): the minimum of the Approach 3 loss under C = 6 N D. */
export function approach3(C: number): { N: number; D: number } {
  const { A, B, alpha, beta } = HOFFMANN;
  const G = Math.pow((alpha * A) / (beta * B), 1 / (alpha + beta));
  const a = beta / (alpha + beta);
  const b = alpha / (alpha + beta);
  return { N: G * Math.pow(C / 6, a), D: Math.pow(C / 6, b) / G };
}

/** Rule of thumb: 20 tokens per parameter (Chinchilla: 1.4T / 70B), with C = 6 N D, so C = 120 N^2. */
export const TOKENS_PER_PARAM = 20;
export function ruleOfTwenty(C: number): { N: number; D: number } {
  const N = Math.sqrt(C / (6 * TOKENS_PER_PARAM));
  return { N, D: TOKENS_PER_PARAM * N };
}

/** Kaplan et al. 2020, Table 6: N_opt = 1.3e9 * Cmin^0.73 with Cmin in PF-days (1 PF-day = 8.64e19 FLOPs); tokens from C = 6 N D. */
export const PF_DAY = 8.64e19;
export function kaplanAlloc(C: number): { N: number; D: number } {
  const N = 1.3e9 * Math.pow(C / PF_DAY, 0.73);
  return { N, D: C / (6 * N) };
}

/** Kaplan et al. 2020, Eq. (1.1): L(N) = (Nc / N)^alphaN, non-embedding parameters, nats per token on WebText2. */
export const KAPLAN = { alphaN: 0.076, Nc: 8.8e13, alphaD: 0.095, Dc: 5.4e13, alphaC: 0.05, CcMin: 3.1e8 };
export function kaplanLossN(N: number): number {
  return Math.pow(KAPLAN.Nc / N, KAPLAN.alphaN);
}
export function kaplanLossD(D: number): number {
  return Math.pow(KAPLAN.Dc / D, KAPLAN.alphaD);
}
/** Eq. (1.3): L(Cmin) = (CcMin / Cmin)^alphaC, Cmin in PF-days. */
export function kaplanLossC(Cflops: number): number {
  return Math.pow(KAPLAN.CcMin / (Cflops / PF_DAY), KAPLAN.alphaC);
}

/** Muennighoff et al. 2023, Eq. (5) with the fitted R_D* = 15.387756 (Appendix): effective unique tokens after `epochs` passes over U unique tokens. */
export const RD_STAR = 15.387756;
export function effectiveTokens(U: number, epochs: number): number {
  const RD = epochs - 1;
  return U + U * RD_STAR * (1 - Math.exp(-RD / RD_STAR));
}

export type PublishedModel = { id: string; name: string; N: number; D: number; source: string };
/** Open or published sizes and token counts only. N in parameters, D in training tokens. */
export const MODELS: PublishedModel[] = [
  { id: 'lamda', name: 'LaMDA', N: 137e9, D: 168e9, source: 'Hoffmann et al. 2022, Table 1' },
  { id: 'gpt3', name: 'GPT-3', N: 175e9, D: 300e9, source: 'Hoffmann et al. 2022, Table 1' },
  { id: 'gopher', name: 'Gopher', N: 280e9, D: 300e9, source: 'Hoffmann et al. 2022, Table 1' },
  { id: 'mtnlg', name: 'MT-NLG', N: 530e9, D: 270e9, source: 'Hoffmann et al. 2022, Table 1' },
  { id: 'chinchilla', name: 'Chinchilla', N: 70e9, D: 1.4e12, source: 'Hoffmann et al. 2022, Section 4' },
  { id: 'llama1-7', name: 'LLaMA 6.7B', N: 6.7e9, D: 1.0e12, source: 'Touvron et al. 2023a, Table 2' },
  { id: 'llama1-13', name: 'LLaMA 13B', N: 13e9, D: 1.0e12, source: 'Touvron et al. 2023a, Table 2' },
  { id: 'llama1-33', name: 'LLaMA 32.5B', N: 32.5e9, D: 1.4e12, source: 'Touvron et al. 2023a, Table 2' },
  { id: 'llama1-65', name: 'LLaMA 65.2B', N: 65.2e9, D: 1.4e12, source: 'Touvron et al. 2023a, Table 2' },
  { id: 'llama2-7', name: 'Llama 2 7B', N: 7e9, D: 2.0e12, source: 'Touvron et al. 2023b, Table 1' },
  { id: 'llama2-70', name: 'Llama 2 70B', N: 70e9, D: 2.0e12, source: 'Touvron et al. 2023b, Table 1' },
  { id: 'llama3-8', name: 'Llama 3 8B', N: 8e9, D: 15e12, source: 'as cited by Sardana et al. 2024, Section 3' },
];

/** Gopher's training compute as given by Hoffmann et al. 2022 (Table 3 and Figure 2): 5.76e23 FLOPs. */
export const GOPHER_FLOPS = 5.76e23;

export function sci(v: number, digits = 2): string {
  if (!isFinite(v) || v <= 0) return '-';
  const e = Math.floor(Math.log10(v));
  const m = v / Math.pow(10, e);
  const ms = m.toFixed(digits);
  if (parseFloat(ms) >= 10) return `1.${'0'.repeat(digits)}e${e + 1}`;
  return `${ms}e${e}`;
}

/** Human-readable counts: 70B, 1.4T, 8.0M. */
export function human(v: number): string {
  if (!isFinite(v) || v <= 0) return '-';
  const units: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  for (const [u, s] of units) {
    if (v >= u * 0.9995) {
      const x = v / u;
      return `${x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2)}${s}`;
    }
  }
  return v.toFixed(0);
}
