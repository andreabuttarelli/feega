import { BUDGET, type Sample } from './canvas-budget';

export const TICK_MS = 1000;
export const IDLE_MS = 1500;

const MIN_ACTIVE_MS = 200;
const GESTURE_EVENTS = ['wheel', 'pointerdown', 'pointermove', 'touchstart', 'touchmove', 'gesturechange', 'keydown'];

type Memory = { usedJSHeapSize: number; jsHeapSizeLimit: number };

const heapRatioOf = (): number | null => {
  const memory = (performance as unknown as { memory?: Memory }).memory;

  return memory && memory.jsHeapSizeLimit > 0 ? memory.usedJSHeapSize / memory.jsHeapSizeLimit : null;
};

export function meter(): { sample: () => Sample; stop: () => void } {
  let frames = 0;
  let longTasks = 0;
  let awake = false;
  let awakeSince = performance.now();
  let awakeMs = 0;
  let raf = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const count = () => ((frames += 1), (raf = requestAnimationFrame(count)));
  const sleep = () => {
    awake = false;
    awakeMs += performance.now() - awakeSince;
    cancelAnimationFrame(raf);
  };
  const wake = (event: Event) => {
    if (event.type === 'pointermove' && (event as PointerEvent).buttons === 0) {
      return;
    }
    if (!awake) {
      awake = true;
      awakeSince = performance.now();
      raf = requestAnimationFrame(count);
    }
    clearTimeout(idle);
    idle = setTimeout(sleep, IDLE_MS);
  };
  GESTURE_EVENTS.forEach((type) => window.addEventListener(type, wake, { passive: true, capture: true }));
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
      const measured = awakeMs + (awake ? now - awakeSince : 0);
      const fps = measured >= MIN_ACTIVE_MS ? (frames * 1000) / measured : BUDGET.shrinkFps;
      const result = { fps, longTasks, heapRatio: heapRatioOf() };
      frames = 0;
      longTasks = 0;
      awakeMs = 0;
      awakeSince = now;

      return result;
    },
    stop() {
      clearTimeout(idle);
      cancelAnimationFrame(raf);
      GESTURE_EVENTS.forEach((type) => window.removeEventListener(type, wake, { capture: true }));
      observer?.disconnect();
    }
  };
}
