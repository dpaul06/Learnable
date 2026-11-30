<script lang="ts">
  // P0.4: "Where should I run code?" A small honest chooser. It recommends a starting point; it does not lock anything.
  const opts = [
    { id: 'phone', label: 'Only a phone', start: 'Start with the runnable cells on this site. They need no account and no install, and they work on a phone.',
      next: 'For the few lessons that need heavier work (later, PyTorch), use a free hosted notebook such as Google Colab or Kaggle Notebooks in the browser of your phone or a borrowed computer. They need an account and an internet connection.' },
    { id: 'nogpu', label: 'A laptop or desktop, no GPU', start: 'Use the cells on this site for the small examples. Install Python on your computer if you want to keep your own files and run code offline.',
      next: 'You do not need a GPU for the early parts of this course. For GPU work later, try a free hosted notebook.' },
    { id: 'gpu', label: 'A computer with a GPU', start: 'A GPU is a bonus, not a requirement. Start with the cells on this site, then set up Python on your computer when you want your own projects.',
      next: 'Setting up a GPU needs extra drivers, and the steps depend on your card. Follow the official instructions of the library you use when you reach that point (P2.6).' },
    { id: 'shared', label: 'A shared or school computer where I cannot install things', start: 'Use the cells on this site and, if you can sign in, a hosted notebook such as Colab. Both run in the browser, so nothing is installed.',
      next: 'Check that your school allows the sites. Your own files should be saved somewhere you can reach again, such as a USB drive or your account.' },
  ];
  let pick = $state('phone');
  const cur = $derived(opts.find((o) => o.id === pick)!);
</script>

<div class="widget">
  <p class="widget-title">What do you have? Get a starting point.</p>
  <div class="ch" role="radiogroup" aria-label="What do you have to run code on?">
    {#each opts as o (o.id)}
      <label class="opt" class:on={pick === o.id}><input type="radio" name="runwhere" value={o.id} bind:group={pick} /> {o.label}</label>
    {/each}
  </div>
  <p class="rec" aria-live="polite" data-testid="start"><strong>Start here:</strong> {cur.start}</p>
  <p class="rec" data-testid="next"><strong>Later:</strong> {cur.next}</p>
</div>

<style>
  .ch { display: grid; gap: 0.4rem; }
  .opt { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; padding: 0.3rem 0.7rem; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-elev); cursor: pointer; }
  .opt.on { border-color: var(--c-value); outline: 2px solid var(--c-value); }
  .rec { margin: 0.6rem 0.25rem 0; }
</style>
