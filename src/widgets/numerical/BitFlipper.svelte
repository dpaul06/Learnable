<script lang="ts">
  // P1.G1: the bit-flipper. Tap bits to flip them and read the value they encode; type a number to see the nearest
  // value the format can hold and the rounding error. One decoder and one encoder (bitFlipperFns.ts) serve every format.
  // No animation anywhere (nothing to turn off in Lite Mode).
  import {
    FORMATS, fmtOf, fieldOf, decode, encode, gapUp, stepPattern, notable, parseNumber, digitsFor, show,
    type FormatKey,
  } from './bitFlipperFns';

  let fkey = $state<FormatKey>('fp32');
  let bits = $state<number[]>(encode(fmtOf('fp32'), -6.5).bits);
  let text = $state('0.1');
  let W = $state(360);

  const F = $derived(fmtOf(fkey));
  const D = $derived(decode(F, bits));
  const sig = $derived(digitsFor(F));
  const cols = $derived(F.n <= 8 ? F.n : W >= 560 ? 16 : 8);
  const isInt = $derived(F.kind === 'int');

  const group = $derived(
    isInt ? bits.join('') : [bits.slice(0, 1).join(''), bits.slice(1, 1 + F.e).join(''), bits.slice(1 + F.e).join('')].join(' '),
  );
  const hex = $derived.by(() => {
    let s = '';
    for (let i = 0; i < bits.length; i += 4) s += parseInt(bits.slice(i, i + 4).join(''), 2).toString(16).toUpperCase();
    return '0x' + s;
  });

  const clsText = $derived.by(() => {
    switch (D.cls) {
      case 'zero': return D.sign ? 'negative zero' : 'positive zero';
      case 'subnormal': return 'subnormal number (exponent field 0, fraction not 0)';
      case 'normal': return 'normal number';
      case 'inf': return D.sign ? 'negative infinity' : 'positive infinity';
      case 'nan': return 'not a number';
      default: return 'integer';
    }
  });

  // The "formula filled in", as separate short lines.
  const lines = $derived.by(() => {
    if (isInt) {
      const terms = bits.map((b, i) => ({ b, w: i === 0 ? -128 : 2 ** (7 - i) })).filter((t) => t.b === 1);
      const sum = terms.length === 0 ? '0' : terms.map((t, i) => (i === 0 ? `${t.w}` : t.w < 0 ? `− ${-t.w}` : `+ ${t.w}`)).join(' ').replace('-', '−');
      return [
        { id: 'sign', text: `weights: bit 7 counts −128; bits 6…0 count 64, 32, 16, 8, 4, 2, 1` },
        { id: 'exp', text: `bits set to 1: ${terms.length === 0 ? 'none' : terms.map((t) => String(t.w).replace('-', '−')).join(', ')}` },
        { id: 'sig', text: `sum: ${sum}` },
        { id: 'value', text: `value = ${show(D.value, 4)}` },
      ];
    }
    const sg = D.sign ? '−1' : '+1';
    const out: { id: string; text: string }[] = [];
    out.push({ id: 'sign', text: `sign: bit S = ${D.sign}, so the sign factor is ${sg}` });
    const eAll = 2 ** F.e - 1;
    if (D.cls === 'normal') {
      out.push({ id: 'exp', text: `exponent: field ${D.E} − bias ${F.bias} = ${String(D.unbiased).replace('-', '−')}, so the scale is 2${sup(D.unbiased)} = ${show(2 ** D.unbiased, 7)}` });
      out.push({ id: 'sig', text: `significand: 1 + ${D.M}/2${sup(F.m)} = ${show(1 + D.M / 2 ** F.m, 10)} (the leading 1 is not stored)` });
      out.push({ id: 'value', text: `value = ${sg} × ${show(2 ** D.unbiased, 7)} × ${show(1 + D.M / 2 ** F.m, 10)} = ${show(D.value, sig)}` });
    } else if (D.cls === 'subnormal') {
      const ex = 1 - F.bias;
      out.push({ id: 'exp', text: `exponent: field 0 means subnormal; the exponent is fixed at 1 − ${F.bias} = ${String(ex).replace('-', '−')}, scale 2${sup(ex)} = ${show(2 ** ex, 7)}` });
      out.push({ id: 'sig', text: `significand: 0 + ${D.M}/2${sup(F.m)} = ${show(D.M / 2 ** F.m, 10)} (no leading 1)` });
      out.push({ id: 'value', text: `value = ${sg} × ${show(2 ** ex, 7)} × ${show(D.M / 2 ** F.m, 10)} = ${show(D.value, sig)}` });
    } else if (D.cls === 'zero') {
      out.push({ id: 'exp', text: 'exponent: field 0' });
      out.push({ id: 'sig', text: 'fraction: all zeros, so there is no number to scale' });
      out.push({ id: 'value', text: `value = ${D.sign ? '−0' : '+0'} (compares equal to the other zero)` });
    } else if (D.cls === 'inf') {
      out.push({ id: 'exp', text: `exponent: field ${D.E}, all ones: a special value` });
      out.push({ id: 'sig', text: 'fraction: all zeros, so the special value is infinity' });
      out.push({ id: 'value', text: `value = ${D.sign ? '−∞' : '+∞'}` });
    } else {
      out.push({ id: 'exp', text: `exponent: field ${D.E}${D.E === eAll ? ', all ones' : ''}` });
      out.push({ id: 'sig', text: F.kind === 'e4m3' ? 'fraction: all ones. E4M3 uses this one pattern for NaN and has no infinity' : 'fraction: not zero, so the special value is NaN' });
      out.push({ id: 'value', text: 'value = NaN (it compares unequal to everything, itself included)' });
    }
    return out;
  });

  function sup(n: number): string {
    const map: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
    return String(n).split('').map((c) => map[c]).join('');
  }

  const gp = $derived(gapUp(F, bits));
  const gapText = $derived.by(() => {
    if (D.cls === 'nan') return 'not applicable';
    if (D.cls === 'inf') return 'not applicable';
    if (gp.gap === null) return 'none: this is the largest finite value';
    const rel = D.value !== 0 ? ` (${show(gp.gap / Math.abs(D.value), 3)} of the value itself)` : '';
    return isInt ? `1 (the next integer is ${show(gp.next!, 4)})` : `${show(gp.gap, 4)}, to ${show(gp.next!, sig)}${rel}`;
  });

  // The typed number.
  const typed = $derived(parseNumber(text));
  const enc = $derived(typed === null ? null : encode(F, typed));
  const err = $derived.by(() => {
    if (typed === null || enc === null) return null;
    if (Number.isNaN(typed) || !Number.isFinite(typed) || Number.isNaN(enc.value) || !Number.isFinite(enc.value)) return null;
    const e = enc.value - typed;
    return { abs: e, rel: typed !== 0 ? Math.abs(e) / Math.abs(typed) : null };
  });
  const nearestText = $derived.by(() => {
    if (typed === null) return 'Type a number such as 0.1, 1e-8, 70000, inf or nan.';
    if (enc === null) return '';
    if (isInt && Number.isNaN(typed)) return 'int8 has no NaN pattern.';
    if (enc.overflow) {
      if (F.kind === 'ieee') return `Too big for ${F.name}: it rounds to ${enc.value < 0 ? '−∞' : '∞'}.`;
      if (F.kind === 'e4m3') return `Too big for ${F.name}, which has no infinity. Software may clip to ±448 (shown here) or give NaN.`;
      return `Out of range for int8 (−128 to 127). The widget clips to ${show(enc.value)}; real code may wrap around instead.`;
    }
    if (Number.isNaN(enc.value)) return 'NaN has its own pattern.';
    return `nearest ${F.name} value: ${show(enc.value, sig)}`;
  });
  const errText = $derived.by(() => {
    if (err === null || enc === null || enc.overflow) return '';
    if (err.abs === 0) return 'exact: no rounding error';
    const r = err.rel === null ? '' : `, relative ${show(err.rel, 3)}`;
    return `rounding error (stored − typed): ${show(err.abs, 3)}${r}`;
  });

  // Controls.
  function setFormat(k: FormatKey) {
    if (k === fkey) return;
    const v = D.value;
    const nf = fmtOf(k);
    const e = nf.kind === 'int' && !Number.isFinite(v) ? encode(nf, 0) : encode(nf, v);
    fkey = k;
    bits = e.bits;
  }
  function flip(i: number) {
    bits = bits.map((b, j) => (j === i ? 1 - b : b));
  }
  function apply() {
    if (enc) bits = enc.bits;
  }
  function setValue(x: number) {
    bits = encode(F, x).bits;
    text = Number.isNaN(x) ? 'nan' : x === Infinity ? 'inf' : String(x);
  }
  const N = $derived(notable(F));
  const jumps = $derived(
    isInt
      ? [
          { id: 'zero', label: '0', run: () => (bits = encode(F, 0).bits) },
          { id: 'one', label: '1', run: () => (bits = encode(F, 1).bits) },
          { id: 'minus-one', label: '−1', run: () => (bits = encode(F, -1).bits) },
          { id: 'max', label: '127', run: () => (bits = encode(F, 127).bits) },
          { id: 'min', label: '−128', run: () => (bits = encode(F, -128).bits) },
        ]
      : [
          { id: 'one', label: '1', run: () => (bits = encode(F, 1).bits) },
          { id: 'tenth', label: '0.1', run: () => setValue(0.1) },
          { id: 'max', label: 'Largest', run: () => (bits = N.max) },
          { id: 'min-normal', label: 'Smallest normal', run: () => (bits = N.minNormal) },
          { id: 'min-sub', label: 'Smallest subnormal', run: () => (bits = N.minSub) },
          { id: 'neg-zero', label: '−0', run: () => (bits = N.negZero) },
          ...(N.inf ? [{ id: 'inf', label: '∞', run: () => (bits = N.inf!) }] : []),
          { id: 'nan', label: 'NaN', run: () => (bits = N.nan) },
        ],
  );
  const legend = $derived(
    isInt
      ? [{ f: 'sign', t: 'b7: sign bit (weight −128)' }, { f: 'int', t: 'b6…b0: weights 64 … 1' }]
      : [{ f: 'sign', t: 'S: sign' }, { f: 'exp', t: `e: exponent (${F.e} bits)` }, { f: 'frac', t: `m: fraction (${F.m} bits)` }],
  );
