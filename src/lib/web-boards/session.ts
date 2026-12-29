import { Notice, Saving, openDesk, type Desk, type State } from './desk';
import { boardRoom } from './board-room';
import { browserKeeper, type Keeper, type Kept } from './keeper';
import { openLive, type Live, type LivePerson, type MovedBox } from './live';
import { boardUrlOf, pushBoard, readBoard } from './save-wire';
import { boardFileUrl, type BoardSources, type OpenBoard } from './types';

const LEAVE_MS = 8_000;
const LEAVE_SAVES = 3;

type Who = { user: string; project: string };

type Heard = { changed: () => void; flush: () => void; say: (state: State) => void; tell: (notice: Notice, item: string) => void; moved: (boxes: MovedBox[]) => void; people: (people: LivePerson[]) => void };

export type Session = { desk: Desk; at: Live['at']; left: () => Promise<number>; putBack: () => Promise<void>; discard: () => Promise<void>; leave: () => Promise<void>; close: () => void };

function after(ms: number, run: () => void): () => void {
  const timer = setTimeout(run, ms);

  return () => clearTimeout(timer);
}

function frame(run: () => void): () => void {
  const next = requestAnimationFrame(run);

  return () => cancelAnimationFrame(next);
}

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
  let live: Live | null = null;
  const desk: Desk = openDesk(first, {
    push: (ask) => pushBoard(fetch, project, board, ask),
    read: () => readBoard(fetch, project, board),
    sources: () => sourcesOf(project, board),
    picture: pictureAt,
    urlOf: (item, version) => `${boardFileUrl(project, board, item)}&${new URLSearchParams({ v: version })}`,
    keeper: watched,
    key,
    now: () => Date.now(),
    after,
    changed: heard.changed,
    say(state) {
      saving = state.saving;
      heard.say(state);
    },
    tell: heard.tell,
    share: (mine) => live?.edits(mine)
  });
  live = openLive({ join: boardRoom(project, board), desk, moved: heard.moved, people: heard.people, after, frame, now: () => performance.now() });

  const save = () => (heard.flush(), desk.flush());

  function seen() {
    if (document.visibilityState === 'hidden') {
      live?.hide();
      void save();

      return;
    }
    void desk.reread().then(() => desk.flush());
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
    at: live.at,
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
      live?.close();
      void desk.flush().finally(release);
      desk.close();
      document.removeEventListener('visibilitychange', seen);
      window.removeEventListener('online', online);
      window.removeEventListener('pagehide', save);
      window.removeEventListener('beforeunload', warn);
    }
  };
}
