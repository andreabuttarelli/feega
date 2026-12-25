import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { createInterface } from 'node:readline';
import { chosenApp } from '../../../inspect/src/host/app-root';
import type { Arrival, OpenAnswer } from '../../../inspect/src/webview/home/home-bridge';
import { diskTree } from '../../../desktop/src/main/app-tree';
import { cliEnv } from '../../../desktop/src/main/cli-env';
import { startCli, type CliEvents, type CliShell } from '../../../desktop/src/main/cli-process';
import { deskState } from '../../../desktop/src/main/desk';
import { reopenPlan } from '../../../desktop/src/main/last-session';
import { readLoginPath, runShell } from '../../../desktop/src/main/login-path';
import { pidFile } from '../../../desktop/src/main/pid-file';
import { Retry, retries } from '../../../desktop/src/main/retries';
import { settingsStore } from '../../../desktop/src/main/store';
import { TabStatus, UpdateState } from '../../../desktop/src/main/types';
import { AWAKE_HOST_ENV } from '../../../inspect/src/host/awake/line-holder';
import { LAYOUT_ENV, LayoutChoice } from '../../../inspect/src/settings';
import { DeskAct, type DeskState, type DeskSummary } from '../../../inspect/src/webview/project-menu';

export const LAUNCH = 'launch';

export enum Order {
  Window = 'window',
  Navigate = 'navigate',
  Show = 'show',
  Destroy = 'destroy',
  State = 'state',
  Pick = 'pick',
  External = 'external',
  Launch = 'launch',
  Push = 'push'
}

export type OrderOf =
  | { do: Order.Window | Order.Destroy; label: string }
  | { do: Order.Navigate; label: string; url: string }
  | { do: Order.Show; label: string; from: string | null }
  | { do: Order.State; label: string; state: DeskState }
  | { do: Order.Pick }
  | { do: Order.External; target: string }
  | { do: Order.Launch; why: string }
  | { do: Order.Push; label: string; event: string; payload: unknown };

export type Heard =
  | { say: 'start'; dir: string | null }
  | { say: 'open'; dir: string }
  | { say: 'act'; label: string; act: DeskAct; key: string }
  | { say: 'loaded'; label: string }
  | ({ say: 'summary'; label: string } & DeskSummary);

export type Ports = {
  store: ReturnType<typeof settingsStore>;
  platform: string;
  send: (order: OrderOf) => void;
  start: (dir: string | null, port: number, events: CliEvents) => Promise<{ give: (root: string) => void; stop: () => Promise<void> }>;
  home?: HomePorts;
};

export type HomePorts = {
  signedIn: () => boolean;
  cloud: () => CloudProject[];
  arrive: (dir: string, root: string) => Promise<Arrival>;
  changed: () => void;
};

type Project = { label: string; dir: string; root: string; give: (root: string) => void; status: TabStatus; url: string; loaded: boolean; windowed: boolean; summary: DeskSummary; stop: () => Promise<void>; retry: () => Retry };

const IDLE: DeskSummary = { working: false, waiting: 0 };
const STOPPED = 'The editor stopped.';
const NO_APP = 'no web app (package.json) found in this folder';
const OPENED: OpenAnswer = { ok: true };

