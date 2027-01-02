import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ComputerOpen, type ComputerLink } from '../../../desktop/src/main/account-computers';
import type { sharedAccount } from '../../../desktop/src/main/account-session';
import { CLONE_RUNS_CODE, type RunGit } from '../../../desktop/src/main/clone';
import { homeView } from '../../../desktop/src/main/desk';
import type { EditorRecent } from '../../../desktop/src/main/editor-recents';
import { homeRows, type AccountProject } from '../../../desktop/src/main/home-projects';
import type { Recent, settingsStore } from '../../../desktop/src/main/store';
import { shellUrlAllowed } from '../../../desktop/src/main/shell-links';
import { TabStatus, type Preferences } from '../../../desktop/src/main/types';
import { SettingKey } from '../../../inspect/src/settings';
import { LinkFailure, type StartAsk, type Started } from '../../../inspect/src/host/peer/computer-link';
import type { CarriedDraft } from '../../../inspect/src/webview/carried-draft';
import type { Arrival, HomeComputer, HomeView, Line, OpenAnswer } from '../../../inspect/src/webview/home/home-bridge';
import { DeskAct, type CloudProject, type DeskTab } from '../../../inspect/src/webview/project-menu';
import { Order, type OrderOf, type deskService } from './desk';
import { folderRepos } from './folder-repos';
import { Pane, type SystemHeard, type SystemOrder } from './system';

export type Call = { label: string; id: number; method: string; args: unknown[] };

export type HomeOrder =
  | { do: 'reply'; id: number; value?: unknown; error?: string }
  | { do: 'choose'; id: number; at: string | null; ask: string | null }
  | Extract<OrderOf, { do: Order.Push | Order.External | Order.Say | Order.Remote }>
  | { do: Order.Check }
  | Extract<SystemOrder, { do: 'open-pane' }>;

export type Channels = Record<string, (...args: never[]) => unknown>;

export type HomeDeps = {
  store: ReturnType<typeof settingsStore>;
  hear: (heard: SystemHeard) => unknown;
  desk: Pick<ReturnType<typeof deskService>, 'open' | 'hear' | 'projects' | 'spare' | 'placeHome' | 'placeProject' | 'placeFolder' | 'placeTake' | 'takeChat' | 'takeTab'> & { forget?: (dir: string) => void };
  account: ReturnType<typeof sharedAccount>;
  cloudProjects: () => Promise<AccountProject[] | null>;
  computers: () => Promise<HomeComputer[] | null>;
  openComputer: (id: string, project?: string) => Promise<ComputerLink>;
  startChat: (ask: StartAsk) => Promise<Started>;
  editors: () => EditorRecent[];
  documents: string;
  web: string;
  agent: () => string | null;
  agents: () => Pick<HomeView, 'agents' | 'moreAgents'>;
  git: RunGit;
  send: (order: HomeOrder) => void;
  arrival: (dir: string, root: string, lines: Line[]) => Promise<Arrival>;
  channels: Channels;
};

const EDITOR_WINDOW = /^(home|project)-/;
const REFUSED = 'only an editor window may ask this';
const FLUSH_TIMEOUT_MS = 600;
const STUDIOS_PATH = '/app/studios';
const COMPUTER_HINT = 'On that computer, open the project and click the phone icon.';
const COMPUTER_RETRY = 'That computer did not answer. Try again.';
const REMOTE_PREFIX = 'remote-';

const NOT_STARTED: Record<LinkFailure, string> = {
  [LinkFailure.Unreachable]: COMPUTER_RETRY,
  [LinkFailure.Refused]: 'That computer did not accept this one. On it, click the phone icon, then try again.',
  [LinkFailure.NoAgent]: 'Install Claude Code, Codex or OpenCode on that computer.',
  [LinkFailure.TooBig]: 'This message is too big to send there. Remove a picture or some text.'
};

