// P11.10: the anatomy of three scientific-ML systems, stage by stage. Every sentence is taken from the paper named in
// `src` (Jumper et al. 2021; Lam et al. 2023, arXiv v2; Merchant et al. 2023; Cheetham and Seshadri 2024).
export const STAGES = ['Inputs', 'Representation', 'Model', 'Output', 'Checked against reality', 'Stated limits'] as const;

export interface Cell { head: string; body: string; src: string }
export interface Case { id: string; label: string; paper: string; stages: Cell[] }

export const CASES: Case[] = [
  {
    id: 'af2',
    label: 'AlphaFold 2',
    paper: 'Jumper et al., Nature 2021',
    stages: [
      {
        head: 'A protein sequence, related sequences, a few known structures',
        body: 'The network takes the amino-acid sequence of one chain, a multiple sequence alignment (MSA) of related sequences found by database search, and, where they exist, the 3D coordinates of a few related proteins (templates).',
        src: 'Methods, “Inputs and data sources”',
      },
      {
        head: 'Two linked tables: sequences by residues, and residue by residue',
        body: 'The MSA table has one row per sequence and one column per residue. The pair table has one entry for every pair of residues. The paper describes this as graph inference in 3D space, with the pair entries as edges between residues that are close.',
        src: 'Main text, “Evoformer”',
      },
      {
        head: '48 Evoformer blocks, then a structure module, run again on its own output',
        body: 'Each Evoformer block passes information between the two tables, with attention and with triangle updates on the pair table. The structure module then gives every residue a rotation and a position, using invariant point attention, which does not change if the whole protein is rotated or shifted. The whole network is applied again to its own output (recycling).',
        src: 'Main text, “The AlphaFold network”, “End-to-end structure prediction”',
      },
      {
        head: 'Coordinates of every heavy atom, and a confidence for each residue',
        body: 'The output is one 3D structure. With it comes pLDDT, the network’s own estimate of local accuracy for each residue. Training compares predicted and true atom positions in the frame of each residue (the FAPE loss).',
        src: 'Main text, “End-to-end structure prediction”',
      },
      {
        head: 'A blind test (CASP14), then structures released after training',
        body: 'In CASP14 (2020), on 87 domains, the median backbone error was 0.96 Å for AlphaFold and 2.8 Å for the next best method (r.m.s.d. at 95% coverage). On recent chains with no close template the median was 1.46 Å. On 10,795 recent chains, a chain’s pLDDT correlated with its true accuracy (Pearson r = 0.76).',
        src: 'Main text, Fig. 1a, Fig. 2a and 2c',
      },
      {
        head: 'Few related sequences, chains shaped by other chains, one structure',
        body: 'Accuracy falls substantially when the alignment has fewer than about 30 sequences. The model is much weaker for chains whose shape comes mostly from contacts with other chains. It is trained to give the structure most likely to appear in the database, and it returns one structure, not motion.',
        src: 'Main text, “MSA depth and cross-chain contacts”; Discussion',
      },
    ],
  },
  {
    id: 'graphcast',
    label: 'GraphCast',
    paper: 'Lam et al., arXiv 2212.12794 v2',
    stages: [
      {
        head: 'The weather now and 6 hours ago, on a 0.25° grid',
        body: 'The grid has 721 × 1440 points. Each holds 227 values: 5 surface variables, and 6 atmospheric variables at 37 pressure levels. The values come from ERA5, a reanalysis: past observations combined with a weather model.',
        src: 'Fig. 1a; Supplement 1.1',
      },
      {
        head: 'A graph: the globe covered by 40,962 mesh nodes',
        body: 'Grid values are mapped onto a mesh made by splitting an icosahedron (12 nodes, 20 faces) six times. The mesh keeps the edges of every level, so short edges carry local effects and long edges carry distant ones.',
        src: 'Main text, “GraphCast”; Fig. 1g',
      },
      {
        head: 'A graph network: one layer in, 16 on the mesh, one layer out',
        body: 'One GNN layer moves data from the grid to the mesh, 16 layers pass messages on the mesh, and one layer moves it back. The network has 36.7 million parameters and predicts the change from the latest state to the state 6 hours later.',
        src: 'Main text, “GraphCast”',
      },
      {
        head: 'The weather 6 hours ahead; feed it back for 10 days',
        body: 'Applying the model to its own output 40 times gives a 10-day forecast, in under a minute on one TPU device. During training the error was scored over up to 12 such steps (3 days), raised from 1 step.',
        src: 'Main text, “GraphCast”',
      },
      {
        head: 'The held-out year 2018, against the operational HRES forecast',
        body: 'Trained on 1979 to 2017. In 2018 GraphCast had lower error than HRES on 90.3% of 1380 targets (variable and level combinations at 20 lead times up to 10 days), and 89.9% with p ≤ 0.05. Both methods saw matching observation windows. The targets where HRES did better were disproportionately in the stratosphere.',
        src: 'Main text, “Forecast verification results”, Fig. 2d',
      },
      {
        head: 'One forecast only, blurred at long range, needs weather prediction to start',
        body: 'The forecast is deterministic, and training with mean squared error makes the model express uncertainty by blurring. Its ground truth is ERA5, and the paper notes that ERA5 precipitation has known biases. The forecast starts from a state produced by traditional weather prediction (data assimilation of observations), and the authors say the approach should not be regarded as a replacement.',
        src: 'Main text, “Conclusions”; verification methods',
      },
    ],
  },
  {
    id: 'gnome',
    label: 'GNoME',
    paper: 'Merchant et al., Nature 2023',
    stages: [
      {
        head: 'A candidate crystal, or only its chemical formula',
        body: 'Candidates are made by changing known crystals, for example by swapping atoms with symmetry-aware partial substitutions. A second model works from the formula alone, and random structures are generated for the formulas it prefers.',
        src: 'Main text, “Overview of generation and filtration”',
      },
      {
        head: 'A crystal graph: atoms as nodes, near atoms joined by edges',
        body: 'Each atom is a node, given as a one-hot code of its element. For structure models, two atoms are joined by an edge when they are closer than 4.0 Å. The formula-only models join every pair of nodes.',
        src: 'Main text, “GNoME”; Methods, “Graph networks”',
      },
      {
        head: 'A graph network that predicts total energy, used as an ensemble',
        body: 'Message passing with small MLPs predicts the energy of the crystal. An ensemble of networks and test-time augmentation filter the candidates, which also gives a measure of uncertainty.',
        src: 'Main text, “GNoME”; “Overview of generation and filtration”',
      },
      {
        head: 'An energy, turned into “stable” or “not stable”',
        body: 'A crystal counts as stable when its energy is not above the lowest-energy line (the convex hull) of competing phases, measured by the decomposition energy. During the search a looser threshold of 50 meV per atom was used to improve recall.',
        src: 'Main text; Methods, “Model-based filtration”',
      },
      {
        head: 'DFT calculations, later experiments, a more accurate functional',
        body: 'Filtered candidates were computed with density functional theory (DFT), the method that also made the training labels. Six rounds fed the results back as new training data. The final hit rate was above 80% with structure and 33% per 100 trials with formula only. Of the stable structures, 736 match structures made independently, and for 84% of discovered binary and ternary crystals the more accurate r2SCAN functional also gave negative phase-separation energies.',
        src: 'Main text, “Active learning”; Fig. 2d; “Validation through experimental matching and r2SCAN”',
      },
      {
        head: '“Stable” is a computed claim, and a 2024 critique questions novelty',
        body: 'The label comes from DFT, which approximates physics, at zero temperature. Cheetham and Seshadri examined small samples. All 10 random entries they checked had a known counterpart in the ICSD, usually with higher symmetry, and they argue many entries order atoms that would mix in a real sample. They also note more than 18,000 compounds of Pm, Ac and Pa.',
        src: 'Cheetham and Seshadri, Chem. Mater. 2024, Conclusions and Table 2',
      },
    ],
  },
];
