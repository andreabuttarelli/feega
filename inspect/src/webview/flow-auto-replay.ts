import { touchedFlows } from './flow-stale';
import { FlowMark, StepStatus, markOf, stepKey } from './flow-status';
import { RecordPhase, type flowsState } from './flows-state.svelte';

export const AUTO_REPLAY_DEBOUNCE_MS = 1500;

export type BrokenNotice = { slug: string; name: string; step: number };

export type AutoReplayDeps = {
  flows: ReturnType<typeof flowsState>;
  enabled: () => boolean;
  paused: () => boolean;
  first: () => string[];
  notify: (notice: BrokenNotice | null) => void;
};

const NO_STALE: ReadonlySet<string> = new Set();

export function autoReplay({ flows, enabled, paused, first, notify }: AutoReplayDeps) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let draining = false;
  let showing: string | null = null;

  const ready = () => enabled() && !paused() && flows.state.phase === RecordPhase.Idle;

  const marks = () => Object.fromEntries(flows.state.flows.map(({ flow }) => [flow.slug, markOf(flow, flows.state.results, NO_STALE)]));

  const brokenStep = (slug: string): number => {
    const flow = flows.state.flows.find((one) => one.flow.slug === slug)!.flow;

    return flow.steps.findIndex((_, index) => flows.state.results[stepKey(slug, index)]?.status === StepStatus.Broken) + 1;
  };

  function judge(before: Record<string, FlowMark>) {
    const after = marks();
    for (const { flow } of flows.state.flows) {
      const now = after[flow.slug];
      if (now === FlowMark.Passed && showing === flow.slug) {
        showing = null;
        notify(null);
      }
      if (now === FlowMark.Broken && before[flow.slug] === FlowMark.Passed) {
        showing = flow.slug;
        notify({ slug: flow.slug, name: flow.name, step: brokenStep(flow.slug) });
      }
    }
  }

  const known = (slug: string) => flows.state.flows.some((one) => one.flow.slug === slug);

  const next = () => {
    const stale = flows.state.stale.filter(known);

    return first().find((slug) => stale.includes(slug)) ?? stale[0];
  };

  async function drain() {
    if (draining) {
      return;
    }
    draining = true;
    try {
      while (ready() && timer === undefined) {
        const slug = next();
        if (slug === undefined) {
          return;
        }
        const before = marks();
        await flows.replay(slug);
        if (flows.state.stale.includes(slug)) {
          return;
        }
        judge(before);
      }
    } finally {
      draining = false;
    }
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void drain();
    }, AUTO_REPLAY_DEBOUNCE_MS);
  }

  return {
    touch(files: string[]) {
      flows.touch(files);
      if (!enabled()) {
        return;
      }
      const hit = touchedFlows(flows.state.flows.map((one) => one.flow), files);
      if (flows.state.replaying !== null && hit.includes(flows.state.replaying)) {
        flows.cancel();
      }
      schedule();
    },
    poke() {
      if (flows.state.stale.length > 0) {
        schedule();
      }
    }
  };
}
