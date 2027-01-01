import type { AgentRuns, Ending } from './runs';
import { basename } from 'node:path';
import { RunStatus, type RunView } from './run-view';
import type { Checkout } from './worktrees';

export type RouterDeps = {
  make: (project: string, post: (runs: RunView[]) => unknown) => AgentRuns;
  current: () => string;
  saved?: () => string[];
  post: (runs: RunView[]) => unknown;
};

type Home = { project: string; runs: AgentRuns };

export function runRouter(deps: RouterDeps) {
  const homes = new Map<string, Home>();
  const shown = new Map<string, RunView[]>();
  const ownerOf = new Map<string, Home>();
  const checkouts = new Map<string, Checkout>();
  const chatRuns = new Map<string, string[]>();
  const chatProjects = new Map<string, Map<string, string>>();

  const named = (project: string, runs: RunView[]): RunView[] => (project === deps.current() ? runs : runs.map((run) => ({ ...run, project: basename(project) })));

  const publish = () => deps.post([...shown.entries()].flatMap(([project, runs]) => named(project, runs)));

  function homeAt(project: string): Home {
    const known = homes.get(project);
    if (known) {
      return known;
    }

    const home = { project, runs: deps.make(project, (runs) => (shown.set(project, runs), publish())) };
    homes.set(project, home);
    void home.runs.sweep();

    return home;
  }

  const idsOf = (chat: string): string[] => chatRuns.get(chat) ?? [];

  const homeOfRun = (id: string): Home | undefined => ownerOf.get(id);

  async function start(home: Home, agent: string, prompt: string): Promise<Checkout | null> {
    const checkout = await home.runs.begin(agent, prompt);
    if (checkout) {
      ownerOf.set(checkout.id, home);
      checkouts.set(checkout.id, checkout);
    }

    return checkout;
  }

  const begin = (agent: string, prompt: string) => start(homeAt(deps.current()), agent, prompt);

  function attach(id: string, chat: string) {
    homeOfRun(id)?.runs.attach(id, chat);
    chatRuns.set(chat, [...idsOf(chat), id]);
  }

  async function extend(chat: string, project: string): Promise<Checkout | null> {
    const first = idsOf(chat)[0];
    const owned = chatProjects.get(chat) ?? new Map<string, string>();
    const existing = homeOfRun(first)?.project === project ? first : owned.get(project);
    if (existing) {
      return checkouts.get(existing) ?? null;
    }

    const view = first ? homeOfRun(first)?.runs.list().find((run) => run.id === first) : undefined;
    const checkout = await start(homeAt(project), view?.agent ?? '', view?.prompt ?? '');
    if (!checkout) {
      return null;
    }

    owned.set(project, checkout.id);
    chatProjects.set(chat, owned);
    attach(checkout.id, chat);

    return checkout;
  }

  const dirsOf = (chat: string): string[] => idsOf(chat).flatMap((id) => checkouts.get(id)?.dir ?? []);

  const dirOf = (chat: string): string | null => dirsOf(chat)[0] ?? null;

  const homesOfChat = (chat: string): Home[] => [...new Set(idsOf(chat).flatMap((id) => homeOfRun(id) ?? []))];

  const began = (chat: string) => homesOfChat(chat).forEach((home) => home.runs.began(chat));

  async function ended(chat: string, ending: Ending) {
    await Promise.all(homesOfChat(chat).map((home) => home.runs.ended(chat, ending)));
    if (idsOf(chat).length < 2) {
      return;
    }

    const empty = idsOf(chat).filter((id) => homeOfRun(id)?.runs.list().find((run) => run.id === id)?.files.length === 0);
    await Promise.all(empty.map(reject));
  }

  async function stopped(chat: string) {
    const ids = idsOf(chat);
    await Promise.all(homesOfChat(chat).map((home) => home.runs.stopped(chat)));
    ids.filter((id) => !homeOfRun(id)?.runs.list().some((run) => run.id === id)).forEach(forget);
  }

  async function approve(id: string) {
    const home = homeOfRun(id);
    await home?.runs.approve(id);
    home?.runs.list().some((run) => run.id === id) || forget(id);
  }

  async function reject(id: string) {
    await homeOfRun(id)?.runs.reject(id);
    forget(id);
  }

  function forget(id: string) {
    ownerOf.delete(id);
    checkouts.delete(id);
    chatRuns.forEach((ids, chat) => chatRuns.set(chat, ids.filter((each) => each !== id)));
    chatProjects.forEach((owned) => owned.forEach((run, project) => run === id && owned.delete(project)));
  }

  async function closeAll(keeping?: (view: RunView) => boolean) {
    await Promise.all([...homes.values()].map((home) => home.runs.closeAll(keeping)));
    [...ownerOf.keys()].forEach(forget);
  }

  async function restore() {
    for (const project of deps.saved?.() ?? []) {
      const home = homeAt(project);
      await home.runs.restored();
      for (const view of home.runs.list()) {
        const checkout = home.runs.checkoutOf(view.id);
        if (!checkout || ownerOf.has(view.id)) {
          continue;
        }

        ownerOf.set(view.id, home);
        checkouts.set(view.id, checkout);
        view.chat && chatRuns.set(view.chat, [...idsOf(view.chat), view.id]);
      }
    }
  }

  let restoring: Promise<void> | null = null;

  const restored = () => (restoring ??= restore());

  const working = (chat: string): boolean => homesOfChat(chat).some((home) => home.runs.list().some((run) => run.chat === chat && run.status === RunStatus.Working));

  const enterable = (id: string) => homeOfRun(id)?.runs.enterable(id) ?? null;

  const list = (): RunView[] => [...homes.values()].flatMap((home) => home.runs.list());

  return {
    begin,
    extend,
    attach,
    began,
    ended,
    stopped,
    approve,
    reject,
    closeAll,
    restored,
    working,
    enterable,
    list,
    dirOf,
    dirsOf,
    sweep: () => void homeAt(deps.current()),
    show: publish
  };
}

export type RunRouter = ReturnType<typeof runRouter>;
