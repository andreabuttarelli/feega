import { z } from 'zod';
import type { Present } from '../../../packages/share-protocol/src/frame';
import { MAX_BOARD_MESSAGE_BYTES } from '../../../packages/share-protocol/src/board-room';
import { colourTheRoom } from './colours';
import type { Desk, PeerEdits } from './desk';
import { MAX_POINT, editsShape, id, sha, version } from './edit-shape';
import { isEmpty } from './edits';
import { openGlide } from './glide';

export enum LiveKind {
  Edits = 'edits',
  At = 'at',
  Saved = 'saved'
}

export type Spot = { x: number; y: number };
export type MovedBox = Spot & { id: string; w: number; h: number };
export type Whereabouts = { cursor: Spot | null; selected: string | null; moving: MovedBox[] };

export type Person = { userId: string; name: string; role: string; avatar?: string; isYou?: true };
export type LivePerson = Person & { cursor: Spot | null; selected: string | null; colour: string };

export const coloursOf = (people: LivePerson[]): Record<string, string> => Object.fromEntries(people.map((one) => [one.userId, one.colour]));

export const presentOf = ({ userId, name, role, avatar, cursor, selected }: LivePerson): Present => ({ userId, name, role: role === VIEWER ? VIEWER : 'editor', ...(avatar && { avatar }), ...(cursor && { cursor }), ...(selected && { selection: selected }) });

export type RoomEvents = { people: (people: (Omit<Person, 'userId'> & { id: string })[], self: string) => void; message: (from: string, message: unknown) => void; lost: () => void };
export type Room = { send: (message: unknown) => void; leave: () => void; canWrite: () => boolean };
export type Join = (events: RoomEvents) => Promise<Room | null>;

type LivePorts = {
  join: Join;
  desk: Pick<Desk, 'heard' | 'left' | 'mine' | 'reread'>;
  moved: (boxes: MovedBox[]) => void;
  people: (people: LivePerson[]) => void;
  after: (ms: number, run: () => void) => () => void;
  frame: (run: () => void) => () => void;
  now: () => number;
};

export type Live = { edits: (mine: PeerEdits) => void; at: (now: Whereabouts) => void; hide: () => void; close: () => void };

export const AT_MS = 50;
export const EDITS_MS = 250;
export const STILL_MS = 30_000;
export const GLIDE_MS = 90;
export const GONE_MS = 10_000;
export const REJOIN_MS = [2_000, 5_000, 15_000, 60_000, 300_000];
const VIEWER = 'viewer';
const ENVELOPE_BYTES = 256;
const MAX_SAID_BYTES = MAX_BOARD_MESSAGE_BYTES - ENVELOPE_BYTES;
const MAX_SELECTED = 200;
const boxKey = (id: string) => `box/${id}`;
const NOWHERE: Whereabouts = { cursor: null, selected: null, moving: [] };

const point = z.number().finite().min(-MAX_POINT).max(MAX_POINT);
const spot = z.object({ x: point, y: point });
const box = spot.extend({ id, w: point.positive(), h: point.positive() });
const edits = editsShape(MAX_SELECTED);

const message = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal(LiveKind.At), cursor: spot.nullable(), selected: id.nullable(), moving: z.array(box).max(MAX_SELECTED) }),
  z.object({ kind: z.literal(LiveKind.Edits), done: edits.nullable(), edits, over: z.record(id, version), texts: z.record(sha, z.string()) }),
  z.object({ kind: z.literal(LiveKind.Saved) })
]);

type Message = ({ kind: LiveKind.At } & Whereabouts) | ({ kind: LiveKind.Edits } & PeerEdits) | { kind: LiveKind.Saved };

const fits = (one: Message): boolean => new TextEncoder().encode(JSON.stringify(one)).length <= MAX_SAID_BYTES;

const messageOf = (raw: unknown): Message | null => (message.safeParse(raw).data as Message | undefined) ?? null;

function paced<T>(ms: number, after: LivePorts['after'], send: (value: T) => void) {
  let waiting: { value: T } | null = null;
  let cancel: (() => void) | null = null;

  function release() {
    cancel = null;
    if (!waiting) {
      return;
    }
    const { value } = waiting;
    waiting = null;
    cancel = after(ms, release);
    send(value);
  }

  return {
    push(value: T) {
      waiting = { value };
      cancel || release();
    },
    flush() {
      cancel?.();
      release();
    },
    stop: () => cancel?.()
  };
}