export function homeService({ store, hear, desk, account, cloudProjects, computers: listComputers, openComputer: linkComputer, startChat, editors, documents, web, agent, agents, git, send, arrival, channels }: HomeDeps) {
  const picks = new Map<number, (dir: string | null) => void>();
  const queued = new Map<string, string[]>();
  const followsByDir = new Map<string, string[]>();
  const linesByDir = new Map<string, Line[]>();
  const asking = new Set<string>();
  const flushes = new Map<string, () => void>();
  const opening = new Map<string, Promise<OpenAnswer>>();
  const heldForNew: string[] = [];
  let threadOfNew: Line[] = [];
  let listed: AccountProject[] | null = null;
  let computers: HomeComputer[] = [];
  let computersTurn = 0;
  let picked = 0;

  const recents = (): Recent[] => store.get().recents;

  const push = (label: string, event: string, payload: unknown) => send({ do: Order.Push, label, event, payload });

  const repoOf = folderRepos(() => publish());

  const rows = () => {
    const local = recents().map(({ dir, at }) => ({ dir, at, name: basename(dir), framework: '', repo: repoOf(dir) }));

    return homeRows({ recents: local, projects: listed, now: Date.now() });
  };

  const view = async (): Promise<HomeView> => {
    const now = {
      tabs: desk.projects().map(({ label, dir }) => ({ id: label, dir, name: basename(dir), status: TabStatus.Ready, message: '', log: [], url: '', views: [], view: '' })),
      recents: recents().map(({ dir, at }) => ({ dir, at, name: basename(dir), framework: '', exists: existsSync(dir) })),
      home: rows(),
      computers: computers.map((one) => ({ ...one })),
      email: account.email(),
      signingIn: account.waiting(),
      documents,
      agent: agent(),
      ...agents()
    };

    return homeView(now, editors());
  };

  const published = new Map<string, string>();
  const publish = () => {
    const label = desk.spare();
    label &&
      void view().then((state) => {
        const sig = JSON.stringify(state);
        if (published.get(label) === sig) {
          return;
        }
        published.set(label, sig);
        push(label, 'state', state);
      });
  };

  const loadComputers = async () => {
    const turn = ++computersTurn;
    const found = account.email() ? await listComputers().catch(() => null) : null;
    if (turn !== computersTurn) {
      return computers;
    }
    computers = account.email() ? (found ?? computers) : [];
    publish();

    return computers;
  };

  const refresh = async () => {
    const signedIn = account.email() !== null;
    if (signedIn) {
      void loadComputers();
    } else {
      computersTurn += 1;
      computers = [];
    }
    listed = signedIn ? await cloudProjects() : null;
    publish();
  };

  account.follow(() => void refresh());

  const openRemote = async (id: string, project?: string): Promise<OpenAnswer> => {
    const computer = computers.find((one) => one.id === id);
    if (!computer || !computer.online) {
      return { ok: false, reason: COMPUTER_HINT };
    }
    const slot = project ? `${id}:${project}` : id;
    const waiting = opening.get(slot);
    if (waiting) {
      return waiting;
    }

    const label = project ? `${REMOTE_PREFIX}${id}-${project}` : `${REMOTE_PREFIX}${id}`;
    const run = linkComputer(id, project)
      .then((link): OpenAnswer => {
        if (!link.ok) {
          return { ok: false, reason: link.reason === ComputerOpen.Refused ? COMPUTER_HINT : COMPUTER_RETRY };
        }
        send({ do: Order.Remote, label, url: link.url, editor: link.editorOrigin, web: new URL(web).origin });

        return { ok: true };
      })
      .catch((): OpenAnswer => ({ ok: false, reason: COMPUTER_RETRY }))
      .finally(() => opening.delete(slot));
    opening.set(slot, run);

    return run;
  };

  const sendAway = async (ask: StartAsk): Promise<OpenAnswer> => {
    await loadComputers();
    if (!computers.find((one) => one.id === ask.computer)?.online) {
      return { ok: false, reason: COMPUTER_RETRY };
    }
    const viewable = await linkComputer(ask.computer, ask.project ?? undefined);
    if (!viewable.ok) {
      return { ok: false, reason: viewable.reason === ComputerOpen.Refused ? COMPUTER_HINT : COMPUTER_RETRY };
    }
    const started = await startChat(ask);
    if (!started.ok) {
      return { ok: false, reason: NOT_STARTED[started.failure] };
    }
    await openRemote(ask.computer, ask.project ?? undefined);

    return { ok: true };
  };

  const openWith = async (dir: string, lines: Line[] = []): Promise<OpenAnswer> => {
    if (lines.length > 0) {
      linesByDir.set(dir, lines);
    }
    const answer = await desk.open(dir);
    publish();

    return answer;
  };

  const choose = (at: string | null, ask: string | null = null) =>
    new Promise<string | null>((done) => {
      const id = ++picked;
      picks.set(id, done);
      send({ do: 'choose', id, at, ask });
    });

  const queueAsk = (label: string, text: string) => {
    if (!text) {
      return;
    }
    if (asking.has(label)) {
      push(label, 'ask', text);
      return;
    }
    queued.set(label, [...(queued.get(label) ?? []), text]);
  };

  const METHODS: Record<string, (label: string, ...args: never[]) => unknown> = {
    state: () => view(),
    open: (_label, dir: string, lines: Line[], follow: string) => {
      if (follow) {
        followsByDir.set(dir, [...(followsByDir.get(dir) ?? []), follow]);
      }

      return openWith(dir, lines);
    },
    pickFolder: async (_label, lines: Line[]) => {
      const dir = await choose(null);

      return dir ? openWith(dir, lines) : null;
    },
    openComputer: (_label, id: string, project?: string) => openRemote(id, project || undefined),
    pickParent: () => choose(documents),
    switchTo: (label, key: string, follow: string) => {
      queueAsk(key, follow);
      desk.hear({ say: 'act', label, act: DeskAct.Switch, key });
    },
    forget: (_label, dir: string) => {
      store.forget(dir);
      desk.forget?.(dir);
      publish();
    },
    takeAsks: (label) => {
      asking.add(label);
      const dir = desk.projects().find((project) => project.label === label)?.dir ?? '';
      const asks = [...(queued.get(label) ?? []), ...(followsByDir.get(dir) ?? [])];
      queued.delete(label);
      followsByDir.delete(dir);

      return asks;
    },
    takeChat: (label) => desk.takeChat(label),
    takeTab: (label) => desk.takeTab(label),
    views: (label, tabs: DeskTab[], active: string, branch: string | null, mainBranch: string | null) => desk.hear({ say: 'views', label, tabs, active, branch, mainBranch }),
    chooseAgent: (_label, agent: string) => {
      store.chooseAgent(agent);
      publish();
    },
    signIn: async () => {
      await account.start(publish);
      publish();
      await refresh();
    },
    cloud: () => send({ do: Order.External, target: `${web}${STUDIOS_PATH}` }),
    settings: (label) => push(label, 'settings', null),
    settingsWindow: () => send({ do: 'open-pane', pane: Pane.Settings }),
    preferences: () => store.get().preferences,
    prefer: async (_label, change: Partial<Preferences>) => {
      await hear({ say: 'prefer', change });

      return store.get().preferences;
    },
    relayout: async (_label, layout: string) => {
      await hear({ say: 'editor-setting', key: SettingKey.Layout, value: layout });
    },
    checkUpdates: () => send({ do: Order.Check }),
    threadNow: (_label, lines: Line[]) => void (threadOfNew = lines),
    holdNewAsk: (_label, text: string) => void heldForNew.push(text),
    placeHome: (_label, draft: CarriedDraft) => desk.placeHome(draft),
    placeProject: (_label, key: string, draft: CarriedDraft) => desk.placeProject(key, draft),
    placeFolder: (_label, draft: CarriedDraft) => desk.placeFolder(draft),
    placeTake: (label) => desk.placeTake(label),
    placeUrl: (_label, url: string) => {
      if (shellUrlAllowed(url)) {
        send({ do: Order.External, target: url });
      }
    },
    placeComputers: async () => {
      await loadComputers();

      return computers;
    },
    placeSend: (_label, ask: StartAsk) => sendAway(ask),
    flushed: (label) => flushes.get(label)?.()
  };

  const answer = async ({ label, method, args }: Call) => {
    if (!EDITOR_WINDOW.test(label)) {
      throw new Error(REFUSED);
    }
    if (method in channels) {
      return channels[method](...(args as never[]));
    }

    return METHODS[method](label, ...(args as never[]));
  };

  const flush = (label: string, limitMs = FLUSH_TIMEOUT_MS) =>
    new Promise<void>((done) => {
      const saved = () => {
        flushes.delete(label);
        clearTimeout(timer);
        done();
      };
      const timer = setTimeout(saved, limitMs);
      flushes.set(label, saved);
      push(label, 'flush', null);
    });

  const openCloud = (id: string | null) => {
    const repo = listed?.find((project) => project.id === id)?.repo;
    send({ do: Order.External, target: `${web}/app${repo ? `/p/${repo.replace('/', '--')}` : ''}` });
  };

  return {
    view,
    flush,
    openCloud,
    publish,
    push,
    reveal: (dir: string) => openWith(dir),
    cancelSignIn: () => account.cancel(),
    signOut: () => {
      account.clear();
      listed = null;
      computersTurn += 1;
      computers = [];
      publish();
    },
    cloneRepo: async (repo: string) => {
      const base = await choose(documents, `${repo} is not on this computer. ${CLONE_RUNS_CODE}`);
      if (!base) {
        return;
      }
      const dir = join(base, basename(repo));
      try {
        await git(['clone', `https://github.com/${repo}.git`, dir]);
      } catch (error) {
        send({ do: Order.Say, why: `Clone failed. ${(error as Error).message}` });
        return;
      }
      await openWith(dir);
    },
    call: (call: Call) =>
      answer(call).then(
        (value) => send({ do: 'reply', id: call.id, value }),
        (error: Error) => send({ do: 'reply', id: call.id, error: error.message })
      ),
    picked: (id: number, dir: string | null) => {
      picks.get(id)?.(dir);
      picks.delete(id);
    },
    openNew: (dir: string) => {
      if (heldForNew.length > 0) {
        followsByDir.set(dir, heldForNew.splice(0));
      }
      const lines = threadOfNew;
      threadOfNew = [];
      void openWith(dir, lines);
    },
    arrive: (dir: string, root: string) => {
      const lines = linesByDir.get(dir) ?? [];
      linesByDir.delete(dir);

      return arrival(dir, root, lines);
    },
    pickFolder: () => choose(null),
    signedIn: () => account.email() !== null,
    userId: () => account.userId(),
    cloud: (): CloudProject[] => rows().filter((row) => row.dir === null && row.projectId !== null).map((row) => ({ id: row.projectId!, name: row.name })),
    loadComputers,
    refresh
  };
}
