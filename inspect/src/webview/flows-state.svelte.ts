import { emptyFlowLayout, type FlowLayout } from '../host/flow-layout-file';
import { MASK, type Flow, type FlowImage, type LoadedFlow, type Note, type Viewport } from '../host/flow-record';
import { begin, finish, onImage, onQuiet, onStep, type Recording } from './flow-session';
import type { StepEvent } from './page-bridge';
import { replayFlow, type ReplayDriver } from './flow-replay';
import { Fault, resultsOf, type Failure, type Results } from './flow-status';
import { isLoginPath } from '../login-page';
import { touchedFlows } from './flow-stale';
import type { TestAccount } from '../host/test-account';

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
  saveLayout: (layout: FlowLayout) => void;
  driver: (viewport: Viewport) => ReplayDriver & { close: () => void };
  signIn: (account: TestAccount) => Promise<boolean>;
};

const PASSWORD_FIELD = /pass/i;

const secretFor = (account: TestAccount, name: string | undefined): string => (PASSWORD_FIELD.test(name ?? '') ? account.password : account.email);

const sentToLogin = (failure: Failure | null): boolean => failure?.fault === Fault.WrongRoute && isLoginPath(failure.got ?? '');

export function flowsState(deps: FlowsDeps) {
  const state = $state({ phase: RecordPhase.Idle, rec: null as Recording | null, flows: [] as LoadedFlow[], notes: [] as Note[], layout: emptyFlowLayout(), results: {} as Results, stale: [] as string[], replaying: null as string | null, account: null as TestAccount | null });

  async function capture(index: number) {
    const png = await deps.shot();
    if (png && state.rec) {
      state.rec = onImage(state.rec, index, await deps.convert(png));
    }
  }

  async function replay(slug: string) {
    const found = state.flows.find((f) => f.flow.slug === slug);
    if (!found || state.replaying) {
      return;
    }
    state.replaying = slug;
    const run = () => {
      const driver = deps.driver(found.flow.viewport);
      const account = state.account;
      const typing: ReplayDriver = account === null ? driver : { ...driver, open: (url) => driver.open(url), act: (step) => driver.act(step.value === MASK ? { ...step, value: secretFor(account, step.name) } : step), shot: () => driver.shot() };

      return replayFlow(found.flow, typing).finally(() => driver.close());
    };
    let result = await run();
    if (state.account && sentToLogin(result.failure) && (await deps.signIn(state.account))) {
      result = await run();
    }
    const slugKey = `${slug}#`;
    const kept = Object.entries(state.results).filter(([key]) => !key.startsWith(slugKey));
    state.results = { ...Object.fromEntries(kept), ...resultsOf(found.flow, result.failure) };
    state.stale = state.stale.filter((one) => one !== slug);
    const images: FlowImage[] = [];
    for (const [index, png] of Object.entries(result.images)) {
      images.push({ path: found.flow.steps[Number(index)].image, data: await deps.convert(png) });
    }
    deps.save(found.flow, images);
    state.replaying = null;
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
    show(flows: LoadedFlow[], notes: Note[], layout: FlowLayout = emptyFlowLayout(), account: TestAccount | null = null) {
      state.flows = flows;
      state.notes = notes;
      state.layout = layout;
      state.account = account;
    },
    setLayout(layout: FlowLayout) {
      state.layout = layout;
      deps.saveLayout(layout);
    },
    setNotes(notes: Note[]) {
      state.notes = notes;
      deps.saveNotes(notes);
    },
    replay,
    touch(files: string[]) {
      const touched = touchedFlows(state.flows.map((f) => f.flow), files);
      state.stale = [...new Set([...state.stale, ...touched])];
    }
  };
}
