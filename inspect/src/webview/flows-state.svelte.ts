import { emptyFlowLayout, type FlowLayout } from '../host/flow-layout-file';
import { MASK, PictureStore, Reveal, insertedFlow, withBoxes, withScrolls, withImagePaths, type Flow, type FlowFork, type FlowImage, type LoadedFlow, type ReplayReport, type Viewport } from '../host/flow-record';
import { BranchKind, branchPlan, branchesOf, parentOf, replayBranch, replayFamily, unreachable, type Outcome } from './flow-branch';
import { begin, finish, onImage, onQuiet, onStep, type Recording } from './flow-session';
import type { StepEvent } from './page-bridge';
import { replayFlow, type Replayed, type ReplayDriver, type OnPicture } from './flow-replay';
import { Fault, resultsOf, stepKey, type Failure, type Results } from './flow-status';
import { isLoginPath } from '../login-page';
import { touchedFlows } from './flow-stale';
import type { TestAccount } from '../host/test-account';
import { mergeRecord } from './three-way';

export enum RecordPhase {
  Idle = 'idle',
  Recording = 'recording',
  Naming = 'naming'
}

export type FlowsDeps = {
  shot: () => Promise<string | null>;
  convert: (png: string) => Promise<string>;
  usable: (png: string) => Promise<boolean>;
  record: (on: boolean) => void;
  save: (flow: Flow, images: FlowImage[], store?: PictureStore) => void;
  saveLayout: (layout: FlowLayout) => void;
  driver: (viewport: Viewport) => ReplayDriver & { close: () => void };
  pageDriver: () => ReplayDriver;
  signIn: (account: TestAccount) => Promise<boolean>;
};

const CANCELLED = 'cancelled';

const CANCELLED_REPLAY = 'The replay was cancelled before it finished.';

const BUSY_REPLAY = 'Feega is already replaying a flow.';

function reportOf(flow: Flow, failure: Failure | null): ReplayReport {
  if (!failure) {
    return { failure: null, error: null };
  }

  return { failure: { index: failure.index, reason: resultsOf(flow, failure)[stepKey(flow.slug, failure.index)].reason ?? '' }, error: null };
}

const PASSWORD_FIELD = /pass/i;

const PHONE_FIELD = /phone|tel|mobile/i;

function secretFor(account: TestAccount, name = ''): string {
  if (PHONE_FIELD.test(name)) {
    return MASK;
  }

  return PASSWORD_FIELD.test(name) ? account.password : account.email;
}

const sentToLogin = (failure: Failure | null): boolean => failure?.fault === Fault.WrongRoute && isLoginPath(failure.got ?? '');

const listOf = (values: string[]): Record<string, string> => Object.fromEntries(values.map((one) => [one, one]));

function mergeLayout(local: FlowLayout, seen: FlowLayout, incoming: FlowLayout): FlowLayout {
  const names = (field: 'hidden' | 'copies' | 'full') => Object.keys(mergeRecord(listOf(local[field]), listOf(seen[field]), listOf(incoming[field])));

  return { v: incoming.v, boxes: mergeRecord(local.boxes, seen.boxes, incoming.boxes), devices: mergeRecord(local.devices, seen.devices, incoming.devices), hidden: names('hidden'), copies: names('copies'), full: names('full') };
}

