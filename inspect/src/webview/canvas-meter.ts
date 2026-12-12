import type { Sample } from './canvas-budget';

export const TICK_MS = 1000;

type Memory = { usedJSHeapSize: number; jsHeapSizeLimit: number };

const heapRatioOf = (): number | null => {
  const memory = (performance as unknown as { memory?: Memory }).memory;

  return memory && memory.jsHeapSizeLimit > 0 ? memory.usedJSHeapSize / memory.jsHeapSizeLimit : null;
};

export function meter(): { sample: () => Sample; stop: () => void } {
  let frames = 0;
  let longTasks = 0;
  let since = performance.now();
  let raf = 0;
  const count = () => ((frames += 1), (raf = requestAnimationFrame(count)));
  raf = requestAnimationFrame(count);
  let observer: PerformanceObserver | null = null;
  try {
    observer = new PerformanceObserver((list) => (longTasks += list.getEntries().length));
    observer.observe({ entryTypes: ['longtask'] });
  } catch {
    observer = null;
  }

  return {
    sample() {
      const now = performance.now();
      const fps = (frames * 1000) / Math.max(1, now - since);
      const result = { fps, longTasks, heapRatio: heapRatioOf() };
      frames = 0;
      longTasks = 0;
      since = now;

      return result;
    },
    stop() {
      cancelAnimationFrame(raf);
      observer?.disconnect();
    }
  };
}
