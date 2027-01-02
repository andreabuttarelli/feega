import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, delimiter, dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { mergePaths } from '../../../packages/dev-run/src/tool-path';
import { Asker, askingLine, deniedLine, FolderAccess, folderAccess, type FolderDoor } from '../../../inspect/src/host/folder-access';
import type { Arrival, OpenAnswer } from '../../../inspect/src/webview/home/home-bridge';
import { projectRootAt } from '../../../desktop/src/main/app-tree';
import { idleWatch, roomFor } from '../../../desktop/src/main/behind';
import { working } from '../../../inspect/src/host/peer/kept';
import { freeFolder } from '../../../inspect/src/host/ai/free-folder';
import { Site } from '../../../inspect/src/host/peer/site';
import type { ReachAt, Sidebar } from '../../../inspect/src/host/peer/desk-lines';
import { cliEnv, type EnvOptions } from '../../../desktop/src/main/cli-env';
import { startCli, type CliEvents, type CliShell } from '../../../desktop/src/main/cli-process';
import { deskChats, deskState } from '../../../desktop/src/main/desk';
import { sidebarNews } from '../../../desktop/src/main/sidebar-news';
import { Front, oneShell, roomFrom } from '../../../desktop/src/main/one-shell';
import { placeService } from '../../../desktop/src/main/place';
import type { CarriedDraft } from '../../../inspect/src/webview/carried-draft';
import { chatWatch } from '../../../desktop/src/main/chat-watch';
import { chatExists, dirKey, type AllChat } from '../../../inspect/src/host/chats/all-chats';
import { reopenPlan } from '../../../desktop/src/main/last-session';
import { readLoginPath, runShell } from '../../../desktop/src/main/login-path';
import { pidFile } from '../../../desktop/src/main/pid-file';
import { endElectronLeftovers } from './electron-leftovers';
import { Retry, retries } from '../../../desktop/src/main/retries';
import { settingsStore, type Recent } from '../../../desktop/src/main/store';
import { TabStatus, UpdateState } from '../../../desktop/src/main/types';
import { AWAKE_HOST_ENV } from '../../../inspect/src/host/awake/line-holder';
import { DeskAct, MenuPart, type CloudProject, type DeskState, type DeskSummary, type DeskTab, type DeskTabAsk } from '../../../inspect/src/webview/project-menu';
import { emptyRail } from '../../../inspect/src/webview/chat-groups';
import { railOf } from '../../../inspect/src/webview/rail-sync';
import type { ComputerLine } from '../../../inspect/src/host/peer/computer-link';
import { inboxDesk } from '../../../desktop/src/main/inbox-desk';
import type { InboxRows } from '../../../inspect/src/host/peer/inbox-share';
import { sharedSidebar, type SharedComputer, type SharedSidebar } from '../../../desktop/src/main/shared-sidebar';
import { railDesk, seedRail } from '../../../desktop/src/main/desk-rail';
import { filterOn, joinFilter, leaveFilter, type FilterProject, type ProjectFilterState } from '../../../inspect/src/webview/project-filter';
import { applyFilterAct, frontOf, recoverProjectFilter } from '../../../desktop/src/main/desk-filter';
import { closeTabIn, stateChanged, stateText, tabRequests, viewsChanged } from '../../../desktop/src/main/desk-tabs';
import { Weight, memoryReader, weightOf } from './engine-memory';
import { lifecycle, lifelog, repoRecents } from './lifecycle';
import { nodeKeeper } from './own-node';
import type { Call, HomeOrder } from './screen';
import { screenHost } from './screen-host';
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
  Push = 'push',
  Quit = 'quit',
  Focus = 'focus',
  Say = 'say',
  Install = 'install',
  Check = 'check',
  Place = 'place',
  Remote = 'remote',
  Confirm = 'confirm'
}

export enum LeaveKind {
  Project = 'project',
  Quit = 'quit'
}

export enum Agents {
  None = 'none',
  Running = 'running'
}

export type LeavePrompt = {
  title: string;
  message: string;
  confirm: string;
  cancel: string;
};

export function leavePrompt(kind: LeaveKind, devices: number, agents: Agents, name?: string): LeavePrompt {
  const plural = devices !== 1;
  const subject = plural ? `${devices} devices are` : '1 device is';
  const pronoun = plural ? 'them' : 'it';
  const running = agents === Agents.Running;
  const agentLine = running ? (kind === LeaveKind.Project ? ' Agents are also running in this project.' : ' Agents are also running.') : '';

  if (kind === LeaveKind.Project) {
    const label = name || 'project';

    return {
      title: `Close ${label}?`,
      message: `${subject} connected to this project. Closing it disconnects ${pronoun}.${agentLine}`,
      confirm: 'Close and disconnect',
      cancel: 'Cancel'
    };
  }

  return {
    title: 'Quit Feega?',
    message: `${plural ? 'Other devices are' : subject} connected. Quitting disconnects ${pronoun}.${agentLine}`,
    confirm: 'Quit and disconnect',
    cancel: 'Cancel'
  };
}

export type ShellAround = { label: string; left: number; top: number; right: number; bottom: number; over: boolean };

export type OrderOf =
  | { do: Order.Window | Order.Destroy; label: string }
  | { do: Order.Navigate; label: string; url: string }
  | { do: Order.Remote; label: string; url: string; editor: string; web: string }
  | { do: Order.Show; label: string; from: string | null; shell: ShellAround | null }
  | { do: Order.State; label: string; state: DeskState }
  | { do: Order.Pick | Order.Install | Order.Check }
  | { do: Order.External; target: string }
  | { do: Order.Launch; why: string; retry: string | null; back: string | null; waits?: boolean }
  | { do: Order.Push; label: string; event: string; payload: unknown }
  | { do: Order.Confirm; id: number; kind: LeaveKind; title: string; message: string; confirm: string; cancel: string }
  | { do: Order.Place; label: string; draft: CarriedDraft }
  | { do: Order.Quit }
  | { do: Order.Focus }
  | { do: Order.Say; why: string };

export type Heard =
  | { say: 'start'; dir: string | null }
  | { say: 'open'; dir: string }
  | { say: 'drop'; dirs: string[] }
  | { say: 'act'; label: string; act: DeskAct; key: string; chat?: string; tab?: string }
  | { say: 'views'; label: string; tabs: DeskTab[]; active: string; branch?: string | null; mainBranch?: string | null }
  | { say: 'loaded'; label: string }
  | { say: 'link'; url: string }
  | { say: 'launched'; argv: string[]; cwd: string }
  | { say: 'crashed'; label: string }
  | { say: 'stuck'; label: string }
  | { say: 'update'; ready: boolean }
  | { say: 'fullscreen'; label: string; on: boolean }
  | { say: 'confirmed'; id: number; ok: boolean }
  | { say: 'quit' }
  | ({ say: 'summary'; label: string } & DeskSummary);