export function flowsState(deps: FlowsDeps) {
  const seen = { layout: emptyFlowLayout() };
  const state = $state({ phase: RecordPhase.Idle, rec: null as Recording | null, flows: [] as LoadedFlow[], layout: emptyFlowLayout(), results: {} as Results, stale: [] as string[], replaying: null as string | null, account: null as TestAccount | null });

  async function capture(index: number) {
    const png = await deps.shot();
    if (png && state.rec) {
      state.rec = onImage(state.rec, index, await deps.convert(png));
    }
  }

  const typing = (driver: ReplayDriver): ReplayDriver => {
    const account = state.account;

    return account === null ? driver : { ...driver, act: (step) => driver.act(step.value === MASK ? { ...step, value: secretFor(account, step.name) } : step) };
  };

  let replayToken = 0;
  let storing = PictureStore.Repo;

  const abortable = (driver: ReplayDriver, token: number): ReplayDriver => ({ ...driver, act: async (step) => (token === replayToken ? driver.act(step) : { ok: false, error: CANCELLED }) });

  const hasBranches = (flow: Flow) => flow.from !== undefined || state.flows.some((one) => one.flow.from?.flow === flow.slug);

  async function streamPicture(flow: Flow, index: number, png: string) {
    if (!(await deps.usable(png))) {
      return;
    }
    const pictured = withImagePaths(flow);
    deps.save(pictured, [{ path: pictured.steps[index].image, data: await deps.convert(png) }], storing);
  }

  async function run(flow: Flow, token: number, stopAt?: number): Promise<Replayed> {
    const attempt = async () => {
      const driver = deps.driver(flow.viewport);
      const branched = hasBranches(flow);
      const streaming: Promise<void>[] = [];
      const onpicture: OnPicture = (index, png, boxes) => void (branched || stopAt !== undefined || streaming.push(streamPicture(withBoxes(flow, boxes), index, png)));

      const replayed = await replayFlow(flow, abortable(typing(driver), token), stopAt, undefined, branched ? Reveal.Hidden : Reveal.Step, onpicture).finally(() => driver.close());
      await Promise.all(streaming);

      return replayed;
    };
    const result = await attempt();
    if (state.account && sentToLogin(result.failure) && (await deps.signIn(state.account))) {
      return attempt();
    }

    return result;
  }

  const blankPage = (index: number) => `Step ${index + 1} shows a blank page.`;

  async function usablePictures(flow: Flow, taken: Record<number, string>): Promise<{ images: FlowImage[]; blank: number | null }> {
    const images: FlowImage[] = [];
    let blank: number | null = null;
    for (const [key, png] of Object.entries(taken)) {
      const index = Number(key);
      if (await deps.usable(png)) {
        images.push({ path: flow.steps[index].image, data: await deps.convert(png) });
      } else {
        blank ??= index;
      }
    }

    return { images, blank };
  }

  const located = (flow: Flow, replayed: Replayed): Flow => withBoxes(withScrolls(flow, replayed.scrolls ?? {}), replayed.boxes ?? {});

  async function keep({ flow: replayedFlow, replayed }: Outcome): Promise<number | null> {
    const flow = insertedFlow(replayedFlow, replayed.inserted ?? []);
    const slugKey = `${flow.slug}#`;
    const kept = Object.entries(state.results).filter(([key]) => !key.startsWith(slugKey));
    state.results = { ...Object.fromEntries(kept), ...resultsOf(flow, replayed.failure, replayed.external) };
    state.stale = state.stale.filter((one) => one !== flow.slug);
    const pictured = located(withImagePaths(flow), replayed);
    const { images, blank } = await usablePictures(pictured, replayed.images);
    deps.save(pictured, images, storing);

    return blank;
  }

  async function replayFound(found: LoadedFlow): Promise<ReplayReport> {
    const slug = found.flow.slug;
    state.replaying = slug;
    const token = ++replayToken;
    const runOne = (flow: Flow) => run(flow, token);
    const all = state.flows.map((f) => f.flow);
    const parent = parentOf(found.flow, all);
    const outcomes = parent ? [{ flow: found.flow, replayed: await replayBranch(parent, found.flow, runOne) }] : await replayFamily(found.flow, branchesOf(found.flow, all), runOne);
    const live = token === replayToken;
    const blanks: Record<string, number | null> = {};
    for (const outcome of live ? outcomes : []) {
      blanks[outcome.flow.slug] = await keep(outcome);
    }
    state.replaying = null;
    if (!live) {
      return { failure: null, error: CANCELLED_REPLAY };
    }
    const report = reportOf(found.flow, outcomes.find((outcome) => outcome.flow.slug === slug)?.replayed.failure ?? null);
    const blank = blanks[slug];

    return report.failure || blank === null || blank === undefined ? report : { failure: null, error: blankPage(blank) };
  }

  let running: { slug: string; done: Promise<ReplayReport> } | null = null;

  function replay(slug: string): Promise<ReplayReport> {
    if (running?.slug === slug) {
      return running.done;
    }
    const found = state.flows.find((f) => f.flow.slug === slug);
    if (!found) {
      return Promise.resolve({ failure: null, error: `No flow ${slug} on the Flows map.` });
    }
    if (state.replaying) {
      return Promise.resolve({ failure: null, error: BUSY_REPLAY });
    }
    const done = replayFound(found).finally(() => (running = null));
    running = { slug, done };

    return done;
  }

  async function fill(slug: string): Promise<ReplayReport> {
    storing = PictureStore.Cache;

    return replay(slug).finally(() => (storing = PictureStore.Repo));
  }

  async function retake(slug: string, index: number): Promise<ReplayReport> {
    const found = state.flows.find((f) => f.flow.slug === slug);
    if (!found || index < 0 || index >= found.flow.steps.length) {
      return { failure: null, error: `No step ${index + 1} in flow ${slug}.` };
    }
    if (found.flow.from) {
      return replay(slug);
    }
    if (state.replaying) {
      return { failure: null, error: BUSY_REPLAY };
    }
    state.replaying = slug;
    const token = ++replayToken;
    const flow = withImagePaths(found.flow);
    const replayed = await run(flow, token, index);
    state.replaying = null;
    if (token !== replayToken) {
      return { failure: null, error: CANCELLED_REPLAY };
    }
    if (replayed.failure) {
      return reportOf(flow, replayed.failure);
    }
    const inserted = replayed.inserted ?? [];
    const pictured = located(withImagePaths(insertedFlow(flow, inserted)), replayed);
    const taken = [...inserted.map((one) => one.index), index + inserted.length];
    const { images, blank } = await usablePictures(pictured, Object.fromEntries(taken.map((at) => [at, replayed.images[at]])));
    if (blank === null || pictured.steps[index + inserted.length].lost) {
      deps.save(pictured, images);
    }

    return { failure: null, error: blank === null ? null : blankPage(blank) };
  }

  async function replayWhenFree(slug: string): Promise<ReplayReport> {
    while (running && running.slug !== slug) {
      await running.done;
    }

    return replay(slug);
  }

  function start(path: string, viewport: Viewport, from?: FlowFork) {
    state.rec = begin(path, viewport, from);
    state.phase = RecordPhase.Recording;
    deps.record(true);
  }

  async function branch(slug: string, step: number): Promise<string | null> {
    const plan = branchPlan(state.flows.map((f) => f.flow), slug, step);
    if (plan.kind === BranchKind.Refused) {
      return plan.message;
    }
    const reached = await replayFlow(plan.shared, typing(deps.pageDriver()));
    if (reached.failure) {
      return unreachable(reached.failure);
    }
    start(plan.shared.start, plan.shared.viewport, plan.from);

    return null;
  }

  return {
    state,
    start,
    branch,
    refusal(slug: string, step: number): string | null {
      const plan = branchPlan(state.flows.map((f) => f.flow), slug, step);

      return plan.kind === BranchKind.Refused ? plan.message : null;
    },
    resume: () => state.phase === RecordPhase.Recording && deps.record(true),
    step(step: StepEvent) {
      if (state.phase === RecordPhase.Recording && state.rec) {
        state.rec = onStep(state.rec, step);
      }
    },
    async quiet(url: string, viewport?: Viewport, scroll?: number) {
      if (state.phase !== RecordPhase.Recording || !state.rec) {
        return;
      }
      const next = onQuiet(state.rec, url, viewport, scroll);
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
    show(flows: LoadedFlow[], layout: FlowLayout = emptyFlowLayout(), account: TestAccount | null = null) {
      state.flows = flows;
      state.layout = mergeLayout($state.snapshot(state.layout), seen.layout, layout);
      seen.layout = layout;
      state.account = account;
    },
    setLayout(layout: FlowLayout) {
      state.layout = layout;
      deps.saveLayout(layout);
    },
    replay,
    retake,
    replayWhenFree,
    fill,
    cancel() {
      replayToken++;
    },
    touch(files: string[]) {
      const touched = touchedFlows(state.flows.map((f) => f.flow), files);
      state.stale = [...new Set([...state.stale, ...touched])];
    }
  };
}
