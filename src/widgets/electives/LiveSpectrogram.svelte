<script lang="ts">
  // P11.2 signature widget: a scrolling spectrogram (3 s of history, one new column every 10 ms), linear or mel,
  // with a choice of window length. The input is either a synthetic demo sound made in the browser (default; the
  // same on every machine, so tests and readers without a microphone see the same thing) or the microphone, which
  // is requested ONLY after the reader presses the microphone button. Microphone samples never leave this page:
  // they go into a ring buffer of a few seconds in memory, are drawn, and are overwritten. Nothing is recorded or sent.
  import { onMount, untrack } from 'svelte';
  import {
    RATE, HOP_MS, COLS, ROWS, nfftFor, WINDOWS_MS, MEL_BANDS, SOUNDS, getSound, framePower, melFilterbank, rowsFromPower,
    summarise, colorIndex, COLORS, frameCount, yFraction, type SoundId, type Filterbank,
  } from './spectrogramFns';

  let source = $state<'demo' | 'mic'>('demo');
  let sound = $state<SoundId>('sweep');
  let winMs = $state<number>(50);
  let scale = $state<'linear' | 'mel'>('linear');
  let zoom = $state<'full' | 'low'>('full'); // pitches up to the Nyquist frequency, or up to 2 kHz
  let range = $state(70);
  let running = $state(true);
  let listen = $state(false);
  let mic = $state<'off' | 'asking' | 'on' | 'error'>('off');
  let micMsg = $state('');
  let lite = $state(false);
  let rate = $state(RATE); // samples per second of the signal that is being drawn (the microphone may differ)
  let sum = $state({ hz: 0, db: -120, peaks: 0 });
  let frames = $state(0);
  let canvas: HTMLCanvasElement | undefined = $state();

  const hop = $derived(Math.round((rate * HOP_MS) / 1000));
  const win = $derived(Math.round((rate * winMs) / 1000));
  const step = $derived(rate / win); // Hz between independent frequencies for a window of this length
  const info = $derived(SOUNDS.find((s) => s.id === sound)!);
  const nyq = $derived(rate / 2);
  const fmax = $derived(zoom === 'low' ? Math.min(2000, nyq) : nyq);
  const tickList = $derived(
    zoom === 'low'
      ? (scale === 'mel' ? [100, 250, 500, 1000, 2000] : [0, 500, 1000, 1500, 2000])
      : (scale === 'mel' ? [100, 500, 1000, 2000, 4000] : [0, 2000, 4000, 6000, 8000]),
  );
  const ticks = $derived(tickList.filter((f) => f <= fmax + 1).map((f) => ({ f, y: yFraction(f, scale, fmax) })));
  const fmt = (v: number) => Math.round(v).toLocaleString('en-US');
  const label = (f: number) => (f >= 1000 ? `${f / 1000} kHz` : `${f} Hz`);

  // ---- the engine (plain variables: they change every frame and need no reactivity) ----
  const CAP = RATE * 6;
  let hist = new Float32Array(CAP);
  let wrote = 0; // samples written so far (absolute count)
  let nextK = 0; // index of the next frame to compute
  let store: Float32Array[] = new Array(COLS);
  let lastPower: Float32Array | null = null;
  let recent: Float32Array[] = []; // the last few power spectra, averaged for the readout
  let lastRows: Float32Array | null = null; // rows of the last frame that was computed
  let loop = getSound('sweep');
  let loopPos = 0;
  let acc = 0;
  let fbCache: { rate: number; nfft: number; fb: Filterbank } | null = null;
  let img: ImageData | null = null;
  let dirty = true;
  let raf = 0;
  let lastT = 0;
  let lastSum = 0;
  // microphone parts
  let stream: MediaStream | null = null;
  let actx: AudioContext | null = null;
  let queue: Float32Array[] = [];
  const QUEUE_MAX = 400; // blocks of 128 samples (about a second): anything more is dropped, so memory cannot grow
  let micToken = 0; // changes whenever the microphone is stopped, so a start that is still waiting for permission can tell it was cancelled
  let decAcc = 0;
  let decN = 0;
  let factor = 1;
  // playing a demo sound aloud (never the microphone)
  let outCtx: AudioContext | null = null;
  let outSrc: AudioBufferSourceNode | null = null;

  function filterbank(): Filterbank {
    const nfft = nfftFor(win);
    if (!fbCache || fbCache.rate !== rate || fbCache.nfft !== nfft) fbCache = { rate, nfft, fb: melFilterbank(rate, nfft) };
    return fbCache.fb;
  }
  function push(v: number) {
    hist[wrote % CAP] = v;
    wrote++;
  }
  function computeFrame(k: number) {
    // for windows longer than 64 ms neighbouring frames are almost the same, so every second frame is copied (this halves the work)
    if (win > 1024 && k % 2 !== 0 && lastRows) { store[k % COLS] = lastRows; return; }
    const start = k * hop;
    const p = framePower((i) => hist[(start + i) % CAP], win, nfftFor(win));
    store[k % COLS] = lastRows = rowsFromPower(p, scale, filterbank(), rate, fmax);
    lastPower = p;
    recent.push(p);
    if (recent.length > 5) recent.shift();
  }
  function catchUp() {
    const kMax = frameCount(wrote, win, hop) - 1;
    while (nextK <= kMax) computeFrame(nextK++);
    frames = nextK;
    dirty = true;
  }
  function recomputeAll() {
    const kMax = frameCount(wrote, win, hop) - 1;
    nextK = Math.max(0, kMax - COLS + 1);
    lastPower = null;
    recent = [];
    lastRows = null;
    catchUp();
    lastSum = 0;
  }
  function resetBuffers() {
    hist = new Float32Array(CAP);
    wrote = 0; nextK = 0; acc = 0; decAcc = 0; decN = 0; queue = []; lastPower = null; recent = []; lastRows = null; store = new Array(COLS);
  }
  function feedDemo(n: number) {
    for (let i = 0; i < n; i++) { push(loop[loopPos]); loopPos = (loopPos + 1) % loop.length; }
  }
  function loadDemo(id: SoundId) {
    stopMic(); // choosing a demo sound always releases the microphone first
    sound = id;
    source = 'demo';
    rate = RATE;
    loop = getSound(id);
    loopPos = 0;
    resetBuffers();
    feedDemo(3 * RATE); // the picture starts full: the first three seconds of the sound
    recomputeAll();
    restartAudio();
  }

  function draw() {
    const g = canvas?.getContext('2d');
    if (!g) return;
    if (!img) img = g.createImageData(COLS, ROWS);
    const d = img.data;
    const kLast = nextK - 1;
    for (let c = 0; c < COLS; c++) {
      const k = kLast - (COLS - 1 - c);
      const rows = k >= 0 ? store[k % COLS] : undefined;
      for (let r = 0; r < ROWS; r++) {
        const i = ((ROWS - 1 - r) * COLS + c) * 4;
        const ci = rows ? colorIndex(rows[r], range) : 0;
        d[i] = COLORS[ci * 3]; d[i + 1] = COLORS[ci * 3 + 1]; d[i + 2] = COLORS[ci * 3 + 2]; d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    dirty = false;
  }

  function tick(now: number) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.25, Math.max(0, (now - lastT) / 1000));
    lastT = now;
    if (running) {
      if (source === 'demo') {
        acc += dt * RATE;
        const n = Math.floor(acc);
        acc -= n;
        if (n > 0) { feedDemo(n); catchUp(); }
      } else if (mic === 'on') {
        drain();
        catchUp();
        if (lite && wrote >= COLS * hop + win) stopMic('Stopped after three seconds (Lite Mode). The microphone is released and the raw sound is cleared; the picture stays until you pick a sound.', true); // Lite Mode: record three seconds, then stop
      }
    } else queue = [];
    if (dirty) draw();
    if (now - lastSum > 250 && lastPower) {
      lastSum = now;
      const mean = new Float32Array(lastPower.length);
      for (const q of recent) for (let k = 0; k < mean.length; k++) mean[k] += q[k] / recent.length;
      sum = summarise(mean, rate, (lastPower.length - 1) * 2);
    }
  }

  // ---- microphone ----
  const WORKLET = `class Tap extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true;}}registerProcessor('tap',Tap);`;
  function drain() {
    const q = queue;
    queue = [];
    for (const block of q) {
      for (let i = 0; i < block.length; i++) {
        decAcc += block[i]; decN++;
        if (decN === factor) { push(decAcc / factor); decAcc = 0; decN = 0; }
      }
    }
  }
  async function startMic() {
    stopMic();
    stopAudio();
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === 'undefined') {
      mic = 'error';
      micMsg = 'This browser (or this page address) cannot give a web page the microphone. The demo sounds still work.';
      return;
    }
    const token = ++micToken;
    mic = 'asking';
    micMsg = 'Waiting for your browser to ask for permission…';
    let got: MediaStream;
    try {
      got = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      if (token !== micToken) return;
      mic = 'error';
      const name = (e as DOMException)?.name;
      micMsg = name === 'NotAllowedError' ? 'The microphone was not allowed, so nothing was started. The demo sounds still work.'
        : name === 'NotFoundError' ? 'No microphone was found. The demo sounds still work.'
        : 'The microphone could not be started. The demo sounds still work.';
      return;
    }
    if (token !== micToken) { got.getTracks().forEach((t) => t.stop()); return; } // Stop was pressed while the browser was asking
    stream = got;
    try {
      const ctx = new AudioContext();
      actx = ctx;
      await ctx.resume();
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      if (token !== micToken) return; // stopMic has already released everything
      const node = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 1, outputChannelCount: [1] });
      node.port.onmessage = (e) => { if (mic === 'on' && running && queue.length < QUEUE_MAX) queue.push(e.data as Float32Array); };
      const silent = ctx.createGain();
      silent.gain.value = 0; // the sound is never played: this only keeps the graph running
      ctx.createMediaStreamSource(got).connect(node);
      node.connect(silent).connect(ctx.destination);
      factor = Math.max(1, Math.round(ctx.sampleRate / RATE));
      rate = ctx.sampleRate / factor;
      source = 'mic';
      resetBuffers();
      running = true;
      mic = 'on';
      micMsg = 'Listening. The sound is drawn here and nothing is kept or sent.';
      recomputeAll();
    } catch {
      if (token !== micToken) return;
      stopMic();
      mic = 'error';
      micMsg = 'The microphone could not be started. The demo sounds still work.';
    }
  }
  // Releases the microphone and clears the last seconds of sound. keepPicture: Lite Mode keeps the picture it drew.
  function stopMic(why = 'Stopped. The microphone is released and the last seconds of sound are cleared.', keepPicture = false) {
    micToken++;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    if (actx) { void actx.close(); actx = null; }
    queue = [];
    if (mic === 'on' || mic === 'asking') {
      const wasOn = mic === 'on';
      mic = 'off';
      micMsg = wasOn ? why : 'Cancelled. Nothing was started.';
      if (wasOn) {
        hist.fill(0);
        decAcc = 0; decN = 0;
        if (!keepPicture) {
          store = new Array(COLS); lastPower = null; recent = []; lastRows = null;
          sum = { hz: 0, db: -120, peaks: 0 };
          dirty = true;
        }
      }
    }
  }

  // ---- playing the demo aloud ----
  function stopAudio() {
    try { outSrc?.stop(); } catch { /* already stopped */ }
    outSrc = null;
    if (outCtx) { void outCtx.close(); outCtx = null; }
  }
  function restartAudio() {
    stopAudio();
    if (!listen || source !== 'demo' || !running) return;
    try {
      outCtx = new AudioContext({ sampleRate: RATE });
      const buf = outCtx.createBuffer(1, loop.length, RATE);
      buf.copyToChannel(loop, 0);
      const s = outCtx.createBufferSource();
      s.buffer = buf; s.loop = true;
      const gain = outCtx.createGain();
      gain.gain.value = 0.25;
      s.connect(gain).connect(outCtx.destination);
      s.start(0, loopPos / RATE);
      outSrc = s;
    } catch { stopAudio(); }
  }

  onMount(() => {
    const sync = () => {
      lite = document.documentElement.dataset.lite === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (lite) { running = false; stopMic('Stopped (Lite Mode). The microphone is released and the last seconds of sound are cleared.'); }
    };
    const hidden = () => { if (document.hidden) stopMic('Stopped because this tab was hidden. The microphone is released and the last seconds of sound are cleared.'); };
    const leave = () => stopMic();
    sync();
    window.addEventListener('lml-lite-change', sync);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', leave);
    loadDemo(sound);
    raf = requestAnimationFrame(tick);
    // make the other demo sounds in idle moments, so that choosing one is quick
    const pending = SOUNDS.map((s) => s.id);
    let timer = 0;
    const warm = () => { const id = pending.shift(); if (id) { getSound(id); timer = window.setTimeout(warm, 60); } };
    timer = window.setTimeout(warm, 600);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('lml-lite-change', sync);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', leave);
      stopMic();
      stopAudio();
    };
  });
  $effect(() => { void [winMs, scale, zoom]; untrack(() => { if (wrote > 0) recomputeAll(); }); });
  $effect(() => { void range; dirty = true; });
  $effect(() => { void [listen, running]; untrack(restartAudio); });

  const describe = $derived(
    `Spectrogram of the ${source === 'mic' ? 'microphone' : info.label.toLowerCase()}, ${scale === 'mel' ? 'mel' : 'linear'} frequency scale up to ${fmt(fmax)} hertz, ${winMs} millisecond window. ` +
      (source === 'mic' ? 'Bright places are loud pitches, with the newest sound at the right.' : info.what),
  );
  const loudest = $derived(sum.db < -100 ? 'silence' : `${fmt(sum.hz)} Hz at ${Math.round(sum.db)} dB`);
