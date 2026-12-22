const BEAT_MS = 1000;
const STALL_MS = 2000;

export function stallWatch(stalled: (ms: number) => void, now: () => number = Date.now) {
  let last = now();
  const timer = setInterval(() => {
    const at = now();
    const late = at - last - BEAT_MS;
    last = at;
    if (late > STALL_MS) {
      stalled(late);
    }
  }, BEAT_MS);
  timer.unref();

  return () => clearInterval(timer);
}