export function openLive({ join, desk, moved, people, after, frame, now }: LivePorts): Live {
  const known = new Map<string, LivePerson>();
  const leaving = new Map<string, () => void>();
  let room: Room | null = null;
  let round = 0;
  let failures = 0;
  let closed = false;
  let isBack = false;
  let isFresh = true;
  const settled = new Set<string>();
  let retry: (() => void) | null = null;
  let last = NOWHERE;
  let still: (() => void) | null = null;
  let colours: Record<string, string> = {};
  const dragged = new Map<string, string>();
  const glide = openGlide(GLIDE_MS, { now, frame }, drawn);
  let done: PeerEdits['done'] = null;

  const show = () => people([...known.values()].filter((one) => !one.isYou));

  function boxesAt(ids: string[]): MovedBox[] {
    return ids.flatMap((one) => {
      const spot = glide.at(boxKey(one));

      return spot ? [{ id: one, x: spot[0], y: spot[1], w: spot[2], h: spot[3] }] : [];
    });
  }

  function drawn(keys: string[]) {
    const boxes = boxesAt([...dragged.keys()].filter((one) => keys.includes(boxKey(one))));
    boxes.length && moved(boxes);
    const pointed = [...known.values()].filter((one) => one.cursor && keys.includes(one.userId));
    pointed.forEach((one) => {
      const [x, y] = glide.at(one.userId)!;
      known.set(one.userId, { ...one, cursor: { x, y } });
    });
    pointed.length && show();
  }

  function letGo(who: string) {
    dragged.forEach((by, box) => {
      if (by === who) {
        dragged.delete(box);
        glide.drop(boxKey(box));
      }
    });
  }

  const tell = (one: Message) => known.size && room?.canWrite() && fits(one) && room.send(one);

  function tellEdits(mine: PeerEdits) {
    atOut.flush();
    const full: Message = { kind: LiveKind.Edits, ...mine, done };
    const smaller: Message[] = [full, { ...full, texts: {} }, ...(done ? [{ kind: LiveKind.Saved } as const] : [])];
    const one = smaller.find(fits);
    done = null;
    one && tell(one);
  }

  const editsOut = paced<PeerEdits>(EDITS_MS, after, tellEdits);
  const atOut = paced<Whereabouts>(AT_MS, after, (place) => tell({ kind: LiveKind.At, ...place }));

  function tellMine() {
    const mine = desk.mine();
    !isEmpty(mine.edits) && editsOut.push(mine);
  }

  function greet() {
    tellMine();
    last === NOWHERE || atOut.push(last);
  }

  function forget(who: string) {
    leaving.delete(who);
    letGo(who);
    glide.drop(who);
    known.delete(who) && show();
    desk.left(who);
  }

  function arrived(here: Parameters<RoomEvents['people']>[0], self: string) {
    const others = here.filter((one) => one.id !== self).map(({ id: userId, ...one }) => ({ userId, ...one }));
    colours = colourTheRoom(colours, here.map((one) => one.id));
    const present = new Set(others.map((one) => one.userId));
    const isLate = others.some((one) => !known.has(one.userId));
    others.forEach((one) => {
      const was = known.get(one.userId);
      known.set(one.userId, { ...one, cursor: was?.cursor ?? null, selected: was?.selected ?? null, colour: colours[one.userId] });
      leaving.get(one.userId)?.();
      leaving.delete(one.userId);
    });
    [...known.keys()].filter((one) => !present.has(one)).forEach(forget);
    show();
    isLate && greet();
    if (isFresh && (isBack || others.length)) {
      void desk.reread();
    }
    isFresh = false;
    isBack = true;
  }

  const takes: { [K in LiveKind]: (from: string, one: Extract<Message, { kind: K }>) => void } = {
    [LiveKind.Edits](from, { done: landed, edits: theirs, over, texts }) {
      const sent = { done: landed, edits: theirs, over, texts };
      if (!known.has(from)) {
        return;
      }
      settled.has(from) && letGo(from);
      desk.heard(from, sent);
      const boxes = boxesAt([...dragged].filter(([, by]) => !settled.has(by)).map(([one]) => one));
      boxes.length && moved(boxes);
    },
    [LiveKind.Saved]: () => void desk.reread(),
    [LiveKind.At](from, { cursor, selected, moving }) {
      const person = known.get(from);
      if (!person) {
        return;
      }
      cursor ? glide.to(from, [cursor.x, cursor.y]) : glide.drop(from);
      const spot = glide.at(from);
      known.set(from, { ...person, cursor: spot && { x: spot[0], y: spot[1] }, selected });
      if (moving.length && settled.delete(from)) {
        letGo(from);
      }
      moving.length || settled.add(from);
      moving.forEach((one) => {
        dragged.set(one.id, from);
        glide.to(boxKey(one.id), [one.x, one.y, one.w, one.h]);
      });
      show();
    }
  };

  function hear(from: string, raw: unknown) {
    const one = messageOf(raw);
    one && (takes[one.kind] as (from: string, one: Message) => void)(from, one);
  }

  function again() {
    const was = room;
    isFresh = true;
    room = null;
    round++;
    was?.leave();
    known.forEach((_, who) => leaving.has(who) || leaving.set(who, after(GONE_MS, () => forget(who))));
    retry?.();
    retry = closed ? null : after(REJOIN_MS[Math.min(failures++, REJOIN_MS.length - 1)], () => void enter());
  }

  async function enter() {
    const mine = ++round;
    const current = () => mine === round && !closed;
    const joined = await join({
      people: (now, self) => current() && arrived(now, self),
      message: (from, raw) => current() && hear(from, raw),
      lost: () => current() && again()
    }).catch(() => null);
    if (!current()) {
      joined?.leave();

      return;
    }
    if (!joined) {
      again();

      return;
    }
    room = joined;
    failures = 0;
    greet();
  }

  void enter();

  function point(place: Whereabouts) {
    last = place;
    atOut.push(place);
  }

  const hide = () => last.cursor && point({ ...last, cursor: null });

  return {
    hide,
    edits(mine) {
      done = mine.done ?? done;
      editsOut.push(mine);
    },
    at(place) {
      if (JSON.stringify(place) === JSON.stringify(last)) {
        return;
      }
      point(place);
      still?.();
      still = after(STILL_MS, hide);
    },
    close() {
      closed = true;
      round++;
      retry?.();
      still?.();
      glide.stop();
      leaving.forEach((cancel) => cancel());
      editsOut.stop();
      atOut.stop();
      room?.leave();
    }
  };
}
