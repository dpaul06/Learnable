<script lang="ts">
  // P8.16 signature visual: a harms x mitigations map. Pick a harm; the card names who is harmed, the technical and the
  // social or legal mitigations, and what each cannot do. Static content, no model: every statement is in the lesson's
  // fact-check table (lesson-plans/P8.16.md).
  type Harm = { id: string; name: string; who: string; tech: string; social: string; limits: string };
  const HARMS: Harm[] = [
    {
      id: 'intimate', name: 'Fake intimate images',
      who: 'The person shown, who never agreed to it.',
      tech: 'Filter training data and prompts. Match known abuse images by hash. Add provenance marks.',
      social: 'Report-and-remove channels. The U.S. TAKE IT DOWN Act (removal within 48 hours of a valid request). From 2 December 2026, an EU ban on some systems made for this.',
      limits: 'Filters in a model you can download can be switched off by whoever runs it. Marks can be removed. Removal comes after the harm.',
    },
    {
      id: 'fraud', name: 'Voice and video scams',
      who: 'People tricked into sending money, and the person whose voice is copied.',
      tech: 'Detectors and watermarks help only when someone checks the call or file.',
      social: 'Hang up and call back on a number you already know (U.S. FTC advice, 2023).',
      limits: 'A short audio clip can be enough to copy a voice, so the victim hears a familiar voice.',
    },
    {
      id: 'trust', name: 'Misinformation and trust',
      who: 'Readers and voters. Also people whose real recordings get dismissed as fake.',
      tech: 'Content Credentials (C2PA) and invisible watermarks such as SynthID.',
      social: 'Labels: the EU AI Act (Article 50) asks for disclosure of deep fakes and for machine-readable marking of outputs.',
      limits: 'A missing mark proves nothing. A label helps only if platforms keep it and people see it.',
    },
    {
      id: 'bias', name: 'Bias and stereotypes',
      who: 'Groups that are missing, or shown in stereotyped ways, in the training data.',
      tech: 'Document the data. Measure outputs group by group (P8.15). Curate and rebalance.',
      social: 'Model cards that say what was tested and for whom.',
      limits: 'The Stable Diffusion v1 card says white and western cultures are often the default. Strong guidance can also reduce diversity (P8.10).',
    },
    {
      id: 'privacy', name: 'Privacy and memorisation',
      who: 'People whose photos were collected, and owners of logos and artwork.',
      tech: 'Remove duplicate training images. Test whether the model can reproduce them.',
      social: 'Opt-out and removal requests. Datasheets that record where data came from.',
      limits: 'Opt-outs change future crawls and training runs. A model that is already released stays as it is.',
    },
    {
      id: 'work', name: 'Creative work and copyright',
      who: 'Artists, photographers and picture agencies whose work is in the data.',
      tech: 'Licensed datasets. Opt-out signals that crawlers read.',
      social: 'Courts and copyright offices are deciding the questions, and countries differ.',
      limits: 'Not settled. A signal such as robots.txt only works if the crawler chooses to follow it.',
    },
  ];
  let sel = $state(0);
  const h = $derived(HARMS[sel]);
</script>

<div class="widget hm" data-testid="hm-root" data-harm={h.id} role="group" aria-label="Harms and mitigations map">
  <div class="tabs" role="group" aria-label="Choose a harm">
    {#each HARMS as x, i (x.id)}
      <button type="button" aria-pressed={sel === i} data-testid={`hm-${x.id}`} onclick={() => (sel = i)}>{x.name}</button>
    {/each}
  </div>
  <div class="card" data-testid="hm-card" aria-live="polite">
    <h4>{h.name}</h4>
    <dl>
      <dt class="t-who">Who is harmed</dt><dd>{h.who}</dd>
      <dt class="t-tech">Technical mitigations</dt><dd>{h.tech}</dd>
      <dt class="t-soc">Social and legal mitigations</dt><dd>{h.social}</dd>
      <dt class="t-lim">What they cannot do</dt><dd>{h.limits}</dd>
    </dl>
  </div>
</div>

<style>
  .hm { max-width: 520px; margin-left: auto; margin-right: auto; }
  .tabs { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; margin-bottom: 0.6rem; }
  .tabs button { min-height: 44px; min-width: 0; padding: 0.25rem 0.4rem; font: inherit; font-size: 0.85rem; font-weight: 600; line-height: 1.2; border: 1px solid var(--border, #888); border-radius: 6px; background: var(--bg-elev); color: var(--text); cursor: pointer; }
  .tabs button[aria-pressed='true'] { background: var(--accent); color: var(--bg-elev); border-color: var(--accent); }
  .tabs button:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  .card { border: 1px solid color-mix(in srgb, var(--text-muted) 50%, transparent); border-radius: 8px; padding: 0.5rem 0.7rem 0.6rem; }
  h4 { margin: 0 0 0.3rem; font-size: 1rem; }
  dl { margin: 0; display: grid; gap: 0.1rem; }
  dt { font-size: 0.78rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; margin-top: 0.45rem; }
  dd { margin: 0; font-size: 0.92rem; line-height: 1.4; }
  .t-who { color: var(--text-muted); }
  .t-tech { color: var(--c-value); }
  .t-soc { color: var(--c-second); }
  .t-lim { color: var(--c-bad); }
</style>