</script>

<div class="widget ls" data-testid="ls-root" role="group" aria-label="Live spectrogram"
  data-source={source} data-sound={sound} data-win={winMs} data-scale={scale} data-zoom={zoom} data-running={running} data-lite={lite}
  data-mic={mic} data-rate={rate} data-frames={frames} data-peak-hz={Math.round(sum.hz)} data-peak-db={Math.round(sum.db)} data-peaks={sum.peaks}>
  <div class="ls-ctl" role="group" aria-label="Choose a sound">
    <span class="ls-l">Demo sounds (made in your browser)</span>
    <div class="ls-row">
      {#each SOUNDS as s (s.id)}
        <button type="button" class="ls-pill" aria-pressed={source === 'demo' && sound === s.id} data-testid={`ls-sound-${s.id}`} onclick={() => loadDemo(s.id)}>{s.label}</button>
      {/each}
    </div>
  </div>

  <div class="ls-mic">
    <div class="ls-row">
      {#if mic === 'on' || mic === 'asking'}
        <button type="button" class="ls-pill ls-primary" data-testid="ls-mic-stop" onclick={() => stopMic()}>Stop the microphone</button>
      {:else}
        <button type="button" class="ls-pill ls-primary" data-testid="ls-mic" onclick={startMic}>Use my microphone</button>
      {/if}
    </div>
    <p class="ls-sm" data-testid="ls-privacy">This asks your browser for permission. The sound is analysed inside this page and is <b>not recorded, saved or sent anywhere</b>: only the last few seconds stay in memory, to draw the picture. Stop (or choosing a demo sound, or hiding this tab) releases the microphone and clears those seconds.</p>
    <p class="ls-sm ls-status" role="status" data-testid="ls-micmsg">{micMsg}</p>
  </div>

  <div class="ls-ctl" role="group" aria-label="Window length">
    <span class="ls-l">Window length (time against frequency detail)</span>
    <div class="ls-row">
      {#each WINDOWS_MS as w (w)}
        <button type="button" class="ls-pill ls-sm-pill" aria-pressed={winMs === w} data-testid={`ls-win-${w}`} onclick={() => (winMs = w)}>{w} ms</button>
      {/each}
    </div>
  </div>
  <div class="ls-ctl" role="group" aria-label="Frequency scale and pitch range">
    <span class="ls-l">Frequency scale and pitch range</span>
    <div class="ls-row">
      <button type="button" class="ls-pill ls-sm-pill" aria-pressed={scale === 'linear'} data-testid="ls-scale-linear" onclick={() => (scale = 'linear')}>Linear</button>
      <button type="button" class="ls-pill ls-sm-pill" aria-pressed={scale === 'mel'} data-testid="ls-scale-mel" aria-label={`Mel, ${MEL_BANDS} bands`} onclick={() => (scale = 'mel')}>Mel</button>
      <button type="button" class="ls-pill ls-sm-pill" aria-pressed={zoom === 'full'} data-testid="ls-zoom-full" onclick={() => (zoom = 'full')}>To {Math.round(nyq / 100) / 10} kHz</button>
      <button type="button" class="ls-pill ls-sm-pill" aria-pressed={zoom === 'low'} data-testid="ls-zoom-low" onclick={() => (zoom = 'low')}>To 2 kHz</button>
    </div>
  </div>

  <div class="ls-pic">
    <div class="ls-yaxis" aria-hidden="true">
      {#each ticks as t (t.f)}<span style={`bottom:${t.y * 100}%;transform:translateY(${t.y > 0.95 ? '100%' : t.y < 0.05 ? '0' : '50%'})`}>{label(t.f)}</span>{/each}
    </div>
    <canvas bind:this={canvas} width={COLS} height={ROWS} role="img" aria-label={describe} data-testid="ls-canvas"></canvas>
  </div>
  <div class="ls-xaxis" aria-hidden="true"><span>3 s ago</span><span>2 s</span><span>1 s</span><span>now</span></div>

  <div class="ls-ctl ls-play">
    {#if source === 'demo'}
      <button type="button" class="ls-pill" aria-pressed={running} data-testid="ls-run" onclick={() => (running = !running)}>{running ? 'Pause' : 'Play'}</button>
    {/if}
    <label class="ls-range">Range shown: <output data-testid="ls-range-out">{range} dB</output>
      <input type="range" min="30" max="100" step="5" bind:value={range} aria-valuetext={`${range} decibels`} data-testid="ls-range" />
    </label>
    {#if source === 'demo'}
      <label class="ls-check"><input type="checkbox" bind:checked={listen} data-testid="ls-listen" /> Play aloud (lower your volume first)</label>
    {/if}
    {#if lite}<p class="ls-sm" data-testid="ls-lite">Lite Mode: the picture stays still until you press Play, and the microphone listens for three seconds and then stops by itself.</p>{/if}
  </div>

  <div class="ls-read" data-testid="ls-read">
    <p><span class="ls-k">Window:</span> <span data-testid="ls-winread">{winMs} ms = {fmt(win)} samples</span> (a column every {HOP_MS} ms). <span class="ls-k">Frequency step:</span> <span data-testid="ls-step">{step >= 100 ? fmt(step) : (Math.round(step * 10) / 10).toString()} Hz</span>, which is {fmt(rate)} Hz divided by {fmt(win)}: pitches closer than about two steps blur.</p>
    <p><span class="ls-k">Loudest pitch now:</span> <span data-testid="ls-loud">{loudest}</span>{#if sum.db >= -100}; separate peaks: <span data-testid="ls-peaks">{sum.peaks > 12 ? 'many' : sum.peaks}</span>{/if}.</p>
    <p class="ls-desc" data-testid="ls-desc">{source === 'mic' ? 'Microphone: bright places are loud pitches; the newest sound is at the right.' : `${info.label}: ${info.what}`}</p>
  </div>
</div>

<style>
  .ls { max-width: 38rem; margin-inline: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; font-size: 0.84rem; }
  .ls > * { min-width: 0; }
  .ls button:focus-visible, .ls input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .ls-ctl { display: grid; gap: 0.15rem; }
  .ls-l { font-weight: 600; font-size: 0.82rem; }
  .ls-row { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .ls-pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .ls-sm-pill { padding: 0.2rem 0.35rem; }
  .ls-pill[aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .ls-primary { border: 2px solid var(--accent); border-radius: 999px; padding-inline: 1rem; }
  .ls-mic { display: grid; gap: 0.25rem; padding: 0.4rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--c-value); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .ls-mic p { margin: 0; }
  .ls-sm { margin: 0; color: var(--text-muted); font-size: 0.78rem; overflow-wrap: anywhere; }
  .ls-status:empty { display: none; }
  .ls-pic { display: grid; grid-template-columns: 3.4rem minmax(0, 1fr); gap: 0.3rem; align-items: stretch; }
  .ls-pic canvas { width: 100%; height: 15rem; display: block; border: 1px solid var(--border); background: #000004; image-rendering: auto; }
  .ls-yaxis { position: relative; height: 15rem; font-size: 0.7rem; color: var(--text-muted); }
  .ls-yaxis span { position: absolute; right: 0; white-space: nowrap; }
  .ls-xaxis { display: flex; justify-content: space-between; padding-left: 3.7rem; font-size: 0.7rem; color: var(--text-muted); }
  .ls-play { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.9rem; }
  .ls-range { display: grid; gap: 0.1rem; font-weight: 600; }
  .ls-range input { width: min(100%, 12rem); min-height: 36px; accent-color: var(--accent); }
  .ls-check { display: flex; gap: 0.4rem; align-items: center; min-height: 36px; font-weight: 600; }
  .ls-check input { width: 1.25rem; height: 1.25rem; }
  .ls-read { border: 1px solid var(--border); border-left: 4px solid var(--c-value); border-radius: var(--radius-sm); padding: 0.35rem 0.5rem; background: var(--bg-elev); display: grid; gap: 0.3rem; }
  .ls-read p { margin: 0; overflow-wrap: anywhere; }
  .ls-k { font-weight: 700; }
  .ls-desc { color: var(--text-muted); }
  :global(html[data-lite='true']) .ls * { transition: none; animation: none; }
</style>
