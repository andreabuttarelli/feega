import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { createInterface } from 'node:readline';
import { cliEnv, type EnvOptions } from '../../../desktop/src/main/cli-env';
import { startCli, type CliEvents, type CliShell } from '../../../desktop/src/main/cli-process';
import { deskState } from '../../../desktop/src/main/desk';
import { reopenPlan } from '../../../desktop/src/main/last-session';
import { readLoginPath, runShell } from '../../../desktop/src/main/login-path';
import { pidFile } from '../../../desktop/src/main/pid-file';
import { Retry, retries } from '../../../desktop/src/main/retries';
import { settingsStore, type Recent } from '../../../desktop/src/main/store';
import { TabStatus, UpdateState } from '../../../desktop/src/main/types';
import { AWAKE_HOST_ENV } from '../../../inspect/src/host/awake/line-holder';
import { LAYOUT_ENV, LayoutChoice } from '../../../inspect/src/settings';
import { DeskAct, type DeskState, type DeskSummary } from '../../../inspect/src/webview/project-menu';
import { lifecycle, lifelog, repoRecents } from './lifecycle';
import { systemService, type SystemHeard, type SystemOrder } from './system';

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
  Focus = 'focus',
  Say = 'say',
  Install = 'install',
  Check = 'check'
}

export type OrderOf =
  | { do: Order.Window | Order.Destroy; label: string }
  | { do: Order.Navigate; label: string; url: string }
  | { do: Order.Show; label: string; from: string | null }
  | { do: Order.State; label: string; state: DeskState }
  | { do: Order.Pick | Order.Install | Order.Check }
  | { do: Order.External; target: string }
  | { do: Order.Launch; why: string; retry: string | null; back: string | null }
  | { do: Order.Focus }
  | { do: Order.Say; why: string };

export type Heard =
  | { say: 'start'; dir: string | null }
  | { say: 'open'; dir: string }
  | { say: 'act'; label: string; act: DeskAct; key: string }
  | { say: 'loaded'; label: string }
  | { say: 'link'; url: string }
  | { say: 'launched'; argv: string[]; cwd: string }
  | { say: 'crashed'; label: string }
  | { say: 'stuck'; label: string }
  | { say: 'update'; ready: boolean }
  | ({ say: 'summary'; label: string } & DeskSummary);

export type Ports = {
  store: ReturnType<typeof settingsStore>;
  platform: string;
  send: (order: OrderOf) => void;
  closed?: (label: string) => void;
  start: (dir: string, port: number, events: CliEvents) => Promise<{ stop: () => Promise<void> }>;
  log?: (event: string, data: unknown) => void;
};

type Project = { label: string; dir: string; status: TabStatus; url: string; loaded: boolean; windowed: boolean; summary: DeskSummary; turn: number; stop: () => Promise<void>; retry: () => Retry };

const IDLE: DeskSummary = { working: false, waiting: 0 };
const STOPPED = 'The editor stopped.';
const KEEPS_STOPPING = 'Feega keeps stopping on this project. Your saved edits are in your files. Try again, or see why below.';
const KEEPS_CLOSING = 'The editor keeps closing by itself. Your saved edits are in your files. Try again to open it.';
const SYSTEM_TICK_MS = 5000;

