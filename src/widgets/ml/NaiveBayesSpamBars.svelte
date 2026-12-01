<script lang="ts">
  // P3.B2: type a sentence; each word's log likelihood ratio from the 8 training emails of P0.1 is a signed bar,
  // the bars add up (with the prior) to the log odds of spam. No animation, so Lite Mode needs no special case.
  import Slider from '../kit/Slider.svelte';
  import { score, logit } from './naiveBayesSpamFns';

  let { initialText = 'win cash prize now' }: { initialText?: string } = $props();
  let text = $state(initialText);
  let alpha = $state(1);
  let priorPct = $state(50);

  const SCALE = 5; // |log ratio| that fills one half of the bar area
  const MAXROWS = 14;
  const res = $derived(score(text, alpha, priorPct / 100));
  const shownRows = $derived(res.rows.slice(0, MAXROWS));
  const hidden = $derived(Math.max(0, res.rows.length - MAXROWS));
  const w = (v: number) => `${Math.min(50, (Math.abs(v) / SCALE) * 50)}%`;
  const sgn = (v: number) => (v > 0.0049 ? '+' : v < -0.0049 ? '−' : '') + Math.abs(v).toFixed(2);
  const side = (v: number) => (v > 0 ? 'toward spam' : v < 0 ? 'toward ham' : 'neutral');
  const priorLogit = $derived(logit(priorPct / 100));
  const presets = ['win cash prize now', 'are you free for lunch', 'are free lunch now', 'free prize now meeting', 'free free free free'];
  const pct = $derived((res.pSpam * 100).toFixed(1));
</script>

<div class="widget nbbars" data-testid="nb-widget">
  <label class="field" for="nb-text">Type an email (words only)</label>
  <input id="nb-text" class="txt" type="text" maxlength="100" autocomplete="off" spellcheck="false" bind:value={text} data-testid="nb-text" />
  <div class="presets" role="group" aria-label="Example emails">
    {#each presets as p (p)}<button type="button" class="btn btn-small" onclick={() => (text = p)}>{p}</button>{/each}
  </div>

  <div class="widget-controls two">
    <Slider label="Smoothing α" bind:value={alpha} min={0.1} max={5} step={0.1} digits={1} />
    <Slider label="Prior share of spam" bind:value={priorPct} min={1} max={99} step={1} digits={0} format={(v) => `${v}%`} />
  </div>

  <ul class="bars" aria-label="Contribution of each word to the log odds of spam" data-testid="nb-rows">
    <li class="row prior" data-testid="nb-prior">
      <span class="wd">prior</span>
      <span class="area" aria-hidden="true"><span class="mid"></span><span class={`bar ${priorLogit >= 0 ? 'sp' : 'hm'}`} style={`width:${w(priorLogit)};${priorLogit >= 0 ? 'left:50%' : 'right:50%'}`}></span></span>
      <span class="val" data-testid="nb-val-prior">{sgn(priorLogit)}</span>
    </li>
    {#each shownRows as r (r.word)}
      <li class="row" data-testid={`nb-row-${r.word}`}>
        <span class="wd">{r.word}{r.n > 1 ? ` ×${r.n}` : ''}<small>{r.llr === null ? 'not in training' : `${r.spamCount} spam, ${r.hamCount} ham`}</small></span>
        <span class="area" aria-hidden="true"><span class="mid"></span>{#if r.llr !== null}<span class={`bar ${r.contribution >= 0 ? 'sp' : 'hm'}`} style={`width:${w(r.contribution)};${r.contribution >= 0 ? 'left:50%' : 'right:50%'}`}></span>{/if}</span>
        <span class="val" data-testid={`nb-val-${r.word}`}>{r.llr === null ? 'skipped' : sgn(r.contribution)}<span class="sr">{r.llr === null ? '' : ` ${side(r.contribution)}`}</span></span>
      </li>
    {/each}
  </ul>
  {#if hidden > 0}<p class="widget-hint">{hidden} more distinct word{hidden === 1 ? '' : 's'} not drawn (they still count in the total).</p>{/if}
  <div class="axis" aria-hidden="true"><span>← ham</span><span>0</span><span>spam →</span></div>

  <div class={`verdict ${res.total > 0 ? 'sp' : 'hm'}`} aria-live="polite" data-testid="nb-verdict">
    <div>total log odds = <b data-testid="nb-total">{sgn(res.total)}</b></div>
    <div>P(spam) = <b data-testid="nb-p">{pct}%</b> → <b data-testid="nb-label">{res.label}</b>{#if res.label === 'tie'} (no evidence either way){/if}</div>
  </div>
  <p class="widget-hint">Each bar is n × ln[ P(word | spam) / P(word | ham) ], with n the number of times the word occurs and add-α smoothing. Right (pink, plus sign) points to spam, left (blue, minus sign) to ham. Words missing from the 19-word vocabulary are skipped. The counts come from the eight emails of P0.1.</p>
</div>

<style>
  .field { display: block; font-size: 0.9rem; font-weight: 600; margin-bottom: 0.2rem; }
  .txt { width: 100%; box-sizing: border-box; min-height: 44px; font: inherit; padding: 0.4rem 0.6rem; border: 1px solid var(--border); border-radius: 8px; background: var(--bg); color: var(--text); }
  .presets { display: flex; flex-wrap: wrap; gap: 0.35rem; margin: 0.5rem 0; }
  .bars { list-style: none; margin: 0.6rem 0 0; padding: 0; display: grid; gap: 0.25rem; }
  .row { display: grid; grid-template-columns: minmax(5.2rem, 6.4rem) 1fr 3.6rem; align-items: center; gap: 0.4rem; min-height: 34px; }
  .wd { font-weight: 600; overflow-wrap: anywhere; line-height: 1.15; }
  .wd small { display: block; font-weight: 400; font-size: 0.7rem; color: var(--text-muted); }
  .area { position: relative; height: 18px; background: color-mix(in srgb, var(--text) 5%, transparent); border-radius: 3px; }
  .mid { position: absolute; left: 50%; top: -2px; bottom: -2px; width: 2px; background: var(--text-muted); }
  .bar { position: absolute; top: 2px; bottom: 2px; border-radius: 2px; }
  .bar.sp { background: var(--c-second); }
  .bar.hm { background: var(--c-value); }
  .val { text-align: right; font-family: var(--font-mono); font-size: 0.85rem; font-variant-numeric: tabular-nums; }
  .prior .wd { font-style: italic; }
  .axis { display: flex; justify-content: space-between; font-size: 0.75rem; color: var(--text-muted); margin: 0.15rem 0 0; padding: 0 3.6rem 0 6.8rem; }
  .verdict { margin-top: 0.6rem; padding: 0.5rem 0.75rem; border-radius: 8px; border: 2px solid var(--c-value); }
  .verdict.sp { border-color: var(--c-second); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (max-width: 420px) {
    .row { grid-template-columns: 4.6rem 1fr 3.3rem; }
    .axis { padding: 0 3.3rem 0 5rem; }
  }
</style>
