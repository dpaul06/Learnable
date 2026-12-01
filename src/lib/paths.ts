// Learning paths, copied from the "Learning Paths" table at the end of CURRICULUM.md.
// Keep the two in step when either changes. `start` is the lesson the path begins with;
// `startVisual` instead picks the first lesson whose visual column contains that marker.
export type LearningPath = {
  key: string;
  name: string;
  who: string;
  n: string;
  route: string;
  start?: string;
  startVisual?: string;
  onHome: boolean;
};

export const PATHS: LearningPath[] = [
  {
    key: 'core',
    name: 'Deep Learning Core',
    who: 'The main path: math you need, neural networks, CNNs, sequences, transformers',
    n: '~100 lessons',
    route: 'P0 → P1 (B, C, D, E, F) → P2.6–2.7 → P3.A → P4 → P5.1–5.10 → P6.1–6.12 → P7',
    start: 'P0.1',
    onHome: true,
  },
  {
    key: 'llm',
    name: 'Fast Track to LLMs',
    who: 'Programmers who want to understand how LLMs work',
    n: '~55 lessons',
    route: 'P1.B1–B6, B14, C1–C5, C10, D10, E3 → P4.1–4.13, 4.19–4.21 → P6.1, 6.3 → P7.1–7.11, 7.14 → P10 (all)',
    start: 'P1.B1',
    onHome: true,
  },
  {
    key: 'math',
    name: 'Math Refresher',
    who: 'You know ML but forgot the math',
    n: '~60 lessons',
    route: 'Part 1 only',
    start: 'P1.A1',
    onHome: true,
  },
  {
    key: 'code',
    name: 'Code-First Practitioner',
    who: 'Engineers who learn by building',
    n: '~45 lessons',
    route: 'All 💻 lessons and the capstones, with the math shown on demand',
    startVisual: '💻',
    onHome: true,
  },
  {
    key: 'complete',
    name: 'Complete',
    who: 'Students with time who want everything',
    n: '~255 lessons',
    route: 'Everything, in order',
    start: 'P0.1',
    onHome: false,
  },
  {
    key: 'genai',
    name: 'Generative AI',
    who: 'Creators interested in images and media',
    n: '~40 lessons',
    route: 'Core essentials → P5.1–5.8 → P7 → P8',
    onHome: false,
  },
];

export const pathAnchor = (key: string) => `path-${key}`;
