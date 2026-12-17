// P10.G6: what four model releases made public, from the papers, model cards and licences named in each cell.
// Read 2026-12-17. "notstated" means the sources read do not say it; it is not a claim that it does not exist.

export type State = 'yes' | 'partly' | 'no' | 'notstated' | 'terms' | 'na';

export const STATES: Record<State, { glyph: string; label: string }> = {
  yes: { glyph: '●', label: 'Released' },
  partly: { glyph: '◐', label: 'Partly' },
  no: { glyph: '○', label: 'Not released' },
  notstated: { glyph: '?', label: 'Not stated' },
  terms: { glyph: '◆', label: 'Custom terms' },
  na: { glyph: '–', label: 'Not applicable' },
};

export type Component = { id: string; name: string; osi: string | null };

export const COMPONENTS: Component[] = [
  { id: 'weights', name: 'Model weights to download', osi: 'Parameters' },
  { id: 'code', name: 'Code used to train the model', osi: 'Code' },
  { id: 'data', name: 'The training data itself', osi: 'Data information (a listing of where to obtain it)' },
  { id: 'datadesc', name: 'A description of how the data was built', osi: 'Data information' },
  { id: 'licence', name: 'Licence on use', osi: 'OSI-approved terms' },
  { id: 'compute', name: 'Training compute or energy reported', osi: null },
];

export type Cell = { state: State; note: string };
export type Model = {
  id: string;
  name: string;
  kind: string;
  sources: string;
  cells: Record<string, Cell>;
};

export const MODELS: Model[] = [
  {
    id: 'gpt4',
    name: 'GPT-4',
    kind: 'Hosted: reached through ChatGPT and an API',
    sources: 'OpenAI, GPT-4 Technical Report (arXiv 2303.08774, March 2023), Scope and Limitations',
    cells: {
      weights: { state: 'no', note: 'Offered as a service, not as a download. The report gives no model size.' },
      code: { state: 'notstated', note: 'Not stated: the report says it “contains no further details about the architecture (including model size), hardware, training compute, dataset construction, training method, or similar”.' },
      data: { state: 'notstated', note: 'Not stated: the report omits “dataset construction” details.' },
      datadesc: { state: 'partly', note: 'Only that it used “publicly available data (such as internet data) and data licensed from third-party providers”.' },
      licence: { state: 'terms', note: 'Use is under the provider’s terms of service, not an open licence.' },
      compute: { state: 'notstated', note: 'Not reported: the report lists “hardware” and “training compute” among the details it leaves out.' },
    },
  },
  {
    id: 'llama31',
    name: 'Llama 3.1 405B',
    kind: 'Open weights, custom licence',
    sources: 'Meta, Llama 3 paper (arXiv 2407.21783, Section 1); Llama 3.1 model card and licence (llama-models repository, read 2026-12-17)',
    cells: {
      weights: { state: 'yes', note: 'Released: the paper says the models are “publicly” released “under an updated version of the Llama 3 Community License”.' },
      code: { state: 'notstated', note: 'The paper describes training in prose and the sources read do not say training code was released. Reference inference code for Llama 3 is in Meta’s llama-models repository (listing read 2026-12-17).' },
      data: { state: 'no', note: 'Not released. The model card says about 15 trillion tokens “from publicly available sources”, cut-off December 2023.' },
      datadesc: { state: 'partly', note: 'Section 3.1 of the paper describes the data pipeline and mix in prose, without a dataset list.' },
      licence: { state: 'terms', note: 'Custom licence: “Built with Llama” notice, a naming rule for models trained with its outputs, and a separate licence request above 700 million monthly active users.' },
      compute: { state: 'yes', note: 'Model card: 39.3M H100 GPU hours in all (30.84M for the 405B model) at 700 W, 11,390 t CO2eq location-based and 0 market-based.' },
    },
  },
  {
    id: 'mistral7b',
    name: 'Mistral 7B',
    kind: 'Open weights, permissive licence',
    sources: 'Jiang et al., Mistral 7B (arXiv 2310.06825)',
    cells: {
      weights: { state: 'yes', note: 'Released under the Apache 2.0 licence.' },
      code: { state: 'notstated', note: 'The paper mentions a reference implementation for deployment, not training code.' },
      data: { state: 'notstated', note: 'Not stated: the paper does not describe or link the training data.' },
      datadesc: { state: 'notstated', note: 'The paper describes architecture and results and does not describe the training data.' },
      licence: { state: 'yes', note: 'Apache 2.0, a widely used permissive licence.' },
      compute: { state: 'notstated', note: 'The paper reports no training compute or energy.' },
    },
  },
  {
    id: 'olmo7b',
    name: 'OLMo 7B',
    kind: 'Open weights, data and code',
    sources: 'Groeneveld et al., OLMo (arXiv 2402.00838, Section 1 and Appendix B); Soldaini et al., Dolma (arXiv 2402.00159)',
    cells: {
      weights: { state: 'yes', note: 'The paper lists “full model weights”, and hundreds of intermediate checkpoints.' },
      code: { state: 'yes', note: 'The paper lists training code, training logs and inference code.' },
      data: { state: 'yes', note: 'The full training data (Dolma) is openly available, with code that produces it.' },
      datadesc: { state: 'yes', note: 'Documented in the Dolma paper.' },
      licence: { state: 'yes', note: 'The paper says “all code and weights are released under the Apache 2.0 License”.' },
      compute: { state: 'yes', note: 'Appendix B: 239 MWh for the 7B models (before the PUE factor) and 69.78 t CO2eq with the authors’ grid choices.' },
    },
  },
];
