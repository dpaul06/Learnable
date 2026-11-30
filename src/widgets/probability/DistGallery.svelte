<script lang="ts">
  // P1.D3: a gallery of the common distributions. Pick one, move its parameters, and read its shape, mean, spread
  // and a probability of your choice. Binomial can be compared with its Poisson and Gaussian approximations.
  import Slider from '../kit/Slider.svelte';
  import { fmt, niceTicks, clamp } from '../kit/math';
  import {
    type DistKey, type Dist, type Discrete, type Continuous,
    bernoulli, binomial, categorical, discreteUniform, continuousUniform, gaussian, poisson,
    binomPmf, poissonPmf, gaussPdf, discreteCdf, Phi,
  } from './distGallery';

  let { initial = 'binomial' }: { initial?: DistKey } = $props();

  const NAMES: Record<DistKey, string> = {
    bernoulli: 'Bernoulli',
    binomial: 'Binomial',
    categorical: 'Categorical',
    'uniform-d': 'Uniform (whole numbers)',
    'uniform-c': 'Uniform (any real number)',
    gaussian: 'Gaussian',
    poisson: 'Poisson',
  };

  let key = $state<DistKey>(initial);
  // parameters
  let bp = $state(0.7);
  let bn = $state(10);
  let bnp = $state(0.3);
  let K = $state(3);
  let logits = $state([2, 1, 0, 0, 0]);
  let da = $state(1);
  let db = $state(6);
  let ca = $state(0);
  let cb = $state(2);
  let mu = $state(0);
  let sigma = $state(1);
  let lam = $state(3);
  // what to read off
  let kPick = $state(3);
  let cls = $state(0);
  let uLo = $state(0.5);
  let uHi = $state(1.5);
  let zLo = $state(-1);
  let zHi = $state(1);
  // overlays
  let overlay = $state<'none' | 'poisson' | 'gauss' | 'binom'>('none');
  let nOver = $state(20);

  const D = $derived<Dist>(
    key === 'bernoulli' ? bernoulli(bp)
    : key === 'binomial' ? binomial(bn, bnp)
    : key === 'categorical' ? categorical(logits.slice(0, K))
    : key === 'uniform-d' ? discreteUniform(da, Math.max(da, db))
    : key === 'uniform-c' ? continuousUniform(ca, Math.max(cb, ca + 0.5))
    : key === 'gaussian' ? gaussian(mu, sigma)
    : poisson(lam),
  );
  const discrete = $derived(D.kind === 'discrete' ? (D as Discrete) : null);
  const cont = $derived(D.kind === 'continuous' ? (D as Continuous) : null);

  // value to read for discrete distributions
  const kLo = $derived(discrete ? discrete.ks[0] : 0);
  const kHi = $derived(discrete ? discrete.ks[discrete.ks.length - 1] : 0);
  const k = $derived(clamp(kPick, kLo, kHi));
  const pk = $derived(discrete ? discrete.ps[discrete.ks.indexOf(k)] ?? 0 : 0);
  const pcum = $derived(discrete ? discreteCdf(discrete, k) : 0);
  // interval for continuous distributions
  const iLo = $derived(key === 'gaussian' ? mu + sigma * Math.min(zLo, zHi) : Math.min(uLo, uHi));
  const iHi = $derived(key === 'gaussian' ? mu + sigma * Math.max(zLo, zHi) : Math.max(uLo, uHi));
  const pint = $derived(cont ? cont.cdf(iHi) - cont.cdf(iLo) : 0);
  const pcdf = $derived(cont ? cont.cdf(iHi) : 0);
  const sd = $derived(D.kind === 'categorical' ? 0 : Math.sqrt((D as Discrete | Continuous).variance));
  const mean = $derived(D.kind === 'categorical' ? NaN : (D as Discrete | Continuous).mean);
  const variance = $derived(D.kind === 'categorical' ? NaN : (D as Discrete | Continuous).variance);
  const catP = $derived(D.kind === 'categorical' ? D.ps : []);
  /** A probability for display: never shows a positive probability as 0. */
  const fp = (p: number) => (p > 0 && p < 0.00005 ? '< 0.0001' : fmt(p, 4));
  const clsClamped = $derived(Math.min(cls, K - 1));

  // overlays (binomial: Poisson or Gaussian approximation; Poisson: binomial with p = lambda / n)
  const overlayOk = $derived(
    key === 'binomial' ? overlay === 'poisson' || overlay === 'gauss'
    : key === 'poisson' ? overlay === 'binom' && nOver >= lam && lam > 0
    : false,
  );
  const overlayPoints = $derived.by<number[]>(() => {
    if (!discrete || !overlayOk) return [];
    if (key === 'binomial' && overlay === 'poisson') return discrete.ks.map((j) => poissonPmf(bn * bnp, j));
    if (key === 'binomial' && overlay === 'gauss') {
      const v = bn * bnp * (1 - bnp);
      return v > 0 ? discrete.ks.map((j) => gaussPdf(j, bn * bnp, Math.sqrt(v))) : [];
    }
    if (key === 'poisson' && overlay === 'binom') return discrete.ks.map((j) => binomPmf(nOver, lam / nOver, j));
    return [];
  });
  const overlayGap = $derived(discrete && overlayPoints.length ? Math.max(...discrete.ks.map((_, i) => Math.abs(overlayPoints[i] - discrete.ps[i]))) : 0);
  const overlayName = $derived(
    key === 'binomial' && overlay === 'poisson' ? `Poisson with λ = n·p = ${fmt(bn * bnp, 2)}`
    : key === 'binomial' && overlay === 'gauss' ? `Gaussian with μ = ${fmt(bn * bnp, 2)}, σ² = ${fmt(bn * bnp * (1 - bnp), 2)}`
    : key === 'poisson' ? `Binomial with n = ${nOver}, p = λ/n = ${fmt(lam / nOver, 3)}`
    : '',
  );

  // ----- text -----
  const what = $derived(
    {
      bernoulli: 'One yes/no trial. X = 1 with probability p and X = 0 otherwise.',
      binomial: 'The number of successes in n independent trials, each with success probability p.',
      categorical: 'One draw from K classes. Class k has probability p_k, and the probabilities add to 1. Here they come from logits through softmax.',
      'uniform-d': 'Every whole number from a to b is equally likely.',
      'uniform-c': 'Every real number between a and b is equally likely, so the density is flat with height 1/(b − a).',
      gaussian: 'The bell curve with centre μ and standard deviation σ. The slider “z” counts standard deviations from the centre.',
      poisson: 'The number of events in a fixed interval when events are independent and arrive at a steady average rate of λ per interval (rare within any tiny slice of time).',
    }[key],
  );
  const peakTxt = $derived(cont ? fmt(cont.peak, 3) : '');
  const status = $derived.by(() => {
    if (key === 'bernoulli') {
      if (bp === 0) return 'p = 0: the trial always gives 0, so X is always 0. The variance is 0, so there is no spread.';
      if (bp === 1) return 'p = 1: the trial always gives 1, so X is always 1. The variance is 0, so there is no spread.';
      return `Bernoulli(${fmt(bp, 2)}): P(X = 1) = ${fmt(bp, 2)} and P(X = 0) = ${fmt(1 - bp, 2)}. The variance p(1 − p) = ${fmt(variance, 4)} is largest, 0.25, at p = 0.5.`;
    }
    if (key === 'binomial') {
      if (bnp === 0) return `p = 0: every trial fails, so X = 0 always (all of the probability is on one bar) and the variance is 0.`;
      if (bnp === 1) return `p = 1: every trial succeeds, so X = ${bn} always (all of the probability is on one bar) and the variance is 0.`;
      if (bn === 1) return 'n = 1: one trial, which is the Bernoulli distribution.';
      let s = `Binomial(n = ${bn}, p = ${fmt(bnp, 2)}): the number of successes in ${bn} independent trials. The mean is n·p = ${fmt(mean, 2)} and the variance is n·p·(1 − p) = ${fmt(variance, 3)}.`;
      if (discrete && discrete.hidden >= 5e-4) s += ` Values to the right of the plot have total probability ${fmt(discrete.hidden, 4)}.`;
      return s;
    }
    if (key === 'categorical') {
      const same = logits.slice(0, K).every((v) => v === logits[0]);
      return same
        ? `All ${K} logits are equal, so every class has probability 1/${K} = ${fmt(1 / K, 3)}. This is the uniform case.`
        : `${K} classes. Raising one logit raises its probability and lowers all the others, because the total stays 1. A class label such as “2” is a name, not a number, so there is no mean or variance.`;
    }
    if (key === 'uniform-d') {
      const m = Math.max(da, db) - da + 1;
      return m === 1
        ? `a = b = ${da}: only one value is possible, so X = ${da} always and the variance is 0.`
        : `Uniform on the ${m} whole numbers from ${da} to ${Math.max(da, db)}: each has probability 1/${m} = ${fmt(1 / m, 3)}.`;
    }
    if (key === 'uniform-c') {
      const w = Math.max(cb, ca + 0.5) - ca;
      return w < 1
        ? `The interval has width ${fmt(w, 2)}, so the density is ${fmt(1 / w, 2)}, above 1. That is allowed: a density is not a probability. The area, height × width, is 1.`
        : `Uniform on [${fmt(ca, 2)}, ${fmt(ca + w, 2)}]: the density is the constant 1/(b − a) = ${fmt(1 / w, 3)} inside and 0 outside.`;
    }
    if (key === 'gaussian') {
      return sigma < 0.4
        ? `σ = ${fmt(sigma, 2)} is small, so the curve is tall and narrow: the density peaks at ${peakTxt}, above 1. That is allowed: a density is not a probability, and the area under the curve is still 1.`
        : `Gaussian(μ = ${fmt(mu, 2)}, σ = ${fmt(sigma, 2)}). The peak height is 1/(σ√(2π)) = ${peakTxt}. About 68.27 percent of the probability lies within one σ of μ.`;
    }
    if (lam === 0) return 'λ = 0: no events ever happen, so X = 0 always and the variance is 0.';
    let s = `Poisson(λ = ${fmt(lam, 1)}): the mean and the variance are both λ.`;
    if (discrete && discrete.hidden >= 5e-4) s += ` Values to the right of the plot have total probability ${fmt(discrete.hidden, 4)}.`;
    return s;
  });
  const overlayStatus = $derived.by(() => {
    if (key === 'binomial') {
      if (overlay === 'none') return '';
      if (overlay === 'gauss' && bn * bnp * (1 - bnp) === 0) return 'The Gaussian overlay needs a variance above 0.';
      if (overlay === 'gauss')
        return `The curve is an approximation: the Gaussian density at k is close to P(X = k), with the largest gap over the bars shown ${fmt(overlayGap, 4)} here. It is usually good when n·p and n·(1 − p) are both large.`;
      return `The dots are an approximation: Poisson(n·p) is close to the binomial when n is large and p is small. The largest gap over the bars shown is ${fmt(overlayGap, 4)} here.`;
    }
    if (key === 'poisson' && overlay === 'binom') {
      if (lam === 0) return 'With λ = 0 there is nothing to compare.';
      if (nOver < lam) return `n must be at least λ so that p = λ/n is at most 1. Raise n to ${Math.ceil(lam)} or more.`;
      return `Dots: Binomial(n = ${nOver}, p = λ/n). The largest gap to the Poisson bars shown is ${fmt(overlayGap, 4)}. It shrinks as n grows.`;
    }
    return '';
  });

  // ----- chart geometry -----
  let W = $state(320);
  const H = 250;
  const pad = { top: 12, right: 12, bottom: 30, left: 44 };
  const peakVal = $derived(
    D.kind === 'categorical' ? Math.max(...D.ps) : D.kind === 'discrete' ? Math.max(...D.ps) : (D as Continuous).peak,
  );
  const xlo = $derived(D.kind === 'categorical' ? 0.4 : D.xlo);
  const xhi = $derived(D.kind === 'categorical' ? K + 0.6 : D.xhi);
  const ymax = $derived(Math.max(peakVal, 1e-9) * 1.25);
  const sx = (v: number) => pad.left + ((v - xlo) / (xhi - xlo)) * (W - pad.left - pad.right);
  const sy = (v: number) => H - pad.bottom - (v / ymax) * (H - pad.top - pad.bottom);
  const xTicks = $derived(
    D.kind === 'categorical' ? Array.from({ length: K }, (_, i) => i + 1)
    : D.kind === 'discrete' ? niceTicks(xlo, xhi, Math.max(3, Math.round(W / 55))).filter((t) => Number.isInteger(t))
    : niceTicks(xlo, xhi, Math.max(3, Math.round(W / 70))),
  );
  const yTicks = $derived(niceTicks(0, ymax / 1.1, 4));
  const unit = $derived(sx(1) - sx(0));
  const barW = $derived(Math.max(1.5, unit * 0.78));
  const bracketY = $derived(sy(peakVal * 1.12));
  const hasSpread = $derived(D.kind !== 'categorical' && sd > 0);
  const meanX = $derived(sx(mean));
  const sdL = $derived(Math.max(pad.left, sx(mean - sd)));
  const sdR = $derived(Math.min(W - pad.right, sx(mean + sd)));

  function curvePath(f: (x: number) => number, a: number, b: number, steps = 160) {
    let d = '';
    for (let i = 0; i <= steps; i++) {
      const x = a + ((b - a) * i) / steps;
      d += `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(f(x)).toFixed(1)}`;
    }
    return d;
  }
  // continuous: outline and shaded interval
  const outline = $derived.by(() => {
    if (!cont) return '';
    if (key === 'uniform-c') {
      const a = ca;
      const b = Math.max(cb, ca + 0.5);
      return `M${sx(xlo)},${sy(0)}L${sx(a)},${sy(0)}L${sx(a)},${sy(cont.peak)}L${sx(b)},${sy(cont.peak)}L${sx(b)},${sy(0)}L${sx(xhi)},${sy(0)}`;
    }
    return curvePath(cont.pdf, xlo, xhi);
  });
  const shade = $derived.by(() => {
    if (!cont) return '';
    const a = clamp(iLo, xlo, xhi);
    const b = clamp(iHi, xlo, xhi);
    if (b <= a) return '';
    if (key === 'uniform-c') {
      const u0 = Math.max(a, ca), u1 = Math.min(b, Math.max(cb, ca + 0.5));
      if (u1 <= u0) return '';
      return `M${sx(u0)},${sy(0)}L${sx(u0)},${sy(cont.peak)}L${sx(u1)},${sy(cont.peak)}L${sx(u1)},${sy(0)}Z`;
    }
    return `${curvePath(cont.pdf, a, b, 80)}L${sx(b)},${sy(0)}L${sx(a)},${sy(0)}Z`;
  });
  const overlayCurve = $derived(key === 'binomial' && overlay === 'gauss' && overlayPoints.length ? curvePath((x) => gaussPdf(x, bn * bnp, Math.sqrt(bn * bnp * (1 - bnp))), xlo, xhi) : '');
  const overlayDots = $derived(overlayPoints.length && !overlayCurve);
  const overlayLine = $derived(
    overlayDots && discrete ? discrete.ks.map((j, i) => `${i ? 'L' : 'M'}${sx(j).toFixed(1)},${sy(overlayPoints[i]).toFixed(1)}`).join('') : '',
  );

  const chartLabel = $derived.by(() => {
    if (D.kind === 'categorical') return `Bar chart of the ${K} class probabilities: ${catP.map((p, i) => `class ${i + 1} ${fmt(p, 3)}`).join(', ')}.`;
    if (D.kind === 'discrete') return `Bar chart of the ${NAMES[key]} probabilities for the values ${D.ks[0]} to ${kHi}. Mean ${fmt(mean, 2)}, standard deviation ${fmt(sd, 2)}. The highest bar has probability ${fmt(peakVal, 3)}.`;
    return `Plot of the ${NAMES[key]} density. Mean ${fmt(mean, 2)}, standard deviation ${fmt(sd, 2)}. The peak height is ${fmt(peakVal, 3)}. The area between ${fmt(iLo, 2)} and ${fmt(iHi, 2)} is shaded.`;
  });

  function lowerUpper() {
    return `P(${fmt(iLo, 2)} ≤ X ≤ ${fmt(iHi, 2)})`;
  }

  function choose(kk: DistKey) {
    key = kk;
    overlay = 'none';
    if (kk === 'poisson') kPick = 3;
  }
  function preset(name: 'rare' | 'large' | 'narrow') {
    if (name === 'rare') { key = 'binomial'; bn = 100; bnp = 0.03; overlay = 'poisson'; kPick = 2; }
    else if (name === 'large') { key = 'binomial'; bn = 100; bnp = 0.5; overlay = 'gauss'; kPick = 55; }
    else { key = 'gaussian'; mu = 0; sigma = 0.25; zLo = -1; zHi = 1; }
  }