export type Ports = {
  store: ReturnType<typeof settingsStore>;
  platform: string;
  send: (order: OrderOf) => void;
  userHome?: string;
  start: (dir: string | null, port: number, events: CliEvents, site: Site) => Promise<{ pid?: number; give: (root: string) => void; stop: () => Promise<void> } & Partial<Line>>;
  busy?: (root: string) => boolean;
  usedBy?: (pid: number) => number | null;
  closed?: (label: string) => void;
  log?: (event: string, data: unknown) => void;
  home?: HomePorts;
  access?: FolderDoor;
  pick?: () => Promise<string | null>;
};

export type HomePorts = {
  signedIn: () => boolean;
  userId?: () => string | null;
  cloud: () => CloudProject[];
  arrive: (dir: string, root: string) => Promise<Arrival>;
  changed: () => void;
  clone?: (repo: string) => void;
  openCloud: (id: string | null) => void;
  cancelSignIn: () => void;
  signOut: () => void;
  flush: (label: string, limitMs?: number) => Promise<void>;
  computers?: () => Promise<SharedComputer[] | null>;
  openComputer?: (id: string) => Promise<ComputerLine>;
  account?: { email: () => string | null; follow: (listener: () => void) => void };
  data?: string;
};

type Line = { secret: string; reached: (at: ReachAt) => void; sidebar?: (sidebar: Sidebar) => void; inbox?: (rows: InboxRows) => void };

type Project = { line?: Line; peers: number; used: number; label: string; dir: string; root: string; give: (root: string) => void; status: TabStatus; url: string; loaded: boolean; windowed: boolean; summary: DeskSummary; pid?: number; easing: Easing; turn: number; stop: () => Promise<void>; retry: () => Retry; tabs: DeskTab[]; activeTab: string; branch: string | null; mainBranch: string | null };

enum Easing {
  No = 'no',
  Stopping = 'stopping',
  Restarted = 'restarted'
}

const READY_POLL_MS = 50;
const READY_LIMIT_MS = 75_000;
const LOOK_MS = 30_000;
const CHAT_PUSH_MS = 500;
const IDLE: DeskSummary = { working: false, waiting: 0 };
const STOPPED = 'The editor stopped.';
const OWN_WINDOW = 'project-';
const SYSTEM_TICK_MS = 5000;
const WEIGH_MS = 5000;
const EDIT_SAVE_MS = 3000;
const KEEPS_STOPPING = 'Feega keeps stopping on this project. Your saved edits are in your files. Try again, or see why below.';
const KEEPS_CLOSING = 'The editor keeps closing by itself. Your saved edits are in your files. Try again to open it.';
const GONE = 'this folder is not there anymore.';
const USED_TOO_MUCH = 'Restarted to free memory. Your work is saved.';
const NO_STORE = 'The store is not in this version of Feega.';
const OPENED: OpenAnswer = { ok: true };
const LOGIN_PATH_FILE = 'login-path.txt';
const SEE_THROUGH = 'darwin';

