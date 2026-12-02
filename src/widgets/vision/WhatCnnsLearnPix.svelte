<script lang="ts">
  // P5.8: a small pixel picture drawn on a canvas (nearest-neighbour scaling, so every pixel stays a sharp square).
  let { rgb, w, h, label = '' }: { rgb: ArrayLike<number>; w: number; h: number; label?: string } = $props();
  let cv: HTMLCanvasElement | undefined = $state();
  $effect(() => {
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const im = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      im.data[4 * i] = rgb[3 * i]; im.data[4 * i + 1] = rgb[3 * i + 1]; im.data[4 * i + 2] = rgb[3 * i + 2]; im.data[4 * i + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
  });
</script>

<canvas bind:this={cv} width={w} height={h} role="img" aria-label={label}></canvas>

<style>
  canvas { width: 100%; aspect-ratio: 1; display: block; image-rendering: pixelated; }
</style>
