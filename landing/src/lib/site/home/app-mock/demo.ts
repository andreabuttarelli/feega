import type { DemoStep } from './model';

export const IDLE_RESUME_MS = 6000;

type Conditions = { reducedMotion: boolean; visible: boolean; idleMs: number; wide: boolean };

type Deps = {
  glide: (step: DemoStep) => Promise<void>;
  perform: (step: DemoStep) => Promise<void>;
  sleep: (ms: number) => Promise<void>;
  reset: () => void;
};

export const canPlay = ({ reducedMotion, visible, idleMs, wide }: Conditions) => !reducedMotion && visible && wide && idleMs >= IDLE_RESUME_MS;

export async function play(steps: DemoStep[], deps: Deps, stopped: () => boolean) {
  while (!stopped()) {
    deps.reset();

    for (const step of steps) {
      if (stopped()) {
        return;
      }

      await deps.glide(step);
      await deps.perform(step);
      await deps.sleep(step.holdMs);
    }
  }
}