export function deskService({ store, platform, send, closed, start, home, access, pick, usedBy = () => null, userHome = homedir(), log = () => undefined, busy: working = () => false }: Ports) {
  let projects: Project[] = [];
  let spare: Project | null = null;
  let behinds: Project[] = [];
  const opening = new Map<string, Promise<Project | null>>();
  const due = idleWatch();
  let made = 0;
  let current: string | null = null;
  let wanted: string | null = null;
  let wantedFront = Front.Page;
  let lastShow = '';
  const seats = oneShell();
  let quitting = false;
  let asksProduct = false;
  let update = UpdateState.Idle;
  let asked = 0;
  let quitAsked = false;
  const waitingConfirm = new Map<number, (ok: boolean) => void>();
  const filled = new Set<string>();
  const starting = new Set<Promise<void>>();
  const chatsByKey = new Map<string, string>();
  const readyLabels = new Set<string>();
  const tabAsks = tabRequests();
  const lastStates = new Map<string, string>();
  let lastHome: string | null = null;
  let chatRows: AllChat[] = [];
  let localChatRows: AllChat[] = [];
  let shared: SharedSidebar | null = null;
  const inbox = inboxDesk({
    data: home?.data,
    email: () => home?.account?.email() ?? null,
    projects: () =>
      projects.flatMap((project) => {
        const key = project.summary.inbox && dirKey(project.dir);

        return key ? [{ key, name: basename(project.dir), inbox: project.summary.inbox ?? [] }] : [];
      }),
    act: (key, ask) => {
      const project = projects.find((one) => dirKey(one.dir) === key);
      project && send({ do: Order.Push, label: project.label, event: 'inbox', payload: JSON.stringify(ask) });
    },
    say: (computer, message) => void shared?.say(computer, message),
    changed: () => tell()
  });
  let chatSig = '';
  let chatAt = 0;
  let chatTimer: ReturnType<typeof setTimeout> | undefined;
  let lastSidebar: Sidebar | null = null;

  const seated = () => [...projects, ...behinds, ...(spare ? [spare] : [])];
  const byLabel = (label: string) => seated().find((project) => project.label === label);
  const gone = (project: Project, turn: number) => quitting || project.turn !== turn || !seated().includes(project);

  const blank = (label: string, dir: string): Project => {
    const saved = dir ? store.get().projectTabs[dir] ?? null : null;

    return { label, dir, root: '', give: () => undefined, peers: 0, used: 0, status: TabStatus.Asleep, url: '', loaded: false, windowed: false, summary: IDLE, easing: Easing.No, turn: 0, stop: async () => undefined, retry: retries(), tabs: saved?.tabs ?? [], activeTab: saved?.active ?? '', branch: saved?.branch ?? null, mainBranch: saved?.mainBranch ?? null };
  };

  const add = (dir: string) => {
    const project = blank(`${OWN_WINDOW}${++made}`, dir);
    projects.push(project);

    return project;
  };

  const shape = (active: string | null) => {
    const known: Recent[] = store.get().recents;
    const recents = known.filter((recent) => existsSync(recent.dir)).map((recent) => ({ ...recent, name: basename(recent.dir), framework: '', exists: true }));
    const tabs = projects.map((project) => ({ id: project.label, dir: project.dir, name: basename(project.dir), status: project.status, url: project.url, message: '', log: [], views: project.tabs, view: project.activeTab, branch: project.branch, mainBranch: project.mainBranch }));
    const summaries = new Map(projects.map((project) => [project.label, project.summary]));

    return { tabs, active, recents, summaries, home: [], email: null, fullScreen: false, update: { state: update, version: '', message: '' } };
  };

  function currentFilter(): ProjectFilterState {
    return store.get().projectFilter;
  }
  function filterProjectsNow(): FilterProject[] {
    const open = projects.filter((project) => project.dir);
    const dirs = new Set(open.map((project) => project.dir));

    return [
      ...open.map((project) => ({ key: project.label, name: basename(project.dir), folder: project.dir, at: 0, kind: 'open' })),
      ...store.get().recents.filter((recent) => !dirs.has(recent.dir)).map((recent) => ({ key: recent.dir, name: basename(recent.dir), folder: recent.dir, at: recent.at, kind: 'recent' }))
    ];
  }
  function saveFilter(next: ProjectFilterState): void {
    if (stateText(next) === stateText(store.get().projectFilter)) {
      return;
    }
    store.setProjectFilter(next);
  }
  function recoverFilter(): void {
    const filter = currentFilter();
    if (!filterOn(filter)) {
      return;
    }
    saveFilter(recoverProjectFilter(filter, filterProjectsNow(), existsSync, store.get().projectSelections));
  }
  function followFilter(project: Project | undefined): void {
    if (!project || !project.dir) {
      return;
    }
    const filter = currentFilter();
    if (!filterOn(filter) || filter.keys.includes(project.label)) {
      return;
    }
    saveFilter(joinFilter(filter, { key: project.label, name: basename(project.dir), folder: project.dir, kind: 'open' }, filterProjectsNow()));
  }
  function leaveProjectFilter(label: string): void {
    const filter = currentFilter();
    if (!filterOn(filter) || !filter.keys.includes(label)) {
      return;
    }
    saveFilter(leaveFilter(filter, label, filterProjectsNow()));
  }
  function ensureFilterFront(): void {
    const filter = currentFilter();
    if (!filterOn(filter)) {
      tell();
      return;
    }
    const front = current ?? wanted;
    if (front && filter.keys.includes(front) && projects.some((project) => project.label === front)) {
      tell();
      return;
    }
    const openKeys = new Set(projects.filter((project) => project.dir).map((project) => project.label));
    const target = frontOf(filter, filterProjectsNow(), (key) => openKeys.has(key), existsSync);
    if (!target) {
      tell();
      return;
    }
    if (target.kind === 'activate') {
      const project = projects.find((one) => one.label === target.key);
      if (project) {
        switchTo(project);
      }
      tell();
      return;
    }
    void Promise.resolve(open(target.folder)).then(() => tell());
  }
  function changeFilter(act: DeskAct, key = '', chat = ''): void {
    const change = applyFilterAct({ filter: currentFilter(), selections: store.get().projectSelections }, act, key, chat, filterProjectsNow(), existsSync);
    if (!change) {
      return;
    }
    if (change.selectionsChanged) {
      store.setProjectSelections(change.selections);
    }
    if (change.filterChanged) {
      store.setProjectFilter(change.filter);
    }
    ensureFilterFront();
  }

  const updateChats = (): boolean => {
    const built = shape(current);
    const localChats = deskChats(built, built.summaries, home?.userId?.() ?? null, spare?.summary);
    const nextChats = shared ? shared.chats(localChats) : localChats;
    const sig = JSON.stringify(nextChats);
    if (sig === chatSig) {
      localChatRows = localChats;
      return false;
    }
    const wait = CHAT_PUSH_MS - (Date.now() - chatAt);
    if (wait > 0) {
      chatTimer ??= setTimeout(() => {
        chatTimer = undefined;
        refreshChats();
      }, wait);
      return false;
    }
    chatRows = nextChats;
    localChatRows = localChats;
    chatSig = sig;
    chatAt = Date.now();
    return true;
  };

  const tell = () => {
    const built = shape(current);
    const synced = store.get().syncedRail ?? undefined;
    const chatRail = synced ? railOf(synced) : (store.get().chatRail ?? emptyRail());
    const news = sidebarNews(localChatRows, chatRail, synced);
    lastSidebar = news;
    const inboxRows = inbox.rows();
    const awayInbox = inbox.away(shared?.online() ?? []);
    seated().forEach((project) => {
      project.line?.sidebar?.(news);
      project.line?.inbox?.(inboxRows);
    });
    const shown = seated().filter((one) => one.windowed);
    for (const project of shown) {
      const state = deskState({ ...shape(project.label), fullScreen: filled.has(project.label) || (project.label === seats.shell() && filled.has(current ?? '')) }, built.summaries, platform, chatRows, store.get().railOpen, store.get().railWidth, store.get().projectFilter, store.get().projectSelections, chatRail);
      const full = { ...state, awayInbox, cloud: home?.cloud() ?? state.cloud, signedIn: home?.signedIn() ?? state.signedIn, seat: platform === SEE_THROUGH && projects.includes(project) ? seats.seatOf(project.label) : undefined };
      const sig = stateText(full);
      if (!stateChanged(lastStates.get(project.label) ?? '', full)) {
        continue;
      }
      lastStates.set(project.label, sig);
      send({ do: Order.State, label: project.label, state: full });
    }
    const mark = projects.map((project) => `${project.label}:${project.dir}`).join('|');
    if (mark !== lastHome) {
      lastHome = mark;
      home?.changed();
    }
  };

  function refreshChats(): void {
    if (updateChats()) {
      tell();
    }
  }

  const rail = railDesk(store, (synced) => {
    shared?.sendRail(synced);
    tell();
  });
  shared =
    home?.computers && home.openComputer
      ? sharedSidebar({
          computers: home.computers,
          open: home.openComputer,
          ...(home.account && { account: home.account }),
          ...(home.data && { data: home.data }),
          inbox,
          rail: { synced: () => rail.synced(), merge: (incoming) => rail.merge(incoming) },
          changed: () => {
            refreshChats();
            tell();
          }
        })
      : null;

  const forgetChat = (project: string, chat: string) => {
    const next = chatRows.filter((row) => row.project !== project || row.chat !== chat);
    if (next.length === chatRows.length) {
      rail.forget([chat]);
      refreshChats();
      return;
    }
    chatRows = next;
    localChatRows = localChatRows.filter((row) => row.project !== project || row.chat !== chat);
    chatSig = JSON.stringify(next);
    chatAt = Date.now();
    rail.forget([chat]);
    tell();
  };

  const watcher = chatWatch(refreshChats);

  function watchOpen(): void {
    watcher.sync([...projects.map((project) => project.dir).filter(Boolean), freeFolder(userHome)]);
  }

  const remember = () => {
    if (quitting) {
      return;
    }
    store.remember(projects.map((project) => project.dir), (current && byLabel(current)?.dir) || null);
  };

  const shellAround = (): ShellAround | null => {
    const label = seats.shell();
    const room = seats.roomNow();
    if (!label || !room || seats.stack().length < 2) {
      return null;
    }
    const { page, size } = room;

    return { label, left: page.x, top: page.y, right: Math.max(0, size.w - page.x - page.w), bottom: Math.max(0, size.h - page.y - page.h), over: seats.raised() };
  };

  const showSeats = (from: string | null) => {
    const shell = shellAround();
    const next = JSON.stringify([current, shell]);
    if (current === null || next === lastShow) {
      return;
    }
    lastShow = next;
    send({ do: Order.Show, label: current, from, shell });
  };

  const sitIn = (label: string, front: Front) => {
    if (!projects.some((project) => project.label === label)) {
      seats.home();
      return;
    }
    seats.show(label, front);
    seats.settle();
  };

  const show = (label: string, front = wantedFront) => {
    followFilter(byLabel(label));
    const from = current;
    current = label;
    sitIn(label, front);
    showSeats(from);
    from !== label && remember();
    tell();
  };

  const launch = (why: string, retry: string | null = null, back: string | null = null) => {
    send({ do: Order.Launch, why, retry, back });
    show(LAUNCH);
  };

  const waitWith = (why: string) => {
    send({ do: Order.Launch, why, retry: null, back: null, waits: true });
    show(LAUNCH);
  };

  const waitForMacOS = () => waitWith(askingLine(Asker.Feega));

  const drop = (project: Project) => {
    seats.drop(project.label);
    seats.settle();
    current !== project.label && showSeats(current);
    if (project.windowed) {
      send({ do: Order.Destroy, label: project.label });
    }
    project.windowed = false;
    project.loaded = false;
    tabAsks.forget(project.label);
    readyLabels.delete(project.label);
    lastStates.delete(project.label);
  };

  const arrive = async (from: HomePorts, { dir, label }: Project, root: string) => {
    const arrival = await from.arrive(dir, root).catch((error: Error): Arrival => {
      log('arrival-failed', { message: error.message });

      return { dir, name: basename(root), work: null, first: null, stage: null };
    });
    send({ do: Order.Push, label, event: 'arrival', payload: arrival });
  };

  const welcome = async (project: Project) => {
    if (!home || !project.dir) {
      return;
    }
    await arrive(home, project, await projectRootAt(project.dir));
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

  const idle = (why: string, retry: string | null = null) => {
    if (home && !why) {
      rest();
      return;
    }
    launch(why, retry);
  };

  const other = (label: string) => projects.filter((project) => project.label !== label && project.loaded).at(-1);

  const leave = (label: string, why: string) => {
    const next = projects.find((project) => project.label === seats.shell() && project.label !== label && project.loaded) ?? other(label);
    if (next) {
      wanted = next.label;
      show(next.label);
      return;
    }
    idle(why);
  };

  const fail = (project: Project, why: string) => {
    project.status = TabStatus.Failed;
    project.peers = 0;
    project.turn++;
    if (current === project.label || wanted === project.label) {
      wanted = null;
      launch(why, project === spare ? null : project.label, (other(project.label) ?? projects.find((one) => one !== project))?.label ?? null);
    }
    drop(project);
    behinds = behinds.filter((one) => one !== project);
    if (spare === project) {
      spare = null;
    }
    void project.stop();
    tell();
  };

  const onScreen = (project: Project) => !project.dir || project.label === wanted || project.label === current;

  const run = (project: Project, port: number) => {
    const turn = ++project.turn;
    const events: CliEvents = {
      onUrl: (url) => {
        if (gone(project, turn)) {
          return;
        }
        project.status = TabStatus.Ready;
        project.url = url;
        tabAsks.park(project.label);
        readyLabels.delete(project.label);
        void saveWork(project).then(() => {
          if (gone(project, turn) || !project.windowed) {
            return;
          }
          send({ do: Order.Navigate, label: project.label, url });
          tell();
        });
      },
      onExit: (tail, how) => {
        if (gone(project, turn)) {
          return;
        }
        project.peers = 0;
        log('host-exit', { status: project.status, ...how });
        const ran = project.status === TabStatus.Ready;
        if (ran && project.retry() === Retry.Again) {
          project.status = TabStatus.Starting;
          project.easing = project.easing === Easing.No ? Easing.No : Easing.Restarted;
          run(project, Number(new URL(project.url).port));
          return;
        }
        fail(project, ran ? `${KEEPS_STOPPING}\n\n${tail}` : tail || STOPPED);
      },
      onLine: (line) => console.error(line),
      onPreview: () => undefined,
      onFocus: () => void (project.windowed && send({ do: Order.Focus })),
      onReach: (key) => void reach(project, key),
      onRail: (synced) => void shared?.receive(synced),
      onInboxAsk: inbox.take,
      onPeers: (count) => {
        project.peers = count;
        project.used = Date.now();
      },
      onHealth: ({ event, data }) => log(event, data)
    };
    const site = onScreen(project) ? Site.Now : Site.Later;
    const begun: Promise<void> = start(project.root || project.dir || null, port, events, site)
      .then(async (host) => {
        if (gone(project, turn)) {
          await host.stop();
          return;
        }
        project.pid = host.pid;
        project.stop = host.stop;
        project.give = host.give;
        project.line = host.secret && host.reached ? { secret: host.secret, reached: host.reached, ...(host.sidebar && { sidebar: host.sidebar }), ...(host.inbox && { inbox: host.inbox }) } : undefined;
        if (lastSidebar) {
          project.line?.sidebar?.(lastSidebar);
        }
        project.line?.inbox?.(inbox.rows());
      })
      .catch((error: Error) => fail(project, error.message))
      .finally(() => starting.delete(begun));
    starting.add(begun);
  };

  const wake = (project: Project) => {
    project.status = TabStatus.Starting;
    if (!access || !project.dir) {
      seat(project);
      return;
    }

    const turn = ++project.turn;
    void access(project.dir, () => wanted === project.label && waitForMacOS()).then((answer) => {
      if (gone(project, turn)) {
        return;
      }
      if (answer === FolderAccess.Denied) {
        fail(project, deniedLine(Asker.Feega));
        return;
      }
      wanted === project.label && current === LAUNCH && waitWith(`Opening ${basename(project.dir)}…`);
      seat(project);
    });
  };

  const seat = (project: Project) => {
    project.windowed = true;
    send({ do: Order.Window, label: project.label });
    run(project, store.get().preferences.editorPort);
    tell();
  };

  const switchTo = (project: Project, front = Front.Page) => {
    wanted = project.label;
    wantedFront = front;
    if (project.status === TabStatus.Asleep || project.status === TabStatus.Failed) {
      wake(project);
      return;
    }
    if (!project.windowed) {
      uncover(project);
      return;
    }
    if (project.loaded) {
      show(project.label);
    }
  };

  const uncover = (project: Project) => {
    project.windowed = true;
    send({ do: Order.Window, label: project.label });
    project.status === TabStatus.Ready && send({ do: Order.Navigate, label: project.label, url: project.url });
    tell();
  };

  const quiet = (project: Project) => !project.peers && project.status !== TabStatus.Starting && !working(project.root);

  const shut = (project: Project) => {
    behinds = behinds.filter((one) => one !== project);
    tabAsks.forget(project.label);
    readyLabels.delete(project.label);
    void project.stop();
  };

  const startBehind = async (dir: string): Promise<Project | null> => {
    const known = projects.find((project) => project.dir === dir);
    if (known && (known.status === TabStatus.Starting || known.status === TabStatus.Ready)) {
      return known;
    }
    const root = existsSync(dir) ? await projectRootAt(dir) : null;
    if (root !== dir || (await access?.(dir, () => undefined)) === FolderAccess.Denied) {
      return null;
    }
    const room = roomFor(behinds.map((project) => ({ id: project.label, quiet: quiet(project), used: project.used })), Date.now());
    if (!known && !room) {
      return null;
    }
    behinds.filter((project) => room?.includes(project.label)).forEach(shut);
    const project = known ?? blank(`${OWN_WINDOW}${++made}`, dir);
    !known && behinds.push(project);
    project.root = root;
    project.status = TabStatus.Starting;
    project.used = Date.now();
    run(project, store.get().preferences.editorPort);

    return project;
  };

  const readied = async (project: Project): Promise<Project | null> => {
    for (let waited = 0; waited < READY_LIMIT_MS; waited += READY_POLL_MS) {
      if (!seated().includes(project) || project.status === TabStatus.Failed) {
        return null;
      }
      if (project.status === TabStatus.Ready && project.line) {
        project.used = Date.now();

        return project;
      }
      await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS));
    }

    return null;
  };

  const openBehind = (dir: string): Promise<Project | null> => {
    const running = behinds.find((project) => project.dir === dir);
    if (running) {
      return readied(running);
    }
    const pending = opening.get(dir) ?? startBehind(dir).finally(() => opening.delete(dir));
    opening.set(dir, pending);

    return pending.then((project) => project && readied(project));
  };

  const reachable = () => [...store.get().recents.map((each) => each.dir), freeFolder(userHome)];

  const recent = (dir: string) => reachable().includes(dir);

  const keyOf = (dir: string) => (existsSync(dir) ? dirKey(dir) : null);

  const reach = async (asker: Project, key: string) => {
    const dir = reachable().find((each) => keyOf(each) === key);
    const found = dir ? await openBehind(dir).catch(() => null) : null;
    const open = found && recent(found.dir) ? found : null;
    asker.line?.reached({ key, url: open?.url ?? null, secret: open?.line?.secret ?? '' });
  };

  const look = (now: number) => {
    behinds.filter((project) => !recent(project.dir)).forEach(shut);
    const idle = due(now, behinds.map((project) => ({ id: project.label, quiet: quiet(project) })));
    behinds.filter((project) => idle.includes(project.label)).forEach(shut);
  };

  const sit = async (dir: string): Promise<OpenAnswer> => {
    const from = current;
    const answer = await access?.(dir, waitForMacOS);
    from && current === LAUNCH && show(from);
    if (answer === FolderAccess.Denied) {
      return { ok: false, reason: deniedLine(Asker.Feega) };
    }
    if (!existsSync(dir)) {
      return { ok: false, reason: GONE };
    }
    const root = await projectRootAt(dir);
    const project = spare;
    if (!project || !home) {
      return open(dir);
    }
    spare = null;
    project.dir = dir;
    project.root = root;
    project.status = project.url ? TabStatus.Ready : TabStatus.Starting;
    readyLabels.delete(project.label);
    projects.push(project);
    current === project.label && sitIn(project.label, Front.Talk);
    recoverFilter();
    followFilter(project);
    watchOpen();
    refreshChats();
    await arrive(home, project, root);
    project.give(root);
    store.visit(dir);
    remember();
    tell();

    return OPENED;
  };

  const open = (dir: string, front = Front.Page): OpenAnswer | Promise<OpenAnswer> => {
    const hidden = behinds.find((project) => project.dir === dir);
    if (hidden) {
      behinds = behinds.filter((project) => project !== hidden);
      projects.push(hidden);
      store.visit(dir);
      watchOpen();
      refreshChats();
    }
    const known = projects.find((project) => project.dir === dir);
    if (known) {
      switchTo(known, front);
      hidden && remember();
      return OPENED;
    }
    if (spare && current === spare.label) {
      return sit(dir);
    }
    store.visit(dir);
    const added = add(dir);
    watchOpen();
    refreshChats();
    switchTo(added, front);
    remember();

    return OPENED;
  };

  const openAll = async (dirs: string[]) => {
    for (const dir of dirs) {
      const answer = await open(dir);
      if (!answer.ok) {
        send({ do: Order.Say, why: answer.reason });
      }
    }
  };

  const saveWork = async (project: Project) => {
    if (home && project.loaded && project.dir) {
      await home.flush(project.label, project.summary.editing ? EDIT_SAVE_MS : undefined);
    }
  };

  const reload = async () => {
    await Promise.all(projects.map(saveWork));
    projects.forEach((project) => {
      tabAsks.park(project.label);
      readyLabels.delete(project.label);
      project.summary = { ...project.summary, inbox: undefined };
    });
    tell();
    projects.filter((project) => project.url).forEach(({ label, url }) => send({ do: Order.Navigate, label, url }));
  };

  const busy = ({ summary }: Project) => summary.working || summary.editing;

  const ease = async (project: Project, weight: Weight) => {
    const { turn } = project;
    project.easing = Easing.Stopping;
    await saveWork(project);
    if (gone(project, turn)) {
      return;
    }
    if (weight === Weight.Heavy && busy(project)) {
      project.easing = Easing.No;
      return;
    }
    log('host-too-heavy', { weight, working: project.summary.working });
    await project.stop();
  };

  const weigh = () => {
    for (const project of seated()) {
      if (project.status !== TabStatus.Ready || project.easing === Easing.Stopping || !project.pid) {
        continue;
      }
      const weight = weightOf(usedBy(project.pid));
      if (weight === Weight.TooHeavy || (weight === Weight.Heavy && !busy(project))) {
        void ease(project, weight);
      }
    }
  };

  const tellEased = (project: Project) => {
    if (project.easing === Easing.Restarted) {
      project.easing = Easing.No;
      send({ do: Order.Push, label: project.label, event: 'notice', payload: USED_TOO_MUCH });
    }
  };

  const newProduct = () => {
    asksProduct = true;
    rest();
    spare?.loaded && offerProduct(spare);
  };

  const offerProduct = (project: Project) => {
    if (asksProduct && project === spare) {
      asksProduct = false;
      send({ do: Order.Push, label: project.label, event: 'product', payload: null });
    }
  };

  const totalPeers = () => seated().reduce((sum, project) => sum + (project.status === TabStatus.Failed ? 0 : project.peers), 0);

  const projectAgents = (project: Project): Agents => (project.summary.working || (project.root ? working(project.root) : false) ? Agents.Running : Agents.None);

  const allAgents = (): Agents => (seated().some((project) => projectAgents(project) === Agents.Running) ? Agents.Running : Agents.None);

  const askLeave = (kind: LeaveKind, devices: number, agents: Agents, name: string | undefined, proceed: () => void) => {
    if (devices <= 0) {
      proceed();
      return;
    }
    if (kind === LeaveKind.Quit) {
      if (quitAsked) {
        return;
      }
      quitAsked = true;
    }
    const id = ++asked;
    const prompt = leavePrompt(kind, devices, agents, name);
    waitingConfirm.set(id, (ok) => {
      if (kind === LeaveKind.Quit) {
        quitAsked = false;
      }
      if (ok) {
        proceed();
      }
    });
    send({ do: Order.Confirm, id, kind, ...prompt });
  };

  const quitNow = async () => {
    await Promise.all(projects.map(saveWork));
    send({ do: Order.Quit });
  };

  const quit = () => {
    askLeave(LeaveKind.Quit, totalPeers(), allAgents(), undefined, () => void quitNow());
  };

  const closeNow = (label: string) => {
    const project = byLabel(label);
    if (!project) {
      return;
    }
    projects = projects.filter((one) => one !== project);
    leaveProjectFilter(label);
    tabAsks.forget(label);
    watchOpen();
    refreshChats();
    if (current === label) {
      if (filterOn(currentFilter())) {
        const openKeys = new Set(projects.filter((one) => one.dir).map((one) => one.label));
        const target = frontOf(currentFilter(), filterProjectsNow(), (key) => openKeys.has(key), existsSync);
        if (target?.kind === 'activate') {
          const next = projects.find((one) => one.label === target.key);
          next && switchTo(next);
        } else if (target?.kind === 'open') {
          void Promise.resolve(open(target.folder)).then(() => tell());
        } else {
          leave(label, '');
        }
      } else {
        leave(label, '');
        const next = projects.some((one) => one.loaded) ? undefined : projects.at(-1);
        next && switchTo(next);
      }
    }
    closed?.(label);
    void saveWork(project).then(() => {
      drop(project);
      void project.stop();
    });
    remember();
    tell();
  };

  const close = (label: string) => {
    const project = byLabel(label);
    if (!project) {
      return;
    }
    const devices = project.status === TabStatus.Failed ? 0 : project.peers;
    askLeave(LeaveKind.Project, devices, projectAgents(project), basename(project.dir), () => closeNow(label));
  };

  const begin = (dir: string | null) => {
    if (dir) {
      const answer = open(dir);
      if (answer instanceof Promise) {
        void answer.then(() => {
          recoverFilter();
          ensureFilterFront();
        });
      } else {
        recoverFilter();
        ensureFilterFront();
      }
      return;
    }
    const settings = store.get();
    const plan = settings.preferences.reopenOnLaunch ? reopenPlan(settings, existsSync) : { dirs: [], active: null };
    plan.dirs.forEach(add);
    watchOpen();
    refreshChats();
    recoverFilter();
    const filter = currentFilter();
    const front = filterOn(filter) ? frontOf(filter, filterProjectsNow(), (key) => projects.some((project) => project.label === key), existsSync) : null;
    if (front?.kind === 'open') {
      void Promise.resolve(open(front.folder)).then(() => tell());
      return;
    }
    const last = front?.kind === 'activate' ? projects.find((project) => project.label === front.key) : projects.find((project) => project.dir === (plan.active ?? plan.dirs[0]));
    if (!last) {
      idle('');
      return;
    }
    switchTo(last);
  };

  const life = lifecycle({
    open: (dir) => void openAll([dir]),
    focus: () => send({ do: Order.Focus }),
    say: (why) => send({ do: Order.Say, why }),
    recents: () => repoRecents(store.get().recents),
    clone: home?.clone
  });

  const crashed = (label: string) => {
    const project = byLabel(label);
    if (!project?.url) {
      return;
    }
    log('editor-gone', { label });
    if (life.crashed(label) === Retry.Again) {
      tabAsks.park(label);
      readyLabels.delete(label);
      send({ do: Order.Navigate, label, url: project.url });
      return;
    }
    fail(project, KEEPS_CLOSING);
  };

  const external = (target: string | undefined) => target && send({ do: Order.External, target });

  const TAB_EVENT: Record<DeskTabAsk['act'], string> = {
    [DeskAct.ShowTab]: 'show-tab',
    [DeskAct.CloseTab]: 'close-tab',
    [DeskAct.ProjectMenu]: 'project-menu',
    [DeskAct.AddChat]: 'add-chat'
  };
  const sendTabAsk = (project: Project, ask: DeskTabAsk) => send({ do: Order.Push, label: project.label, event: TAB_EVENT[ask.act], payload: ask.tab || null });
  const routeTab = (act: DeskAct.ShowTab | DeskAct.CloseTab, key: string, tab?: string) => {
    const project = byLabel(key);
    if (!project || !tab) {
      return;
    }
    if (act === DeskAct.ShowTab) {
      switchTo(project);
    }
    const ask = tabAsks.ask(project.label, act, tab);
    if (ask) {
      sendTabAsk(project, ask);
      return;
    }
    if (act === DeskAct.CloseTab) {
      const closed = closeTabIn(project.tabs, project.activeTab, tab);
      project.tabs = closed.tabs;
      project.activeTab = closed.active;
      store.setTabs(project.dir, { tabs: project.tabs, active: project.activeTab, branch: project.branch, mainBranch: project.mainBranch });
      tell();
    }
  };
  const routeMenu = (key: string, part?: string) => {
    const project = byLabel(key);
    if (!project) {
      return;
    }
    switchTo(project, part === MenuPart.Chat ? Front.Talk : Front.Page);
    const ask = tabAsks.ask(project.label, DeskAct.ProjectMenu, part ?? '');
    if (ask) {
      sendTabAsk(project, ask);
    }
  };
  const routeAddChat = async (key: string, chat?: string) => {
    const dir = byLabel(key)?.dir ?? key;
    if (!chat) {
      return;
    }
    if (!chatExists(dir, chat, home?.userId?.() ?? null)) {
      forgetChat(key, chat);
      return;
    }
    const known = projects.find((project) => project.dir === dir);
    if (known) {
      switchTo(known, Front.Talk);
    } else if (!store.get().recents.some((recent) => recent.dir === dir) || !existsSync(dir) || !(await open(dir, Front.Talk)).ok) {
      return;
    }
    const project = projects.find((one) => one.dir === dir);
    const ask = project ? tabAsks.ask(project.label, DeskAct.AddChat, chat) : null;
    if (project && ask) {
      sendTabAsk(project, ask);
    }
  };
  const ACTS: Record<Exclude<DeskAct, DeskAct.SetRoom | DeskAct.TakeShell | DeskAct.ReachChat>, (key: string, chat?: string, tab?: string) => void> = {
    [DeskAct.AddChat]: (key, chat) => void routeAddChat(key, chat),
    [DeskAct.Inbox]: (key, ask) => void (byLabel(key) && send({ do: Order.Push, label: key, event: 'inbox', payload: ask })),
    [DeskAct.AwayInbox]: inbox.ask,
    [DeskAct.ShowTab]: (key, _chat, tab) => routeTab(DeskAct.ShowTab, key, tab),
    [DeskAct.CloseTab]: (key, _chat, tab) => routeTab(DeskAct.CloseTab, key, tab),
    [DeskAct.ProjectMenu]: (key, _chat, part) => routeMenu(key, part),
    [DeskAct.Switch]: (key, chat) => {
      const project = byLabel(key);
      if (project) {
        if (chat && !chatExists(project.dir, chat, home?.userId?.() ?? null)) {
          forgetChat(project.label, chat);
          return;
        }
        if (!chat) {
          switchTo(project);
          return;
        }
        const normalized = keyOf(project.dir);
        if (project.loaded && readyLabels.has(project.label)) {
          switchTo(project, Front.Talk);
          send({ do: Order.Push, label: project.label, event: 'open-chat', payload: chat });
          return;
        }
        normalized && chatsByKey.set(normalized, chat);
        switchTo(project, Front.Talk);
        return;
      }
      if (chat && !chatExists(key, chat, home?.userId?.() ?? null)) {
        forgetChat(key, chat);
        return;
      }
      if (store.get().recents.some((recent) => recent.dir === key) && existsSync(key)) {
        if (chat) {
          const normalized = keyOf(key);
          normalized && chatsByKey.set(normalized, chat);
        }
        open(key, chat ? Front.Talk : Front.Page);
      }
    },
    [DeskAct.ToggleRail]: () => {
      const open = !store.get().railOpen;
      store.setRailOpen(open);
      if (open) {
        updateChats();
      }
      tell();
    },
    [DeskAct.SetRailWidth]: (key) => {
      const width = Number(key);
      if (width === store.get().railWidth) {
        return;
      }
      store.setRailWidth(width);
      tell();
    },
    [DeskAct.PickFolder]: () => send({ do: Order.Pick }),
    [DeskAct.InstallUpdate]: () => askLeave(LeaveKind.Quit, totalPeers(), allAgents(), undefined, () => send({ do: Order.Install })),
    [DeskAct.CheckUpdates]: () => send({ do: Order.Check }),
    [DeskAct.CloseProject]: close,
    [DeskAct.OpenBrowser]: (key) => void external(byLabel(key)?.url),
    [DeskAct.ShowFolder]: (key) => void external(byLabel(key)?.dir),
    [DeskAct.OpenCloud]: (key) => home?.openCloud(key),
    [DeskAct.CloudHome]: () => home?.openCloud(null),
    [DeskAct.NewProduct]: newProduct,
    [DeskAct.CancelSignIn]: () => home?.cancelSignIn(),
    [DeskAct.SignOut]: () => {
      shared?.signOut();
      home?.signOut();
    },
    [DeskAct.Store]: () => send({ do: Order.Say, why: NO_STORE }),
    [DeskAct.FilterAll]: () => changeFilter(DeskAct.FilterAll),
    [DeskAct.FilterOnly]: (key) => changeFilter(DeskAct.FilterOnly, key),
    [DeskAct.FilterToggle]: (key) => changeFilter(DeskAct.FilterToggle, key),
    [DeskAct.FilterNamed]: (key) => changeFilter(DeskAct.FilterNamed, key),
    [DeskAct.FilterSave]: (key) => changeFilter(DeskAct.FilterSave, key),
    [DeskAct.FilterRename]: (key, chat) => changeFilter(DeskAct.FilterRename, key, chat),
    [DeskAct.FilterDelete]: (key) => changeFilter(DeskAct.FilterDelete, key),
    [DeskAct.FilterRestore]: (key, chat) => changeFilter(DeskAct.FilterRestore, key, chat),
    [DeskAct.ChatRail]: (key) => void rail.act(key)
  };

  const HEARD: { [Say in Heard['say']]: (heard: Extract<Heard, { say: Say }>) => void } = {
    link: ({ url }) => void life.link(url),
    launched: ({ argv, cwd }) => life.launched(argv, cwd),
    crashed: ({ label }) => crashed(label),
    stuck: ({ label }) => log('editor-stuck', { label }),
    start: ({ dir }) => begin(dir),
    quit: () => quit(),
    confirmed: ({ id, ok }) => {
      const answer = waitingConfirm.get(id);
      if (!answer) {
        return;
      }
      waitingConfirm.delete(id);
      answer(ok);
    },
    open: ({ dir }) => void openAll([dir]),
    drop: ({ dirs }) => void openAll(dirs),
    update: ({ ready }) => {
      update = ready ? UpdateState.Ready : UpdateState.Idle;
      tell();
    },
    fullscreen: ({ label, on }) => {
      on ? filled.add(label) : filled.delete(label);
      tell();
    },
    views: ({ label, tabs, active, branch, mainBranch }) => {
      const project = byLabel(label);
      if (!project) {
        return;
      }
      const next = { tabs, active, branch: branch === undefined ? project.branch : branch, mainBranch: mainBranch === undefined ? project.mainBranch : mainBranch };
      if (!viewsChanged({ tabs: project.tabs, active: project.activeTab, branch: project.branch, mainBranch: project.mainBranch }, next)) {
        return;
      }
      project.tabs = tabs;
      project.activeTab = active;
      project.branch = next.branch;
      project.mainBranch = next.mainBranch;
      store.setTabs(project.dir, { tabs, active, branch: next.branch, mainBranch: next.mainBranch });
      tell();
    },
    act: ({ label, act, key, chat, tab }) => {
      if (act === DeskAct.SetRoom) {
        const room = platform === SEE_THROUGH ? roomFrom(key) : null;
        if (room && seats.room(label, room)) {
          showSeats(current);
          tell();
        }
        return;
      }
      if (act === DeskAct.ReachChat) {
        if (seats.reach(label)) {
          showSeats(current);
          tell();
        }
        return;
      }
      if (act === DeskAct.TakeShell) {
        label === current && show(label, Front.Talk);
        return;
      }
      ACTS[act]?.(key, chat, tab);
    },
    loaded: ({ label }) => {
      const project = byLabel(label);
      if (!project) {
        return;
      }
      project.loaded = true;
      offerProduct(project);
      void welcome(project);
      tellEased(project);
      if (wanted === label) {
        show(label);
        return;
      }
      tell();
    },
    summary: ({ label, working, waiting, editing, publishMark, publishDisabled, canPublish, hasGit, chats, workingChats, waitingChats, inbox }) => {
      const project = byLabel(label);
      if (!project) {
        return;
      }
      project.summary = { working, waiting, editing, publishMark, publishDisabled, canPublish, hasGit, chats, workingChats, waitingChats, inbox };
      refreshChats();
      tell();
    }
  };

  const place = placeService({
    windows: () => {
      const open = projects.map((project) => ({ key: project.label, dir: project.dir, ready: project.loaded && project.status === TabStatus.Ready }));

      return spare && spare.dir === '' ? [...open, { key: spare.label, dir: spare.dir, ready: spare.loaded && spare.status === TabStatus.Ready }] : open;
    },
    send: (label, draft) => send({ do: Order.Place, label, draft }),
    show: (label) => {
      if (label === null) {
        rest();
        return;
      }
      const project = byLabel(label);
      if (project) {
        switchTo(project, Front.Talk);
      }
    },
    open: async (dir) => (await open(dir)).ok,
    pick: () => pick?.() ?? Promise.resolve(null)
  });

  const takeChat = (label: string): string | null => {
    const project = byLabel(label);
    if (!project || !project.dir) {
      return null;
    }
    readyLabels.add(label);
    const key = keyOf(project.dir);
    const chat = key ? (chatsByKey.get(key) ?? null) : null;
    if (!key || !chat) {
      return null;
    }
    chatsByKey.delete(key);

    return chatExists(project.dir, chat, home?.userId?.() ?? null) ? chat : null;
  };

  return {
    open,
    reload,
    look,
    lookEvery: LOOK_MS,
    weigh,
    rest,
    spare: () => spare?.label ?? null,
    placeHome: (draft: CarriedDraft) => place.home(draft),
    placeProject: (key: string, draft: CarriedDraft) => place.project(key, draft),
    placeFolder: (draft: CarriedDraft) => place.folder(draft),
    placeTake: (label: string) => {
      const project = byLabel(label);

      return project ? place.take(project.dir) : null;
    },
    reveal: (label: string) => {
      const project = byLabel(label);
      project && switchTo(project, Front.Talk);
    },
    forget: (dir: string) => {
      leaveProjectFilter(dir);
      ensureFilterFront();
    },
    projects: () => projects.map(({ label, dir }) => ({ label, dir })),
    current: () => current,
    takeChat,
    takeTab: (label: string): DeskTabAsk[] => tabAsks.take(label),
    hear: (heard: Heard) => {
      if (!(heard.say in HEARD)) {
        console.error(`desk: unknown message ${heard.say}`);
        return;
      }
      (HEARD[heard.say] as (one: Heard) => void)(heard);
    },
    refresh: () => refreshChats(),
    refreshShared: () => void shared?.refresh(),
    close: async () => {
      quitting = true;
      shared?.stop();
      watcher.stop();
      await Promise.all([...projects, ...behinds].map((project) => project.stop()));
      await Promise.all(starting);
    }
  };
}

