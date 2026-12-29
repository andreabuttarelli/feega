import type { Ask, Reply } from '../../../packages/boards/src/files';
import { FrameFlavor, extOfFlavor } from '../../../packages/boards/src/frame-flavor';
import { KINDS } from '../../../packages/boards/src/kinds';
import { BOARDS_DIR, ItemKind, MAX_NAME, nextSlot, type Board, type Item, type Placement } from '../../../packages/boards/src/model';
import { PICTURED_KINDS, type SavedShot } from '../../../packages/boards/src/saved-picture';
import { base64OfDataUrl } from './blob-sha';
import { contentsStore } from './contents';
import { EditKind, applyEdits, diffSheets, isEmpty, placedWith, type BoardEdits, type ChangeEdit, type Conflict, type Fields, type Sheet } from './edits';
import type { Kept, Keeper } from './keeper';
import { Why, type Outcome } from './save-wire';
import { against, batchOf, caughtUp, contentIds, outdone, oversOf, ownEdits, placementOf, shasOf, withoutContent, writtenIn, type Overs, type Written } from './sheets';
import { rawOf, shownOf } from './shown';
import { Editing, type OpenBoard, type SaveAsk, type SavedBoard } from './types';

export enum Saving {
  Saved = 'saved',
  Busy = 'saving',
  Waiting = 'not-saved-yet'
}

export enum Notice {
  KeptBoth = 'kept-both',
  Fixed = 'fixed',
  NotAdded = 'not-added'
}

export type State = { saving: Saving; why: Why | null; item: string | null };

export type PeerEdits = { done: BoardEdits | null; edits: BoardEdits; over: Overs; texts: Record<string, string> };

export type DeskPorts = {
  push: (ask: SaveAsk) => Promise<Outcome>;
  read: () => Promise<OpenBoard | null>;
  sources: () => Promise<Record<string, string>>;
  picture: (url: string) => Promise<string | null>;
  urlOf: (item: string, version: string) => string;
  keeper: Keeper;
  key: string;
  now: () => number;
  after: (ms: number, run: () => void) => () => void;
  changed: () => void;
  say: (state: State) => void;
  tell: (notice: Notice, item: string) => void;
  share?: (mine: PeerEdits) => void;
};

export const IDLE_MS = 5_000;
export const GAP_MS = 30_000;
const RETRY_MS = [5_000, 10_000, 20_000, 40_000, 60_000];
const FRESH_MS = 60_000;
export const BATCH_CHARS = 3_500_000;
export const PICTURE_CHARS = 4_000_000;
const LIVE_TEXT_CHARS = 60_000;
const ARRIVING = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="240"><rect width="360" height="240" rx="8" fill="#1f1f1f"/></svg>')}`;
const NO_FRAME = 'Open the project to add a graphic frame';
const NEEDS_PROJECT = 'This needs the open project';
const OK: Reply = { ok: true };
const NOTHING: BoardEdits = { items: [] };
const MAX_TITLE = 120;
const WRITABLE = new Set([ItemKind.Text, ItemKind.Doc, ItemKind.Link]);
const STOPS = new Set([Why.Refused, Why.NoRights, Why.Gone]);

type Outgoing = { ask: SaveAsk; expected: Sheet };

export type Desk = {
  ask: (ask: Ask) => Reply | Promise<Reply>;
  board: () => Board;
  flush: () => Promise<void>;
  reread: () => Promise<void>;
  wanted: (ids: string[]) => Promise<void>;
  adds: (kept: Kept) => boolean;
  putBack: (kept: Kept) => void;
  heard: (peer: string, theirs: PeerEdits) => void;
  left: (peer: string) => void;
  mine: () => PeerEdits;
  close: () => void;
};

const sheetOf = ({ board, editing }: OpenBoard): Sheet => ({ title: board.title, items: board.items.map(placementOf), versions: editing && editing.how !== Editing.InCloud ? editing.versions : {} });

const flagsOf = ({ name, hidden, locked }: { name?: string; hidden?: boolean; locked?: boolean }): Partial<Fields> => ({ ...(name !== undefined && { name: name.trim().slice(0, MAX_NAME) || null }), ...(hidden !== undefined && { hidden }), ...(locked !== undefined && { locked }) });

