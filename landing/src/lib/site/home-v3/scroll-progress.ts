const PROGRESS_VAR = '--p';
const REST_PROGRESS = 0.5;

export const progressOf = (rect: { top: number; height: number }, viewport: number): number => {
  const travel = rect.height - viewport;
  if (travel <= 0) {
    return REST_PROGRESS;
  }

  return Math.min(1, Math.max(0, -rect.top / travel));
};

export const trackProgress = (node: HTMLElement, reduced: boolean): (() => void) => {
  if (reduced) {
    node.style.setProperty(PROGRESS_VAR, String(REST_PROGRESS));
    return () => {};
  }

  let frame = 0;

  const update = () => {
    frame = 0;
    node.style.setProperty(PROGRESS_VAR, String(progressOf(node.getBoundingClientRect(), window.innerHeight)));
  };

  const schedule = () => {
    if (!frame) {
      frame = requestAnimationFrame(update);
    }
  };

  update();
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);

  return () => {
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    cancelAnimationFrame(frame);
  };
};
