import type { CanvasSurface } from './page-bridge';

export function canvasSurface(): CanvasSurface {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;background-color:var(--ui-canvas-bg);color:var(--ui-canvas-dot)';
  document.body.append(probe);
  const style = getComputedStyle(probe);
  const surface = { base: style.backgroundColor, dot: style.color };
  probe.remove();

  return surface;
}