export function deskService({ store, platform, send, closed, start, log = () => undefined }: Ports) {
  let projects: Project[] = [];
  let made = 0;
  let current: string | null = null;
  let wanted: string | null = null;
  let quitting = false;
  let update = UpdateState.Idle;
  const starting = new Set<Promise<void>>();

  const byLabel = (label: string) => projects.find((project) => project.label === label);
  const gone = (project: Project, turn: number) => quitting || project.turn !== turn || !projects.includes(project);

  const add = (dir: string) => {
    const project: Project = { label: `project-${++made}`, dir, status: TabStatus.Asleep, url: '', loaded: false, windowed: false, summary: IDLE, turn: 0, stop: async () => undefined, retry: retries() };
    projects.push(project);

    return project;
  };

  const tell = () => {
    const known: Recent[] = store.get().recents;
    const recents = known.filter((recent) => existsSync(recent.dir)).map((recent) => ({ ...recent, name: basename(recent.dir), framework: '', exists: true }));
    const tabs = projects.map((project) => ({ id: project.label, dir: project.dir, name: basename(project.dir), status: project.status, url: project.url, message: '', log: [], views: [], view: '' }));
    const summaries = new Map(projects.map((project) => [project.label, project.summary]));
    for (const project of projects.filter((one) => one.windowed)) {
      const state = deskState({ tabs, active: project.label, recents, home: [], email: null, fullScreen: false, update: { state: update, version: '', message: '' } }, summaries, platform);
      send({ do: Order.State, label: project.label, state });
    }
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

  const launch = (why: string, retry: string | null = null, back: string | null = null) => {
    send({ do: Order.Launch, why, retry, back });
    show(LAUNCH);
  };

  const drop = (project: Project) => {
    if (project.windowed) {
      send({ do: Order.Destroy, label: project.label });
    }
    project.windowed = false;
    project.loaded = false;
  };

  const other = (label: string) => projects.filter((project) => project.label !== label && project.loaded).at(-1);

  const leave = (label: string, why: string) => {
    const next = other(label);
    if (next) {
      wanted = next.label;
      show(next.label);
      return;
    }
    launch(why);
  };

  const fail = (project: Project, why: string) => {
    project.status = TabStatus.Failed;
    project.turn++;
    if (current === project.label || wanted === project.label) {
      wanted = null;
      launch(why, project.label, other(project.label)?.label ?? null);
    }
    drop(project);
    void project.stop();
    tell();
  };

  const run = (project: Project, port: number) => {
    const turn = ++project.turn;
    const events: CliEvents = {
      onUrl: (url) => {
        if (gone(project, turn)) {
          return;
        }
        project.status = TabStatus.Ready;
        project.url = url;
        send({ do: Order.Navigate, label: project.label, url });
        tell();
      },
      onExit: (tail, how) => {
        if (gone(project, turn)) {
          return;
        }
        log('host-exit', { status: project.status, ...how });
        const ran = project.status === TabStatus.Ready;
        if (ran && project.retry() === Retry.Again) {
          project.status = TabStatus.Starting;
          run(project, Number(new URL(project.url).port));
          return;
        }
        fail(project, ran ? `${KEEPS_STOPPING}\n\n${tail}` : tail || STOPPED);
      },
      onLine: (line) => console.error(line),
      onPreview: () => undefined,
      onFocus: () => send({ do: Order.Focus }),
      onHealth: ({ event, data }) => log(event, data)
    };
    const begun: Promise<void> = start(project.dir, port, events)
      .then(async (host) => {
        if (gone(project, turn)) {
          await host.stop();
          return;
        }
        project.stop = host.stop;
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

  const open = (dir: string) => {
    const known = projects.find((project) => project.dir === dir);
    if (known) {
      switchTo(known);
      return;
    }
    store.visit(dir);
    switchTo(add(dir));
    remember();
  };

  const close = (label: string) => {
    const project = byLabel(label);
    if (!project) {
      return;
    }
    projects = projects.filter((one) => one !== project);
    if (current === label) {
      leave(label, '');
      const next = current === LAUNCH ? projects.at(-1) : undefined;
      next && switchTo(next);
    }
    drop(project);
    closed?.(label);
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
      launch('');
      return;
    }
    switchTo(last);
  };

  const life = lifecycle({
    open,
    focus: () => send({ do: Order.Focus }),
    say: (why) => send({ do: Order.Say, why }),
    recents: () => repoRecents(store.get().recents)
  });

  const crashed = (label: string) => {
    const project = byLabel(label);
    if (!project?.url) {
      return;
    }
    log('editor-gone', { label });
    if (life.crashed(label) === Retry.Again) {
      send({ do: Order.Navigate, label, url: project.url });
      return;
    }
    fail(project, KEEPS_CLOSING);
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
    [DeskAct.InstallUpdate]: () => send({ do: Order.Install }),
    [DeskAct.CheckUpdates]: () => send({ do: Order.Check }),
    [DeskAct.CloseProject]: close,
    [DeskAct.OpenBrowser]: (key) => void external(byLabel(key)?.url),
    [DeskAct.ShowFolder]: (key) => void external(byLabel(key)?.dir)
  };

  const HEARD: { [Say in Heard['say']]: (heard: Extract<Heard, { say: Say }>) => void } = {
    link: ({ url }) => life.link(url),
    launched: ({ argv, cwd }) => life.launched(argv, cwd),
    crashed: ({ label }) => crashed(label),
    stuck: ({ label }) => log('editor-stuck', { label }),
    start: ({ dir }) => begin(dir),
    open: ({ dir }) => open(dir),
    update: ({ ready }) => {
      update = ready ? UpdateState.Ready : UpdateState.Idle;
      tell();
    },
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
    switchTo: (label: string) => ACTS[DeskAct.Switch]?.(label),
    projects: () => projects.map(({ label, dir }) => ({ label, dir })),
    current: () => current,
    hear: (heard: Heard) => {
      if (!(heard.say in HEARD)) {
        console.error(`desk: unknown message ${heard.say}`);
        return;
      }
      (HEARD[heard.say] as (one: Heard) => void)(heard);
    },
    close: async () => {
      quitting = true;
      await Promise.all(projects.map((project) => project.stop()));
      await Promise.all(starting);
    }
  };
}

export function hostEnv(base: NodeJS.ProcessEnv, options: EnvOptions, data: string) {
  const { [AWAKE_HOST_ENV]: _unheld, ...env } = cliEnv(base, options, data);

  return env;
}

export async function serve(data: string) {
  process.env[LAYOUT_ENV] ??= LayoutChoice.Chat;
  await readLoginPath({ platform: process.platform, env: process.env, run: runShell });

  const store = settingsStore(data);
  const pids = pidFile(data);
  const log = lifelog();
  const swept = pids.sweep();
  swept.length > 0 && log('orphans-swept', { count: swept.length });
  const shell: CliShell = {
    program: process.execPath,
    cli: [],
    env: (options) => hostEnv(process.env, options, data),
    blocker: { start: () => 0, stop: () => undefined }
  };
  const send = (order: OrderOf | SystemOrder) => void process.stdout.write(`${JSON.stringify(order)}\n`);
  const desk = deskService({
    store,
    platform: process.platform,
    log,
    send,
    closed: (label) => system.closed(label),
    start: (dir, port, events) => startCli(dir, pids, { editorPort: port, cloud: store.get().preferences.cloud }, events, shell)
  });

  const system = systemService({ data, store, send, open: (dir) => (send({ do: Order.Focus }), desk.open(dir)), switchTo: desk.switchTo, projects: desk.projects, current: desk.current, now: Date.now });
  send({ do: 'menu', cloud: store.get().preferences.cloud });
  setInterval(() => void system.tick().catch(console.error), SYSTEM_TICK_MS).unref();

  const lines = createInterface({ input: process.stdin });
  lines.on('line', (line) => {
    const heard = JSON.parse(line) as Heard | SystemHeard;
    void (system.hears(heard.say) ? system.hear(heard as SystemHeard) : desk.hear(heard as Heard));
  });
  lines.on('close', () => void desk.close().finally(() => process.exit(0)));
}