</script>

<div class="widget gallery">
  <p class="widget-title">Distribution gallery</p>

  <div class="chips" role="group" aria-label="Choose a distribution">
    {#each Object.entries(NAMES) as [k2, nm]}
      <button type="button" class="btn btn-small" aria-pressed={key === k2} onclick={() => choose(k2 as DistKey)}>{nm}</button>
    {/each}
  </div>
  <p class="what" data-testid="what">{what}</p>

  <div class="widget-controls">
    {#if key === 'bernoulli'}
      <Slider label="p (probability of 1)" bind:value={bp} min={0} max={1} step={0.01} digits={2} />
    {:else if key === 'binomial'}
      <Slider label="n (number of trials)" bind:value={bn} min={1} max={100} step={1} digits={0} />
      <Slider label="p (success probability per trial)" bind:value={bnp} min={0} max={1} step={0.01} digits={2} />
    {:else if key === 'categorical'}
      <div class="chips inline" role="group" aria-label="Number of classes">
        <span class="lab">Classes K</span>
        {#each [3, 4, 5] as kk}
          <button type="button" class="btn btn-small" aria-pressed={K === kk} onclick={() => (K = kk)}>{kk}</button>
        {/each}
      </div>
      {#each logits.slice(0, K) as _, i}
        <Slider label={`Logit of class ${i + 1}`} bind:value={logits[i]} min={-3} max={3} step={0.5} digits={1} />
      {/each}
    {:else if key === 'uniform-d'}
      <Slider label="a (smallest value)" bind:value={da} min={0} max={10} step={1} digits={0} oninput={(v) => { if (db < v) db = v; }} />
      <Slider label="b (largest value)" bind:value={db} min={da} max={10} step={1} digits={0} />
    {:else if key === 'uniform-c'}
      <Slider label="a (left end)" bind:value={ca} min={-3} max={2.5} step={0.5} digits={1} oninput={(v) => { if (cb < v + 0.5) cb = v + 0.5; }} />
      <Slider label="b (right end)" bind:value={cb} min={ca + 0.5} max={3} step={0.5} digits={1} />
    {:else if key === 'gaussian'}
      <Slider label="μ (centre)" bind:value={mu} min={-2} max={2} step={0.1} digits={1} />
      <Slider label="σ (standard deviation)" bind:value={sigma} min={0.25} max={2.5} step={0.05} digits={2} />
    {:else}
      <Slider label="λ (average count per interval)" bind:value={lam} min={0} max={20} step={0.5} digits={1} />
    {/if}
  </div>

  <div class="status" aria-live="polite" data-testid="status">{status}</div>

  <p class="chart-title">{D.kind === 'continuous' ? 'Density p(x), with the chosen area shaded' : D.kind === 'categorical' ? 'Probability of each class' : 'Probability P(X = k) of each value'}</p>
  <div class="chart" bind:clientWidth={W}>
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={chartLabel}>
      <defs>
        <clipPath id="dg-clip"><rect x={pad.left} y={pad.top} width={Math.max(0, W - pad.left - pad.right)} height={H - pad.top - pad.bottom} /></clipPath>
      </defs>
      <g class="grid">
        {#each yTicks as t (t)}<line x1={pad.left} x2={W - pad.right} y1={sy(t)} y2={sy(t)} />{/each}
      </g>
      <g class="axis">
        <line x1={pad.left} x2={W - pad.right} y1={sy(0)} y2={sy(0)} />
        <line x1={pad.left} x2={pad.left} y1={pad.top} y2={sy(0)} />
        {#each yTicks as t (t)}<text x={pad.left - 6} y={sy(t) + 4} text-anchor="end">{fmt(t, 3)}</text>{/each}
        {#each xTicks as t (t)}{#if sx(t) > pad.left + 14}<text x={sx(t)} y={H - pad.bottom + 16} text-anchor="middle">{fmt(t, 2)}</text>{/if}{/each}
      </g>
      <g clip-path="url(#dg-clip)">
        {#if D.kind === 'categorical'}
          {#each D.ps as p, i}
            <rect class="bar" class:pick={i === clsClamped} x={sx(i + 1) - barW / 2} y={sy(p)} width={barW} height={Math.max(0, sy(0) - sy(p))} />
          {/each}
        {:else if discrete}
          {#each discrete.ks as j, i}
            <rect class="bar" class:pick={j === k} x={sx(j) - barW / 2} y={sy(discrete.ps[i])} width={barW} height={Math.max(0, sy(0) - sy(discrete.ps[i]))} />
          {/each}
          {#if overlayDots}
            <path class="ov-line" d={overlayLine} />
            {#each discrete.ks as j, i}<circle class="ov-dot" cx={sx(j)} cy={sy(overlayPoints[i])} r="3" />{/each}
          {/if}
          {#if overlayCurve}<path class="ov-curve" d={overlayCurve} />{/if}
        {:else if cont}
          {#if shade}<path class="shade" d={shade} />{/if}
          <path class="curve" d={outline} />
        {/if}
        {#if hasSpread}
          <line class="mean" x1={meanX} x2={meanX} y1={pad.top} y2={sy(0)} />
          <g class="sdbar">
            <line x1={sdL} x2={sdR} y1={bracketY} y2={bracketY} />
            <line x1={sdL} x2={sdL} y1={bracketY - 5} y2={bracketY + 5} />
            <line x1={sdR} x2={sdR} y1={bracketY - 5} y2={bracketY + 5} />
          </g>
        {:else if D.kind !== 'categorical'}
          <line class="mean" x1={meanX} x2={meanX} y1={pad.top} y2={sy(0)} />
        {/if}
      </g>
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><span class="sw bar-sw"></span>{D.kind === 'continuous' ? 'density (blue area: the chosen probability)' : 'probability'}</span>
    {#if D.kind !== 'categorical'}
      <span class="lg"><span class="sw mean-sw"></span>mean</span>
      <span class="lg"><span class="sw sd-sw"></span>mean ± one standard deviation</span>
    {/if}
    {#if D.kind === 'discrete' || D.kind === 'categorical'}<span class="lg"><span class="sw pick-sw"></span>the value you chose (outlined)</span>{/if}
    {#if overlayOk}<span class="lg"><span class="sw ov-sw"></span>{overlayName} (approximation)</span>{/if}
  </p>

  {#if key === 'binomial'}
    <div class="chips" role="group" aria-label="Compare with an approximation">
      <span class="lab">Compare with</span>
      {#each [['none', 'nothing'], ['poisson', 'Poisson'], ['gauss', 'Gaussian']] as [o, lbl]}
        <button type="button" class="btn btn-small" aria-pressed={overlay === o} onclick={() => (overlay = o as typeof overlay)}>{lbl}</button>
      {/each}
    </div>
  {:else if key === 'poisson'}
    <div class="chips" role="group" aria-label="Compare with a binomial">
      <span class="lab">Compare with</span>
      {#each [['none', 'nothing'], ['binom', 'Binomial(n, λ/n)']] as [o, lbl]}
        <button type="button" class="btn btn-small" aria-pressed={overlay === o} onclick={() => (overlay = o as typeof overlay)}>{lbl}</button>
      {/each}
    </div>
    {#if overlay === 'binom'}
      <div class="widget-controls"><Slider label="n (number of trials)" bind:value={nOver} min={1} max={200} step={1} digits={0} /></div>
    {/if}
  {/if}
  {#if overlayStatus}<p class="widget-hint" data-testid="overlay-status">{overlayStatus}</p>{/if}

  <div class="widget-controls pick">
    {#if D.kind === 'categorical'}
      <div class="chips inline" role="group" aria-label="Class to read">
        <span class="lab">Class to read</span>
        {#each Array.from({ length: K }, (_, i) => i) as i}
          <button type="button" class="btn btn-small" aria-pressed={clsClamped === i} onclick={() => (cls = i)}>{i + 1}</button>
        {/each}
      </div>
    {:else if discrete}
      <Slider label="Value k to read" bind:value={kPick} min={kLo} max={kHi} step={1} digits={0} format={() => String(k)} />
    {:else if key === 'gaussian'}
      <div class="chips inline" role="group" aria-label="Interval around the mean">
        <span class="lab">Shade</span>
        {#each [1, 2, 3] as m}
          <button type="button" class="btn btn-small" onclick={() => { zLo = -m; zHi = m; }}>±{m}σ</button>
        {/each}
      </div>
      <Slider label="Lower end" bind:value={zLo} min={-4} max={4} step={0.1} digits={1} format={(v) => `z = ${fmt(v, 1)}, x = ${fmt(mu + sigma * v, 2)}`} />
      <Slider label="Upper end" bind:value={zHi} min={-4} max={4} step={0.1} digits={1} format={(v) => `z = ${fmt(v, 1)}, x = ${fmt(mu + sigma * v, 2)}`} />
    {:else}
      <Slider label="Lower end of the interval" bind:value={uLo} min={-4} max={4} step={0.25} digits={2} />
      <Slider label="Upper end of the interval" bind:value={uHi} min={-4} max={4} step={0.25} digits={2} />
    {/if}
  </div>

  <div class="readouts two" data-testid="readouts">
    {#if D.kind === 'categorical'}
      <span class="full">class {clsClamped + 1} has probability <b data-testid="pk">{fp(D.ps[clsClamped])}</b></span>
      <span class="full">one-hot vector of class {clsClamped + 1}: <b data-testid="onehot">({Array.from({ length: K }, (_, i) => (i === clsClamped ? 1 : 0)).join(', ')})</b></span>
      <span class="full">all {K} probabilities add to <b data-testid="total">{fmt(D.sum, 4)}</b></span>
      <span class="full">mean and variance: <b data-testid="mean">not defined for class names</b></span>
    {:else}
      <span>mean = <b data-testid="mean">{fmt(mean, 4)}</b></span>
      <span>variance = <b data-testid="var">{fmt(variance, 4)}</b></span>
      <span>standard deviation = <b data-testid="sd">{fmt(sd, 4)}</b></span>
      {#if discrete}
        <span>P(X = {k}) = <b data-testid="pk">{fp(pk)}</b></span>
        <span>P(X ≤ {k}) = <b data-testid="pcdf">{fp(pcum)}</b></span>
        <span>total of all bars = <b data-testid="total">{fmt(discrete.ps.reduce((s, v) => s + v, 0) + discrete.hidden, 4)}</b></span>
      {:else if cont}
        <span class="full">{lowerUpper()} = <b data-testid="pint">{fp(pint)}</b></span>
        <span>P(X ≤ {fmt(iHi, 2)}) = <b data-testid="pcdf">{fp(pcdf)}</b></span>
        <span>highest density = <b data-testid="peak">{fmt(cont.peak, 4)}</b></span>
      {/if}
    {/if}
  </div>

  <div class="chips tryrow" role="group" aria-label="Examples to try">
    <span class="lab">Try</span>
    <button type="button" class="btn btn-small" onclick={() => preset('rare')}>Rare events: Binomial(100, 0.03) and Poisson</button>
    <button type="button" class="btn btn-small" onclick={() => preset('large')}>Large n: Binomial(100, 0.5) and Gaussian</button>
    <button type="button" class="btn btn-small" onclick={() => preset('narrow')}>Narrow Gaussian</button>
  </div>
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; margin: 0.5rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .chips.inline { margin: 0.3rem 0 0; }
  .lab { font-size: 0.9rem; font-weight: 600; }
  .what { margin: 0.6rem 0.25rem 0; font-size: 0.9rem; color: var(--text-muted); }
  .chart-title { margin: 1rem 0.25rem 0.1rem; font-weight: 600; font-size: 0.9rem; }
  .chart { width: 100%; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .bar { fill: var(--c-value); opacity: 0.55; }
  .bar.pick { opacity: 1; stroke: var(--text); stroke-width: 1.5; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 2.25; stroke-linejoin: round; }
  .shade { fill: var(--c-value); opacity: 0.4; }
  .mean { stroke: var(--text); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .sdbar line { stroke: var(--text); stroke-width: 2; }
  .ov-dot { fill: var(--bg-elev); stroke: var(--c-second); stroke-width: 2; }
  .ov-line { fill: none; stroke: var(--c-second); stroke-width: 1.25; opacity: 0.7; }
  .ov-curve { fill: none; stroke: var(--c-second); stroke-width: 2.25; }
  .legend { margin: 0.2rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 14px; height: 10px; margin-right: 0.3rem; vertical-align: middle; }
  .bar-sw { background: var(--c-value); opacity: 0.7; }
  .pick-sw { background: var(--c-value); outline: 1.5px solid var(--text); }
  .mean-sw { height: 0; border-top: 2px dashed var(--text); }
  .sd-sw { height: 0; border-top: 3px solid var(--text); }
  .ov-sw { height: 0; border-top: 3px solid var(--c-second); }
  .readouts b { color: var(--c-value); }
  .tryrow { margin-top: 0.8rem; }
  .pick { margin-top: 0.6rem; }
</style>
