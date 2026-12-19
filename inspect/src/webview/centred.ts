const MARGIN_PX = 8;

export const shiftOf = (box: { left: number; right: number }, viewport: number): number => {
  if (box.left < MARGIN_PX) {
    return MARGIN_PX - box.left;
  }
  if (box.right > viewport - MARGIN_PX) {
    return viewport - MARGIN_PX - box.right;
  }

  return 0;
};

export function centred(node: HTMLElement) {
  const fit = () => {
    node.style.translate = '-50% 0';
    node.style.translate = `calc(-50% + ${shiftOf(node.getBoundingClientRect(), window.innerWidth)}px) 0`;
  };
  fit();
  const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
  watch?.observe(node);
  window.addEventListener('resize', fit);

  return {
    destroy() {
      watch?.disconnect();
      window.removeEventListener('resize', fit);
    }
  };
}
