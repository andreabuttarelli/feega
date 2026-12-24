import { isHeadlessStep, type LoadedFlow } from '../host/flow-record';

export type PathStep = { number: number | null; label: string; route: string; image: string | null };

const START_LABEL = 'start';

export function pathOf({ flow, images }: LoadedFlow): PathStep[] {
  const seen = flow.steps.filter((step) => !isHeadlessStep(step));

  return [
    { number: null, label: START_LABEL, route: flow.start, image: null },
    ...seen.map((step, at) => ({ number: at + 1, label: step.label, route: step.url, image: images[step.image] ?? null }))
  ];
}

export const pickFlow = (all: LoadedFlow[], slug: string | null): LoadedFlow | null => all.find((one) => one.flow.slug === slug) ?? all[0] ?? null;