export function openDesk(first: OpenBoard, ports: DeskPorts): Desk {
  const id = first.board.id;
  const contents = contentsStore();
  const byUrl = new Map<string, string>();
  const peers = new Map<string, BoardEdits>();
  let shots = first.shots;
  let server = sheetOf(first);
  let ground = server;
  let local = server;
  let outgoing: Outgoing | null = null;
  let sources: Promise<Record<string, string>> | null = null;
  let why: Why | null = null;
  let stuck: string | null = null;
  let failures = 0;
  let savedAt = -Infinity;
  let freshAt = ports.now();
  let cancel: (() => void) | null = null;
  let closed = false;
  let flying = false;

  let fixed = new Set<string>();

  function learnOpen({ board, editing, tooLarge }: OpenBoard) {
    fixed = new Set(tooLarge);
    if (!editing || editing.how === Editing.InCloud) {
      return;
    }
    const { versions, raw } = editing;
    const texts = board.items.filter((item) => item.kind !== ItemKind.Image && versions[item.id] && !fixed.has(item.id));
    texts.forEach((item) => contents.learn(item.kind, versions[item.id], raw[item.id] ?? item.content));
  }

  learnOpen(first);

  const isFixed = (item: Placement): boolean => fixed.has(item.id) || (item.kind === ItemKind.Image && item.source.endsWith('.svg'));

  function pictureContent(item: Placement, sha: string): string {
    const held = contents.pictureOf(sha);
    if (held) {
      return held;
    }
    if (server.versions[item.id] !== sha && !Object.values(server.versions).includes(sha)) {
      return ARRIVING;
    }
    const owner = server.versions[item.id] === sha ? item.id : Object.keys(server.versions).find((one) => server.versions[one] === sha)!;
    const url = ports.urlOf(owner, sha);
    byUrl.set(url, sha);

    return url;
  }

  function itemOf(item: Placement): Item {
    const sha = local.versions[item.id] ?? '';
    const content = item.kind === ItemKind.Image ? pictureContent(item, sha) : shownOf(item.kind, contents.textOf(sha) ?? '');

    return { ...item, content };
  }

  const board = (): Board => ({ id, title: local.title, items: local.items.map(itemOf) });

  const own = (): BoardEdits => ownEdits(server, ground, local);

  const pending = (): BoardEdits => diffSheets(ground, local);

  const waiting = (): boolean => outgoing !== null || !isEmpty(pending());

  function say() {
    ports.say({ saving: flying ? Saving.Busy : waiting() ? Saving.Waiting : Saving.Saved, why, item: stuck });
  }

  function keep() {
    if (!waiting()) {
      void ports.keeper.remove(ports.key).catch(() => undefined);

      return;
    }
    const kept = writtenIn(pending()).flatMap(({ kind, sha }) => {
      const content = kind === ItemKind.Image ? contents.pictureOf(sha) : contents.textOf(sha);

      return content === null ? [] : [{ kind, sha, content }];
    });
    void ports.keeper.put(ports.key, { base: ground, local, sent: outgoing?.ask.edits ?? null, contents: kept, atMs: ports.now() }).catch(() => undefined);
  }

  function plan(ms: number) {
    cancel?.();
    cancel = closed ? null : ports.after(ms, () => ((cancel = null), void save()));
  }

  const mineNow = (done: BoardEdits | null = null): PeerEdits => {
    const edits = own();
    const texts = shasOf(edits).flatMap((sha) => {
      const text = contents.textOf(sha);

      return text !== null && text.length <= LIVE_TEXT_CHARS ? [[sha, text]] : [];
    });

    return { done, edits, over: oversOf(server, ground, edits), texts: Object.fromEntries(texts) };
  };

  function edited() {
    why = why === Why.Refused ? null : why;
    stuck = null;
    failures = 0;
    keep();
    say();
    ports.share?.(mineNow());
    outgoing || plan(Math.max(IDLE_MS, savedAt + GAP_MS - ports.now()));
  }

  function changeTo(next: Sheet) {
    local = next;
    edited();
  }

  function told(conflicts: Conflict[]) {
    const [clash] = conflicts;
    clash && ports.tell(Notice.KeptBoth, clash.item);
  }

  function overlaid(base: Sheet, mine: BoardEdits): Sheet {
    const taken = contentIds(mine);

    return [...peers.values()].reduce((sheet, edits) => applyEdits(sheet, withoutContent(edits, taken)).sheet, base);
  }

  function rebase(nextServer: Sheet, mine: BoardEdits): Conflict[] {
    const before = server;
    server = nextServer;
    ground = overlaid(server, mine);
    const made = applyEdits(ground, against(mine, before, ground));
    local = made.sheet;
    outgoing && (outgoing = { ...outgoing, expected: applyEdits(ground, outgoing.ask.edits).sheet });

    return made.conflicts;
  }

  function settle(saved: SavedBoard) {
    const { ask, expected } = outgoing!;
    const remaining = diffSheets(expected, local);
    const kinds = new Map(saved.items.map((item) => [item.id, item.kind]));
    Object.entries(saved.contents).forEach(([item, content]) => contents.learn(kinds.get(item)!, saved.versions[item], content));
    outgoing = null;
    savedAt = freshAt = ports.now();
    why = null;
    failures = 0;
    told([...saved.conflicts, ...rebase({ title: saved.title, items: saved.items, versions: saved.versions }, remaining)]);
    keep();
    say();
    ports.changed();
    ports.share?.(mineNow(ask.edits));
    waiting() && plan(GAP_MS);
  }

  function failed(outcome: Extract<Outcome, { ok: false }>) {
    why = outcome.why;
    stuck = outcome.item;
    STOPS.has(outcome.why) && (outgoing = null);
    say();
    STOPS.has(outcome.why) || plan(RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]);
  }

  async function loadGone(edits: BoardEdits) {
    const gone = edits.items.filter((one) => one.kind === EditKind.Remove).map((one) => one.id);
    await loadPictures(gone);
  }

  function packed(edits: BoardEdits): Record<string, string> {
    return Object.fromEntries(
      shasOf(edits).flatMap((sha) => {
        const base64 = contents.packed(sha);

        return base64 === null ? [] : [[sha, base64]];
      })
    );
  }

  const known = (): Record<string, string> => Object.fromEntries(server.items.flatMap((item) => (item.kind === ItemKind.Image || contents.textOf(server.versions[item.id]) !== null ? [[item.id, server.versions[item.id] ?? '']] : [])));

  async function next(): Promise<Outgoing | null> {
    await loadGone(own());
    const edits = batchOf(own(), (sha) => contents.packed(sha)?.length ?? 0, BATCH_CHARS);

    return isEmpty(edits) ? null : { ask: { edits, contents: packed(edits), have: known() }, expected: applyEdits(ground, edits).sheet };
  }

  let busy: Promise<void> | null = null;

  async function send() {
    outgoing ??= await next();
    if (!outgoing) {
      return;
    }
    flying = true;
    keep();
    say();
    const outcome = await ports.push(outgoing.ask);
    flying = false;
    outcome.ok ? settle(outcome.saved) : failed(outcome);
  }

  function save(): Promise<void> {
    cancel?.();
    cancel = null;
    busy ??= send().finally(() => (busy = null));

    return busy;
  }

  async function loadPictures(ids: string[]) {
    const images = ids.flatMap((one) => {
      const item = [...local.items, ...server.items].find((it) => it.id === one);
      const sha = local.versions[one] ?? server.versions[one];

      return item?.kind === ItemKind.Image && server.versions[one] === sha && !contents.pictureOf(sha) ? [{ item, sha }] : [];
    });
    await Promise.all(
      images.map(async ({ item, sha }) => {
        const picture = await ports.picture(ports.urlOf(item.id, sha));
        picture && base64OfDataUrl(picture) && contents.learn(ItemKind.Image, sha, picture);
      })
    );

    return images.some(({ sha }) => contents.pictureOf(sha));
  }

  function shaFor(kind: ItemKind, content: string): string | null {
    if (kind !== ItemKind.Image) {
      return contents.keepText(rawOf(kind, content));
    }
    if (content === ARRIVING) {
      return null;
    }

    return byUrl.get(content) ?? contents.keepPicture(content);
  }

  function extFor(kind: ItemKind, ext: string | undefined): string {
    const isFrame = kind === ItemKind.Frame && Object.values(FrameFlavor).some((flavor) => extOfFlavor(flavor) === ext);

    return ext && (kind === ItemKind.Image || isFrame) ? ext : KINDS[kind].ext;
  }

  function add({ item: made }: Extract<Ask, { op: 'add' }>): Reply {
    const tooBig = made.content.length > PICTURE_CHARS;
    const sha = tooBig || made.ext === 'svg' ? null : shaFor(made.kind, made.content);
    if (!sha || !made.id) {
      ports.tell(Notice.NotAdded, made.id ?? '');

      return OK;
    }

    const size = KINDS[made.kind].size;
    const slot = nextSlot(local.items);
    const item: Placement = { id: made.id, kind: made.kind, x: made.x ?? slot.x, y: made.y ?? slot.y, w: made.w ?? size.w, h: made.h ?? size.h, author: made.author ?? null, source: `${made.id}.${extFor(made.kind, made.ext)}`, ...(made.name && { name: made.name.slice(0, MAX_NAME) }), ...(made.direction && { direction: made.direction }) };
    changeTo(applyEdits(local, { items: [{ kind: EditKind.Add, item, content: sha }] }).sheet);

    return { ok: true, item: itemOf(item) };
  }

  function update({ id: target, patch }: Extract<Ask, { op: 'update' }>): Reply {
    const item = local.items.find((one) => one.id === target);
    if (!item) {
      return OK;
    }
    if (patch.content !== undefined && (isFixed(item) || !WRITABLE.has(item.kind))) {
      ports.tell(Notice.Fixed, target);

      return { ok: true, item: itemOf(item) };
    }

    const was = local.versions[target] ?? '';
    const now = patch.content === undefined ? null : shaFor(item.kind, patch.content);
    const base = patch.base === undefined ? was : shaFor(item.kind, patch.base)!;
    const change: ChangeEdit = { kind: EditKind.Change, id: target, now: flagsOf(patch), ...(now && { item, content: { was: base, now } }) };
    const { sheet, conflicts } = applyEdits(local, { items: [change] });
    changeTo(sheet);

    return { ok: true, item: itemOf(sheet.items.find((one) => one.id === target)!), ...(conflicts[0]?.copy && { conflict: conflicts[0].copy }) };
  }

  function place({ boxes }: Extract<Ask, { op: 'place' }>): Reply {
    const moved = new Map(boxes.map(({ id: target, ...box }) => [target, box]));
    changeTo({ ...local, items: local.items.map((one) => (moved.has(one.id) ? placedWith(one, moved.get(one.id)!) : one)) });

    return OK;
  }

  function remove({ ids }: Extract<Ask, { op: 'remove' }>): Reply {
    const held = local.items.filter((one) => ids.includes(one.id) && isFixed(one));
    held.forEach((one) => ports.tell(Notice.Fixed, one.id));
    const gone = new Set(ids.filter((one) => !held.some((it) => it.id === one)));
    const versions = Object.fromEntries(Object.entries(local.versions).filter(([one]) => !gone.has(one)));
    changeTo({ ...local, items: local.items.filter((one) => !gone.has(one.id)), versions });
    held.length && ports.changed();

    return OK;
  }

  async function sourceAt(path: string): Promise<string | null> {
    const item = local.items.find((one) => `${BOARDS_DIR}/${id}/${one.source}` === path);
    const text = item && contents.textOf(local.versions[item.id] ?? '');
    if (text) {
      return text;
    }
    sources ??= ports.sources();

    return (await sources)[path] ?? null;
  }

  const shotOf = (item: Placement): [string, SavedShot] => {
    const stamp = local.versions[item.id] ?? '';
    const shot = shots[item.id];

    return [item.id, { stamp, picture: shot?.picture ?? null, older: shot?.older ?? false }];
  };

  const pictures = (): Reply => ({ ok: true, shots: Object.fromEntries(local.items.filter((one) => PICTURED_KINDS.has(one.kind) && !fixed.has(one.id)).map(shotOf)) });

  const nowOf = (target: string): Reply => {
    const item = local.items.find((one) => one.id === target);

    return { ok: true, ...(item && { item: itemOf(item) }) };
  };

  const ANSWERS: { [K in Ask['op']]: (ask: Extract<Ask, { op: K }>) => Reply | Promise<Reply> } = {
    list: () => ({ ok: true, boards: [board()], frames: { ok: false, reason: NO_FRAME } }),
    create: () => ({ ok: false, reason: NEEDS_PROJECT }),
    delete: () => ({ ok: false, reason: NEEDS_PROJECT }),
    rename: ({ title }) => (changeTo({ ...local, title: title.trim().slice(0, MAX_TITLE) || local.title }), { ok: true, board: board() }),
    add,
    update,
    place,
    order: ({ ids }) => (changeTo(applyEdits(local, { items: [], order: ids }).sheet), OK),
    remove,
    unfurl: ({ id: target }) => nowOf(target),
    tree: () => ({ ok: false, reason: NEEDS_PROJECT }),
    source: async ({ path }) => ({ ok: true, source: await sourceAt(path) }),
    pictures,
    picture: () => OK,
    export: () => ({ ok: false, reason: NEEDS_PROJECT })
  };

  async function reread() {
    const found = outgoing || busy ? null : await ports.read();
    if (!found || outgoing || busy || !found.editing || found.editing.how === Editing.InCloud) {
      return;
    }
    learnOpen(found);
    shots = found.shots;
    sources = null;
    freshAt = ports.now();
    told(rebase(sheetOf(found), pending()));
    keep();
    say();
    ports.changed();
  }

  function readable({ kind, sha }: Written): boolean {
    const text = contents.textOf(sha);

    return kind === ItemKind.Image || (text !== null && KINDS[kind].valid(text));
  }

  function onlyReadable(edits: BoardEdits): BoardEdits {
    const unread = edits.items.filter((one) => writtenIn({ items: [one] }).some((written) => !readable(written)));

    return unread.length ? withoutContent(edits, contentIds({ items: unread })) : edits;
  }

  function fold(peer: string, sent: PeerEdits) {
    const missing = writtenIn(sent.done ?? NOTHING).some((written) => !readable(written));
    const theirs = { ...sent, done: sent.done && onlyReadable(sent.done), edits: onlyReadable(sent.edits) };
    const mine = pending();
    const lost = outdone(mine, theirs.over);
    peers.set(peer, theirs.edits);
    rebase(theirs.done ? applyEdits(server, theirs.done).sheet : server, withoutContent(mine, lost));
    (missing || ports.now() - freshAt > FRESH_MS) && theirs.done && ports.after(0, () => void reread());
    waiting() && !outgoing && !cancel && plan(GAP_MS);
  }

  const withKept = (sheet: Sheet, kept: Kept) => applyEdits(sheet, diffSheets(caughtUp(kept.base, kept.sent, server), kept.local));

  return {
    ask: (ask) => (ANSWERS[ask.op] as (one: Ask) => Reply | Promise<Reply>)(ask),
    board,
    flush: () => (waiting() && why !== Why.Refused ? save() : Promise.resolve()),
    reread,
    async wanted(ids) {
      (await loadPictures(ids)) && ports.changed();
    },
    adds: (kept) => !isEmpty(diffSheets(server, withKept(server, kept).sheet)),
    putBack(kept) {
      kept.contents.forEach(({ kind, sha, content }) => contents.learn(kind, sha, content));
      const { sheet, conflicts } = withKept(local, kept);
      told(conflicts);
      changeTo(sheet);
      ports.changed();
    },
    heard(peer, theirs) {
      Object.values(theirs.texts).forEach((text) => contents.keepText(text));
      fold(peer, theirs);
      keep();
      say();
      ports.changed();
    },
    left(peer) {
      if (!peers.delete(peer)) {
        return;
      }
      rebase(server, pending());
      ports.changed();
      waiting() && !outgoing && !cancel && plan(GAP_MS);
      void reread();
    },
    mine: () => mineNow(),
    close() {
      closed = true;
      cancel?.();
    }
  };
}
