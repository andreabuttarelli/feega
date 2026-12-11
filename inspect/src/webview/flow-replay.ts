import { StepKind, type Flow } from '../host/flow-record';

export type ReplayAction = { kind: StepKind; src: string | null; value?: string };

export type ReplayDriver = {
  open: (url: string) => Promise<void>;
  act: (step: ReplayAction) => Promise<{ ok: boolean }>;
  shot: () => Promise<string | null>;
};

export type Replayed = { images: Record<number, string>; failed: number[] };

export async function replayFlow(flow: Flow, driver: ReplayDriver): Promise<Replayed> {
  const images: Record<number, string> = {};
  await driver.open(flow.start);

  for (let i = 0; i < flow.steps.length; i++) {
    const picture = await driver.shot();
    if (picture === null) {
      return { images, failed: [Math.max(i - 1, 0)] };
    }
    images[i] = picture;
    const step = flow.steps[i];
    if (step.kind === StepKind.Navigate) {
      continue;
    }
    const done = await driver.act({ kind: step.kind, src: step.src, value: step.value });
    if (!done.ok) {
      return { images, failed: [i] };
    }
  }

  return { images, failed: [] };
}
