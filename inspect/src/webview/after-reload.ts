const RELOAD_WAITS_MS = [300, 1000, 4000];

export function afterReload(measure: () => unknown): () => void {
  const timers = RELOAD_WAITS_MS.map((wait) => setTimeout(measure, wait));

  return () => timers.forEach(clearTimeout);
}
