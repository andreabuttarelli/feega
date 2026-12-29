import { Notice, Saving, openDesk, type Desk, type PeerEdits, type State } from './desk';
import { browserKeeper, type Keeper, type Kept } from './keeper';
import { boardUrlOf, pushBoard, readBoard } from './save-wire';
import { boardFileUrl, type BoardSources, type OpenBoard } from './types';

const LEAVE_MS = 8_000;
const LEAVE_SAVES = 3;

type Who = { user: string; project: string };

type Heard = { changed: () => void; flush: () => void; say: (state: State) => void; tell: (notice: Notice, item: string) => void; share?: (mine: PeerEdits) => void };

export type Session = { desk: Desk; left: () => Promise<number>; putBack: () => Promise<void>; discard: () => Promise<void>; leave: () => Promise<void>; close: () => void };

const dataUrlOf = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

async function pictureAt(url: string): Promise<string | null> {
  const response = await fetch(url).catch(() => null);

  return response?.ok ? dataUrlOf(await response.blob()).catch(() => null) : null;
}

function holdTab(key: string): () => void {
  let release = () => undefined as void;
  const closed = new Promise<void>((resolve) => (release = resolve));
  void navigator.locks?.request(key, () => closed);

  return release;
}

async function openTabs(): Promise<Set<string>> {
  const locks = await navigator.locks?.query();

  return new Set((locks?.held ?? []).flatMap((one) => (one.name ? [one.name] : [])));
}

async function sourcesOf(project: string, board: string): Promise<Record<string, string>> {
  const response = await fetch(boardUrlOf(project, board, '/source')).catch(() => null);
  const body = response?.ok ? ((await response.json().catch(() => null)) as BoardSources | null) : null;

  return body?.files ?? {};
}

export function startSession(first: OpenBoard, { user, project }: Who, heard: Heard, keeper: Keeper = browserKeeper()): Session {
  const board = first.board.id;
  const place = `${user}/${project}/${board}/`;
  const key = `${place}${crypto.randomUUID()}`;
  const release = holdTab(key);
  let kept = true;
  let saving = Saving.Saved;
  const watched: Keeper = {
    ...keeper,
    put: (at, edits) =>
      keeper.put(at, edits).then(
        () => void (kept = true),
        () => void (kept = false)
      )
  };
  const desk = openDesk(first, {
    push: (ask) => pushBoard(fetch, project, board, ask),
    read: () => readBoard(fetch, project, board),
    sources: () => sourcesOf(project, board),
    picture: pictureAt,
    urlOf: (item, version) => `${boardFileUrl(project, board, item)}&${new URLSearchParams({ v: version })}`,
    keeper: watched,
    key,
    now: () => Date.now(),
    after(ms, run) {
      const timer = setTimeout(run, ms);

      return () => clearTimeout(timer);
    },
    changed: heard.changed,
    say(state) {
      saving = state.saving;
      heard.say(state);
    },
    tell: heard.tell,
    share: heard.share
  });

  const save = () => (heard.flush(), desk.flush());

  function seen() {
    document.visibilityState === 'hidden' ? void save() : void desk.reread().then(() => desk.flush());
  }

  function warn(e: BeforeUnloadEvent) {
    if (!kept && saving !== Saving.Saved) {
      e.preventDefault();
    }
  }

  const online = () => void desk.flush();
  document.addEventListener('visibilitychange', seen);
  window.addEventListener('online', online);
  window.addEventListener('pagehide', save);
  window.addEventListener('beforeunload', warn);

  const forget = (rows: [string, Kept][]) => Promise.all(rows.map(([one]) => keeper.remove(one)));

  async function leftBehind(): Promise<[string, Kept][]> {
    const tabs = await openTabs();
    const rows = await keeper.under(place).catch(() => []);

    const closed = rows.filter(([one]) => one !== key && !tabs.has(one)).sort(([, a], [, b]) => a.atMs - b.atMs);
    const [lost, saved] = [closed.filter(([, one]) => desk.adds(one)), closed.filter(([, one]) => !desk.adds(one))];
    void forget(saved);

    return lost;
  }

  async function saveAll() {
    heard.flush();
    for (let at = 0; at < LEAVE_SAVES; at++) {
      await desk.flush();
    }
  }

  return {
    desk,
    left: async () => (await leftBehind()).length,
    async putBack() {
      const rows = await leftBehind();
      rows.forEach(([, kept]) => desk.putBack(kept));
      await forget(rows);
    },
    discard: async () => void (await forget(await leftBehind())),
    leave: () => Promise.race([saveAll(), new Promise<void>((resolve) => setTimeout(resolve, LEAVE_MS))]),
    close() {
      heard.flush();
      void desk.flush().finally(release);
      desk.close();
      document.removeEventListener('visibilitychange', seen);
      window.removeEventListener('online', online);
      window.removeEventListener('pagehide', save);
      window.removeEventListener('beforeunload', warn);
    }
  };
}
