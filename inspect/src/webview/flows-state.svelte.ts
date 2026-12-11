import type { Flow, FlowImage, LoadedFlow, Note, Viewport } from '../host/flow-record';
import { begin, finish, onImage, onQuiet, onStep, type Recording } from './flow-session';
import type { StepEvent } from './page-bridge';
import { replayFlow, type ReplayDriver } from './flow-replay';

export enum RecordPhase {
  Idle = 'idle',
  Recording = 'recording',
  Naming = 'naming'
}

export type FlowsDeps = {
  shot: () => Promise<string | null>;
  convert: (png: string) => Promise<string>;
  record: (on: boolean) => void;
  save: (flow: Flow, images: FlowImage[]) => void;
  saveNotes: (notes: Note[]) => void;
  driver: (viewport: Viewport) => ReplayDriver & { close: () => void };
};

export function flowsState(deps: FlowsDeps) {
  const state = $state({ phase: RecordPhase.Idle, rec: null as Recording | null, flows: [] as LoadedFlow[], notes: [] as Note[], failed: [] as string[], replaying: null as string | null });

  async function capture(index: number) {
    const png = await deps.shot();
    if (png && state.rec) {
      state.rec = onImage(state.rec, index, await deps.convert(png));
    }
  }

  return {
    state,
    start(path: string, viewport: Viewport) {
      state.rec = begin(path, viewport);
      state.phase = RecordPhase.Recording;
      deps.record(true);
    },
    resume: () => state.phase === RecordPhase.Recording && deps.record(true),
    step(step: StepEvent) {
      if (state.phase === RecordPhase.Recording && state.rec) {
        state.rec = onStep(state.rec, step);
      }
    },
    async quiet(url: string, viewport?: Viewport) {
      if (state.phase !== RecordPhase.Recording || !state.rec) {
        return;
      }
      const next = onQuiet(state.rec, url, viewport);
      state.rec = next.rec;
      if (next.capture !== null) {
        await capture(next.capture);
      }
    },
    stop() {
      deps.record(false);
      state.phase = RecordPhase.Naming;
    },
    discard() {
      state.phase = RecordPhase.Idle;
      state.rec = null;
    },
    save(name: string): boolean {
      const done = state.rec ? finish(state.rec, name, state.flows.map((f) => f.flow.slug)) : null;
      if (!done) {
        return false;
      }
      deps.save(done.flow, done.images);
      state.phase = RecordPhase.Idle;
      state.rec = null;

      return true;
    },
    show(flows: LoadedFlow[], notes: Note[]) {
      state.flows = flows;
      state.notes = notes;
    },
    setNotes(notes: Note[]) {
      state.notes = notes;
      deps.saveNotes(notes);
    },
    async replay(slug: string) {
      const found = state.flows.find((f) => f.flow.slug === slug);
      if (!found || state.replaying) {
        return;
      }
      state.replaying = slug;
      const driver = deps.driver(found.flow.viewport);
      const result = await replayFlow(found.flow, driver).finally(() => driver.close());
      state.failed = [...state.failed.filter((key) => !key.startsWith(`${slug}#`)), ...result.failed.map((i) => `${slug}#${i}`)];
      const images: FlowImage[] = [];
      for (const [index, png] of Object.entries(result.images)) {
        images.push({ path: found.flow.steps[Number(index)].image, data: await deps.convert(png) });
      }
      deps.save(found.flow, images);
      state.replaying = null;
    }
  };
}