</script>

<div class="widget bf-widget">
  <p class="widget-title">Flip the bits, read the number</p>
  <div class="widget-row" role="group" aria-label="Choose the number format">
    {#each FORMATS as q (q.key)}
      <button type="button" class="btn btn-small" aria-pressed={fkey === q.key} data-testid={`bf-fmt-${q.key}`} onclick={() => setFormat(q.key)}>{q.name}</button>
    {/each}
  </div>
  <p class="note" data-testid="bf-note">{F.note}</p>

  <div class="legend" aria-label="Colour key" role="group">
    {#each legend as l (l.f)}
      <span class="chip"><i class={`sw f-${l.f}`} aria-hidden="true"></i>{l.t}</span>
    {/each}
  </div>

  <div class="bits" bind:clientWidth={W} style:grid-template-columns={`repeat(${cols}, minmax(0, 40px))`} data-testid="bf-bits">
    {#each bits as b, i (i)}
      {@const fo = fieldOf(F, i)}
      <button type="button" class={`bit f-${fo.field}`} aria-pressed={b === 1} data-on={b} data-testid={`bf-bit-${fo.index}`}
        aria-label={`bit ${fo.index}, ${fo.name}`} onclick={() => flip(i)}>
        <span class="bi" aria-hidden="true">{fo.label}</span><span class="bv" aria-hidden="true">{b}</span>
      </button>
    {/each}
  </div>

  <div class="widget-row" role="group" aria-label="Jump to a notable pattern">
    {#each jumps as j (j.id)}
      <button type="button" class="btn btn-small" data-testid={`bf-jump-${j.id}`} onclick={j.run}>{j.label}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Step the whole pattern">
    <button type="button" class="btn btn-small" data-testid="bf-prev" onclick={() => (bits = stepPattern(bits, -1))}>Pattern − 1</button>
    <button type="button" class="btn btn-small" data-testid="bf-next" onclick={() => (bits = stepPattern(bits, 1))}>Pattern + 1</button>
    <span class="note">The pattern counted as a whole number.</span>
  </div>

  <div class="readouts" data-testid="bf-readouts">
    <div class="full">bits: <b data-testid="bf-pattern">{group}</b></div>
    <div class="full">hex: <b data-testid="bf-hex">{hex}</b></div>
    {#each lines as l (l.id)}
      <div class="full line" data-testid={`bf-line-${l.id}`}>{l.text}</div>
    {/each}
  </div>
  <p class={`status ${D.cls === 'nan' || D.cls === 'inf' ? 'warn' : 'good'}`} aria-live="polite" data-testid="bf-status">
    <span data-testid="bf-value">{show(D.value, sig)}</span> · {clsText}
  </p>
  <div class="readouts" data-testid="bf-gap-box">
    <div class="full">gap to the next number away from zero: <b data-testid="bf-gap">{gapText}</b></div>
  </div>

  <div class="typed">
    <label for="bf-input" class="lab">Type a number</label>
    <div class="widget-row tight">
      <input id="bf-input" class="num" type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false"
        bind:value={text} data-testid="bf-input" onkeydown={(e) => { if (e.key === 'Enter') apply(); }} />
      <button type="button" class="btn btn-small" data-testid="bf-apply" disabled={enc === null || (isInt && typed !== null && Number.isNaN(typed))} onclick={apply}>Show its bits</button>
    </div>
    <p class="res" data-testid="bf-nearest" aria-live="polite">{nearestText}</p>
    <p class="res" data-testid="bf-error">{errText}</p>
  </div>
  <p class="widget-hint">Typed numbers are read as 64-bit values first, then rounded to the chosen format (ties go to the even fraction). The colours are a second signal: every cell also carries its field letter and bit number.</p>
</div>

<style>
  .note { font-size: 0.88rem; color: var(--text-muted); margin: 0.4rem 0.25rem 0; overflow-wrap: anywhere; }
  .widget-row .note { margin: 0; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.3rem 0.9rem; margin: 0.6rem 0.25rem 0.5rem; font-size: 0.82rem; }
  .chip { display: inline-flex; align-items: center; gap: 0.35rem; overflow-wrap: anywhere; }
  .sw { display: inline-block; width: 14px; height: 14px; border-radius: 3px; flex: none; }
  .sw.f-sign, .bit.f-sign { --fc: var(--c-second); }
  .sw.f-exp, .bit.f-exp { --fc: var(--c-value); }
  .sw.f-frac, .bit.f-frac { --fc: var(--c-good); }
  .sw.f-int, .bit.f-int { --fc: var(--c-neutral); }
  .sw { background: var(--fc); }
  .bits { display: grid; gap: 4px; justify-content: start; margin: 0.2rem 0.25rem 0; }
  .bit {
    min-height: 46px; padding: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
    border: 2px solid var(--fc); border-radius: 6px; cursor: pointer; font-family: var(--font-mono);
    background: color-mix(in srgb, var(--fc) 12%, var(--bg-elev)); color: var(--text);
  }
  .bit[aria-pressed='true'] { background: var(--fc); color: var(--bg); }
  .bit:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
  .bi { font-size: 0.66rem; line-height: 1; font-weight: 700; letter-spacing: -0.02em; }
  .bv { font-size: 1.15rem; line-height: 1.25; font-weight: 800; }
  .readouts .line { overflow-wrap: anywhere; }
  .readouts b { overflow-wrap: anywhere; }
  .typed { margin: 0.9rem 0.25rem 0; }
  .lab { font-weight: 600; font-size: 0.9rem; }
  .widget-row.tight { margin-top: 0.3rem; }
  .num {
    flex: 1 1 8rem; min-width: 0; min-height: 40px; padding: 0.3rem 0.6rem; font: inherit; font-family: var(--font-mono);
    border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg); color: var(--text);
  }
  .res { margin: 0.35rem 0 0; font-size: 0.9rem; font-family: var(--font-mono); overflow-wrap: anywhere; min-height: 1.4em; }
  button[aria-pressed='true'].btn { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
</style>
