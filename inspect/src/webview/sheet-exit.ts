const SHEET_EXIT_MS = 160;
const SHEET_EXIT_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const SHEET_EXIT_SHIFT = 'translate3d(0, 18px, 0)';

export function slideOutSheet(): void {
  const source = document.querySelector<HTMLElement>('.chat-column .overlay');
  if (!source || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  const ghost = source.cloneNode(true) as HTMLElement;
  ghost.setAttribute('inert', '');
  ghost.dataset.testid = 'controls-leaving';
  ghost.style.pointerEvents = 'none';
  source.after(ghost);

  const timing = { duration: SHEET_EXIT_MS, easing: SHEET_EXIT_EASING, fill: 'forwards' as const };
  const run = ghost.querySelector('.sheet')?.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: SHEET_EXIT_SHIFT }], timing);
  ghost.querySelector('.scrim')?.animate([{ opacity: 1 }, { opacity: 0 }], timing);
  run ? void run.finished.then(() => ghost.remove()) : ghost.remove();
}
