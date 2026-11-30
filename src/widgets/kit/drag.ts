// Pointer-based dragging that works the same for mouse, touch and pen.
// Usage in Svelte: <circle {@attach draggable(scalesGetter, (x, y) => ...)} />

import type { Scales } from './Plot.svelte';

export function draggable(getScales: () => Scales, onMove: (x: number, y: number) => void, onEnd?: () => void) {
  return (el: Element) => {
    const node = el as SVGElement;
    let active = false;
    const down = (e: PointerEvent) => {
      active = true;
      node.setPointerCapture(e.pointerId);
      node.classList.add('dragging');
      e.preventDefault();
    };
    const move = (e: PointerEvent) => {
      if (!active) return;
      const p = getScales().toData(e);
      onMove(p.x, p.y);
    };
    const up = (e: PointerEvent) => {
      if (!active) return;
      active = false;
      node.releasePointerCapture?.(e.pointerId);
      node.classList.remove('dragging');
      onEnd?.();
    };
    node.addEventListener('pointerdown', down);
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
    return () => {
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
    };
  };
}