export function hostEnv(base: NodeJS.ProcessEnv, options: EnvOptions, data: string) {
  const { [AWAKE_HOST_ENV]: _unheld, ...env } = cliEnv(base, options, data);

  return env;
}

const cachedPath = (file: string): string | null => {
  try {
    const value = readFileSync(file, 'utf8').trim();
    return value || null;
  } catch {
    return null;
  }
};

const savePath = (file: string, value: string | undefined) => {
  if (!value) {
    return;
  }
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, value, 'utf8');
  } catch {
    return;
  }
};

export async function loadLoginPath(
  data: string,
  env: NodeJS.ProcessEnv = process.env,
  read: (target: NodeJS.ProcessEnv) => Promise<void> = (target) => readLoginPath({ platform: process.platform, env: target, run: runShell })
): Promise<{ fresh: Promise<void> }> {
  const file = join(data, LOGIN_PATH_FILE);
  const refresh = async () => {
    const fresh: NodeJS.ProcessEnv = { ...env };
    await read(fresh);
    if (!fresh.PATH) {
      return;
    }
    savePath(file, fresh.PATH);
    env.PATH = mergePaths(fresh.PATH, env.PATH ?? '', delimiter);
  };

  const cached = cachedPath(file);
  if (cached) {
    env.PATH = mergePaths(cached, env.PATH ?? '', delimiter);

    return { fresh: refresh().catch(() => undefined) };
  }

  await refresh();

  return { fresh: Promise.resolve() };
}

