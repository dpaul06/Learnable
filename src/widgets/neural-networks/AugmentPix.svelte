<script lang="ts">
  // One small picture (8x8 or 16x16) drawn at its own size on a canvas and scaled up by CSS with hard pixel edges.
  // Value 0 is black and 1 is full brightness. Colour pictures use their own colours, so the picture looks the same in light and dark mode.
  let { data, w, h, c, label, testid }: { data: number[]; w: number; h: number; c: number; label: string; testid?: string } = $props();
  let cv: HTMLCanvasElement | undefined = $state();
  const bytes = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  $effect(() => {
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const im = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const r = c === 3 ? data[3 * i] : data[i], g = c === 3 ? data[3 * i + 1] : data[i], b = c === 3 ? data[3 * i + 2] : data[i];
      im.data[4 * i] = bytes(r); im.data[4 * i + 1] = bytes(g); im.data[4 * i + 2] = bytes(b); im.data[4 * i + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
  });
  const px = $derived(data.map((v) => Math.round(v * 1000) / 1000).join(','));
</script>

<canvas bind:this={cv} width={w} height={h} role="img" aria-label={label} data-testid={testid} data-pixels={px}></canvas>

<style>
  canvas { display: block; width: 100%; aspect-ratio: 1; image-rendering: pixelated; border: 1px solid var(--border); border-radius: 4px; background: #000; }
</style>
