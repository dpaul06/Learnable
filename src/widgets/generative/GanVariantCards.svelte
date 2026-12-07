<script lang="ts">
  // A card per GAN variant: problem, idea, what changes, what it gave, and where to look.
  // Plain text written for this lesson; no images from papers are used.
  type Card = {
    id: string;
    name: string;
    year: string;
    problem: string;
    idea: string;
    change: string;
    gave: string;
    links: { text: string; href: string }[];
  };

  const CARDS: Card[] = [
    {
      id: 'dcgan',
      name: 'DCGAN',
      year: '2015',
      problem: 'GANs built from the usual image-classification networks were hard to train on images.',
      idea: 'A short list of architecture rules that made training stable enough to use.',
      change: 'Strided and fractionally-strided convolutions instead of pooling, batch norm, no fully connected hidden layers, ReLU in G (tanh at the output), LeakyReLU in D.',
      gave: 'Stable GANs on bedroom scenes, faces and ImageNet images, and a latent space where simple arithmetic on latent vectors gave meaningful changes.',
      links: [
        { text: 'Paper (arXiv 1511.06434)', href: 'https://arxiv.org/abs/1511.06434' },
        { text: 'PyTorch example code', href: 'https://github.com/pytorch/examples/tree/main/dcgan' },
      ],
    },
    {
      id: 'cgan',
      name: 'Conditional GAN',
      year: '2014',
      problem: 'A plain GAN gives you no control over what it draws.',
      idea: 'Hand a label y to both networks, so the model learns p(x | y).',
      change: 'G receives (z, y) and D receives (x, y). Nothing else in the game changes.',
      gave: 'Class-conditional samples (the paper: MNIST digits by label) and an early image-tagging experiment.',
      links: [{ text: 'Paper (arXiv 1411.1784)', href: 'https://arxiv.org/abs/1411.1784' }],
    },
    {
      id: 'wgan',
      name: 'WGAN',
      year: '2017',
      problem: 'When real and generated data barely overlap, the JS divergence is flat and D gives G no useful direction.',
      idea: 'Measure the gap with the Wasserstein-1 (earth mover) distance, which shrinks smoothly as the data distributions approach each other.',
      change: 'D becomes a critic with no sigmoid, trained to maximise E[f(x)] − E[f(G(z))] while staying 1-Lipschitz (weight clipping, later a gradient penalty).',
      gave: 'A critic loss that the authors report tracks sample quality, and, in their experiments, training that was more robust to changes of the generator’s architecture.',
      links: [
        { text: 'WGAN (arXiv 1701.07875)', href: 'https://arxiv.org/abs/1701.07875' },
        { text: 'WGAN-GP (arXiv 1704.00028)', href: 'https://arxiv.org/abs/1704.00028' },
        { text: 'Official WGAN code', href: 'https://github.com/martinarjovsky/WassersteinGAN' },
      ],
    },
    {
      id: 'cyclegan',
      name: 'CycleGAN',
      year: '2017',
      problem: 'Translating images from one style to another needs pairs of matching images, which are often not available.',
      idea: 'Learn two maps, G: X → Y and F: Y → X, and require that going there and back returns the start.',
      change: 'Two generators, two discriminators, and a cycle-consistency loss ‖F(G(x)) − x‖₁ (plus the mirror term) added to the two adversarial losses.',
      gave: 'Unpaired image-to-image translation, such as horse and zebra photos or photos and painting styles.',
      links: [
        { text: 'Paper (arXiv 1703.10593)', href: 'https://arxiv.org/abs/1703.10593' },
        { text: 'Project page', href: 'https://junyanz.github.io/CycleGAN/' },
      ],
    },
    {
      id: 'stylegan',
      name: 'StyleGAN',
      year: '2018',
      problem: 'A generator that takes z at its input only gives little control over its layers and is hard to analyse.',
      idea: 'Map z to an intermediate code w, and let w set a "style" at every layer.',
      change: 'An 8-layer mapping network, per-layer style modulation (AdaIN in the first version), a learned constant as the input, and extra noise inputs.',
      gave: 'High-resolution faces, control at different scales by mixing styles, and a family of follow-ups (StyleGAN2, StyleGAN3).',
      links: [
        { text: 'Paper (arXiv 1812.04948)', href: 'https://arxiv.org/abs/1812.04948' },
        { text: 'Official StyleGAN code', href: 'https://github.com/NVlabs/stylegan' },
        { text: 'StyleGAN3 project page', href: 'https://nvlabs.github.io/stylegan3/' },
      ],
    },
  ];

  let sel = $state(0);
  const card = $derived(CARDS[sel]);
</script>

<div class="widget gvc" data-testid="gvc-widget">
  <p class="widget-title">One card per variant</p>
  <div class="widget-row tabs" role="group" aria-label="Choose a GAN variant">
    {#each CARDS as c, i (c.id)}
      <button type="button" class="btn btn-small" aria-pressed={sel === i} data-testid={`gvc-btn-${c.id}`} onclick={() => (sel = i)}>{c.name}</button>
    {/each}
  </div>
  <div class="card" data-testid="gvc-card" aria-live="polite">
    <h4>{card.name} <span class="yr">first posted {card.year}</span></h4>
    <dl>
      <dt>Problem</dt><dd>{card.problem}</dd>
      <dt>Idea</dt><dd>{card.idea}</dd>
      <dt>What changes</dt><dd>{card.change}</dd>
      <dt>What it gave</dt><dd>{card.gave}</dd>
    </dl>
    <ul class="links">
      {#each card.links as l (l.href)}<li><a href={l.href} rel="noopener noreferrer">{l.text}</a></li>{/each}
    </ul>
  </div>
</div>

<style>
  .tabs { flex-wrap: wrap; }
  .card { border: 1px solid var(--border); border-radius: 8px; padding: 0.6rem 0.8rem; margin-top: 0.4rem; background: var(--bg-elev); }
  h4 { margin: 0 0 0.3rem; font-size: 1.02rem; }
  .yr { font-size: 0.78rem; font-weight: 400; color: var(--text-muted); }
  dl { margin: 0; }
  dt { font-weight: 700; font-size: 0.82rem; color: var(--text-muted); margin-top: 0.4rem; text-transform: uppercase; letter-spacing: 0.02em; }
  dd { margin: 0.05rem 0 0; font-size: 0.93rem; overflow-wrap: anywhere; }
  .links { margin: 0.5rem 0 0; padding-left: 1.1rem; font-size: 0.88rem; }
</style>