export function deskService({ store, platform, send, start, home }: Ports) {
  let projects: Project[] = [];
  let spare: Project | null = null;
  let made = 0;
  let current: string | null = null;
  let wanted: string | null = null;
  let quitting = false;
  const starting = new Set<Promise<void>>();

  const seated = () => (spare ? [...projects, spare] : projects);
  const byLabel = (label: string) => seated().find((project) => project.label === label);
  const gone = (project: Project) => quitting || !seated().includes(project);

  const blank = (label: string, dir: string): Project => ({ label, dir, root: '', give: () => undefined, status: TabStatus.Asleep, url: '', loaded: false, windowed: false, summary: IDLE, stop: async () => undefined, retry: retries() });

  const add = (dir: string) => {
    const project = blank(`project-${++made}`, dir);
    projects.push(project);

    return project;
  };

  const tell = () => {
    const recents = store.get().recents.filter((recent) => existsSync(recent.dir)).map((recent) => ({ ...recent, name: basename(recent.dir), framework: '', exists: true }));
    const tabs = projects.map((project) => ({ id: project.label, dir: project.dir, name: basename(project.dir), status: project.status, url: project.url, message: '', log: [], views: [], view: '' }));
    const summaries = new Map(projects.map((project) => [project.label, project.summary]));
    for (const project of seated().filter((one) => one.windowed)) {
      const state = deskState({ tabs, active: project.label, recents, home: [], email: null, fullScreen: false, update: { state: UpdateState.Idle, version: '', message: '' } }, summaries, platform);
      send({ do: Order.State, label: project.label, state: { ...state, cloud: home?.cloud() ?? state.cloud, signedIn: home?.signedIn() ?? state.signedIn } });
    }
    home?.changed();
  };

  const remember = () => {
    if (quitting) {
      return;
    }
    store.remember(projects.map((project) => project.dir), (current && byLabel(current)?.dir) || null);
  };

  const show = (label: string) => {
    if (current !== label) {
      send({ do: Order.Show, label, from: current });
      current = label;
      remember();
    }
    tell();
  };

  const launch = (why: string) => {
    send({ do: Order.Launch, why });
    show(LAUNCH);
  };

  const drop = (project: Project) => {
    if (project.windowed) {
      send({ do: Order.Destroy, label: project.label });
    }
    project.windowed = false;
    project.loaded = false;
  };

  const rest = () => {
    const project = spare ?? (spare = blank(`home-${++made}`, ''));
    wanted = project.label;
    if (project.loaded) {
      show(project.label);
      return;
    }
    if (project.status === TabStatus.Asleep) {
      wake(project);
    }
  };

  const idle = (why: string) => {
    if (home && !why) {
      rest();
      return;
    }
    launch(why);
  };

  const leave = (label: string, why: string) => {
    const next = projects.filter((project) => project.label !== label && project.loaded).at(-1);
    if (next) {
      wanted = next.label;
      show(next.label);
      return;
    }
    idle(why);
  };

  const fail = (project: Project, why: string) => {
    project.status = TabStatus.Failed;
    if (current === project.label || (wanted === project.label && (current === null || current === LAUNCH))) {
      leave(project.label, why);
    }
    drop(project);
    if (spare === project) {
      spare = null;
    }
    tell();
  };

  const run = (project: Project, port: number) => {
    const events: CliEvents = {
      onUrl: (url) => {
        if (gone(project)) {
          return;
        }
        project.status = TabStatus.Ready;
        project.url = url;
        send({ do: Order.Navigate, label: project.label, url });
        tell();
      },
      onExit: (tail) => {
        if (gone(project)) {
          return;
        }
        if (project.status === TabStatus.Ready && project.retry() === Retry.Again) {
          project.status = TabStatus.Starting;
          run(project, Number(new URL(project.url).port));
          return;
        }
        fail(project, tail || STOPPED);
      },
      onLine: (line) => console.error(line),
      onPreview: () => undefined,
      onFocus: () => undefined,
      onHealth: () => undefined
    };
    const begun: Promise<void> = start(project.root || project.dir || null, port, events)
      .then(async (host) => {
        if (gone(project)) {
          await host.stop();
          return;
        }
        project.stop = host.stop;
        project.give = host.give;
      })
      .catch((error: Error) => fail(project, error.message))
      .finally(() => starting.delete(begun));
    starting.add(begun);
  };

  const wake = (project: Project) => {
    project.status = TabStatus.Starting;
    project.windowed = true;
    send({ do: Order.Window, label: project.label });
    run(project, store.get().preferences.editorPort);
    tell();
  };

  const switchTo = (project: Project) => {
    wanted = project.label;
    if (project.status === TabStatus.Asleep || project.status === TabStatus.Failed) {
      wake(project);
      return;
    }
    if (project.loaded) {
      show(project.label);
    }
  };

  const sit = async (dir: string): Promise<OpenAnswer> => {
    const root = await chosenApp(dir, dir, diskTree);
    const project = spare;
    if (!root) {
      return { ok: false, reason: NO_APP };
    }
    if (!project || !home) {
      return open(dir);
    }
    spare = null;
    project.dir = dir;
    project.root = root;
    project.status = project.url ? TabStatus.Ready : TabStatus.Starting;
    projects.push(project);
    store.visit(dir);
    remember();
    tell();
    void home.arrive(dir, root).then((arrival) => {
      send({ do: Order.Push, label: project.label, event: 'arrival', payload: arrival });
      project.give(root);
    });

    return OPENED;
  };

  const open = (dir: string): OpenAnswer | Promise<OpenAnswer> => {
    const known = projects.find((project) => project.dir === dir);
    if (known) {
      switchTo(known);
      return OPENED;
    }
    if (spare && current === spare.label) {
      return sit(dir);
    }
    store.visit(dir);
    switchTo(add(dir));
    remember();

    return OPENED;
  };

  const close = (label: string) => {
    const project = byLabel(label);
    if (!project) {
      return;
    }
    projects = projects.filter((one) => one !== project);
    if (current === label) {
      leave(label, '');
      const next = projects.some((one) => one.loaded) ? undefined : projects.at(-1);
      next && switchTo(next);
    }
    drop(project);
    void project.stop();
    remember();
    tell();
  };

  const begin = (dir: string | null) => {
    if (dir) {
      open(dir);
      return;
    }
    const settings = store.get();
    const plan = settings.preferences.reopenOnLaunch ? reopenPlan(settings, existsSync) : { dirs: [], active: null };
    plan.dirs.forEach(add);
    const last = projects.find((project) => project.dir === (plan.active ?? plan.dirs[0]));
    if (!last) {
      idle('');
      return;
    }
    switchTo(last);
  };

  const external = (target: string | undefined) => target && send({ do: Order.External, target });

  const ACTS: Partial<Record<DeskAct, (key: string) => void>> = {
    [DeskAct.Switch]: (key) => {
      const project = byLabel(key);
      if (project) {
        switchTo(project);
        return;
      }
      if (store.get().recents.some((recent) => recent.dir === key) && existsSync(key)) {
        open(key);
      }
    },
    [DeskAct.PickFolder]: () => send({ do: Order.Pick }),
    [DeskAct.CloseProject]: close,
    [DeskAct.OpenBrowser]: (key) => void external(byLabel(key)?.url),
    [DeskAct.ShowFolder]: (key) => void external(byLabel(key)?.dir)
  };

  const HEARD: { [Say in Heard['say']]: (heard: Extract<Heard, { say: Say }>) => void } = {
    start: ({ dir }) => begin(dir),
    open: ({ dir }) => open(dir),
    act: ({ act, key }) => ACTS[act]?.(key),
    loaded: ({ label }) => {
      const project = byLabel(label);
      if (!project) {
        return;
      }
      project.loaded = true;
      if (wanted === label) {
        show(label);
        return;
      }
      tell();
    },
    summary: ({ label, working, waiting }) => {
      const project = byLabel(label);
      if (!project) {
        return;
      }
      project.summary = { working, waiting };
      tell();
    }
  };

  return {
    open,
    rest,
    projects: () => projects.map(({ label, dir }) => ({ label, dir })),
    spare: () => spare?.label ?? null,
    hear: (heard: Heard) => (HEARD[heard.say] as (one: Heard) => void)(heard),
    close: async () => {
      quitting = true;
      await Promise.all(projects.map((project) => project.stop()));
      await Promise.all(starting);
    }
  };
}

export async function serve(data: string) {
  process.env[LAYOUT_ENV] ??= LayoutChoice.Chat;
  await readLoginPath({ platform: process.platform, env: process.env, run: runShell });

  const store = settingsStore(data);
  const pids = pidFile(data);
  const shell: CliShell = {
    program: process.execPath,
    cli: [],
    env: (options) => {
      const { [AWAKE_HOST_ENV]: _unheld, ...env } = cliEnv(process.env, options, data);

      return env;
    },
    blocker: { start: () => 0, stop: () => undefined }
  };
  const desk = deskService({
    store,
    platform: process.platform,
    send: (order) => void process.stdout.write(`${JSON.stringify(order)}\n`),
    start: (dir, port, events) => startCli(dir, pids, { editorPort: port, cloud: store.get().preferences.cloud }, events, shell)
  });

  const lines = createInterface({ input: process.stdin });
  lines.on('line', (line) => desk.hear(JSON.parse(line) as Heard));
  lines.on('close', () => void desk.close().finally(() => process.exit(0)));
}