export async function serve(data: string) {
  const { fresh } = await loadLoginPath(data);

  const store = settingsStore(data);
  seedRail(store, hostEnv(process.env, { editorPort: 0, cloud: false }, data));
  const pids = pidFile(data);
  const log = lifelog();
  const swept = [...pids.sweep(), ...endElectronLeftovers(data)];
  swept.length > 0 && log('orphans-swept', { count: swept.length });
  const host = process.execPath;
  process.execPath = join(dirname(host), 'bin', 'node');
  process.env.PATH = [process.env.PATH, dirname(process.execPath)].filter(Boolean).join(delimiter);
  const node = nodeKeeper({ data, standIn: dirname(process.execPath), fresh, log });
  const send = (order: OrderOf | HomeOrder | SystemOrder) => void process.stdout.write(`${JSON.stringify(order)}\n`);
  const screen = screenHost({ data, host, store, desk: () => desk, hear: (heard) => system.hear(heard), send });
  const shell: CliShell = {
    program: host,
    cli: [],
    env: (options) => hostEnv(process.env, options, data),
    blocker: { start: () => 0, stop: () => undefined }
  };
  const desk = deskService({
    store,
    platform: process.platform,
    log,
    usedBy: memoryReader(),
    send,
    busy: (root) => working(root, hostEnv(process.env, { editorPort: 0, cloud: false }, data)),
    home: screen.home,
    closed: (label) => system.closed(label),
    access: folderAccess,
    pick: () => screen.pickFolder(),
    start: (dir, port, events, site) => node.settled.then(() => startCli(dir, pids, { editorPort: port, cloud: store.get().preferences.cloud, site }, events, shell))
  });
  void desk.refreshShared();
  void screen.refresh();

  const system = systemService({ data, store, send, open: (dir) => (send({ do: Order.Focus }), desk.open(dir)), switchTo: desk.reveal, quit: () => desk.hear({ say: 'quit' }), reload: () => void desk.reload(), projects: desk.projects, current: desk.current, shown: () => desk.current() ?? desk.spare(), now: Date.now });
  send({ do: 'menu', cloud: store.get().preferences.cloud });
  setInterval(() => void system.tick().catch(console.error), SYSTEM_TICK_MS).unref();
  setInterval(desk.weigh, WEIGH_MS).unref();
  setInterval(() => desk.look(Date.now()), desk.lookEvery).unref();

  const lines = createInterface({ input: process.stdin });
  lines.on('line', (line) => {
    const heard = JSON.parse(line) as Heard | ({ say: 'call' } & Call) | SystemHeard | { say: 'picked'; id: number; dir: string | null };
    if (heard.say === 'call') {
      void screen.call(heard);
      return;
    }
    if (heard.say === 'picked') {
      screen.picked(heard.id, heard.dir);
      return;
    }
    if (heard.say === 'focus') {
      system.hear(heard);
      if (heard.focused) {
        desk.refresh();
      }
      return;
    }
    void (system.hears(heard.say) ? system.hear(heard as SystemHeard) : desk.hear(heard as Heard));
  });
  lines.on('close', () => void desk.close().finally(() => process.exit(0)));
}
