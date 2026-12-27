import { isHeadlessStep, type LoadedFlow, type ReplayReport } from '../host/flow-record';

export type PictureFillerDeps = {
  flows: () => LoadedFlow[];
  replay: (slug: string) => Promise<ReplayReport>;
  ready: () => boolean;
};

const lacksPicture = ({ flow, images }: LoadedFlow) => flow.steps.some((step) => !isHeadlessStep(step) && !images[step.image]);

const signature = ({ flow }: LoadedFlow) => JSON.stringify({ slug: flow.slug, start: flow.start, viewport: flow.viewport, from: flow.from, steps: flow.steps.map(({ image: _image, ...step }) => step) });

export function pictureFiller({ flows, replay, ready }: PictureFillerDeps) {
  const tried = new Set<string>();
  let draining: Promise<void> | null = null;

  const next = () => flows().find((one) => lacksPicture(one) && !tried.has(signature(one)));

  async function drain() {
    for (let one = next(); one && ready(); one = next()) {
      tried.add(signature(one));
      await replay(one.flow.slug);
    }
  }

  return {
    missing: () => flows().filter((one) => lacksPicture(one) && !tried.has(signature(one))).length,
    poke(): Promise<void> {
      draining ??= drain().finally(() => (draining = null));

      return draining;
    }
  };
}
