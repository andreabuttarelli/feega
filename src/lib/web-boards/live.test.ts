import { describe, expect, it } from 'vitest';
import { AT_MS, GLIDE_MS, GONE_MS, REJOIN_MS, STILL_MS, openLive, type Join, type LivePerson, type MovedBox, type RoomEvents } from './live';
import { MAX_BOARD_MESSAGE_BYTES } from '../../../packages/share-protocol/src/board-room';
import type { PeerEdits } from './desk';
import { EditKind } from './edits';

const FRAME_MS = 16;
const SHA = 'a'.repeat(40);
const NONE: PeerEdits = { done: null, edits: { items: [] }, over: {}, texts: {} };
const typed: PeerEdits = { ...NONE, edits: { items: [{ kind: EditKind.Remove, id: 'note-1', content: SHA }] } };
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

function clock() {
  let now = 0;
  let timers: { at: number; run: () => void }[] = [];

  return {
    after(ms: number, run: () => void) {
      const timer = { at: now + ms, run };
      timers.push(timer);

      return () => void (timers = timers.filter((one) => one !== timer));
    },
    now: () => now,
    async pass(ms: number) {
      const end = now + ms;
      await settled();
      for (let next = timers.sort((a, b) => a.at - b.at)[0]; next && next.at <= end; next = timers.sort((a, b) => a.at - b.at)[0]) {
        timers = timers.filter((one) => one !== next);
        now = next.at;
        next.run();
        await settled();
      }
      now = end;
      await settled();
    }
  };
}

function channel() {
  const seats = new Map<string, { name: string; events: RoomEvents; canWrite: boolean }>();
  const sent: { by: string; message: unknown }[] = [];
  let isUp = true;
  let count = 0;
  const tellPeople = () => seats.forEach(({ events }, self) => events.people([...seats].map(([userId, { name }]) => ({ id: userId, name, role: 'editor', ...(name === seats.get(self)?.name && { isYou: true as const }) })), self));
  const pass = (by: string, message: unknown) => {
    if (!seats.get(by)?.canWrite) {
      return;
    }
    sent.push({ by, message });
    const copy = JSON.stringify(message);
    seats.forEach(({ events }, id) => id !== by && queueMicrotask(() => events.message(by, JSON.parse(copy))));
  };

  return {
    sent,
    pass,
    seatOf: (name: string) => [...seats].find(([, seat]) => seat.name === name)?.[0] ?? '',
    join:
      (name: string, mayWrite: boolean, thinksItMay = mayWrite): Join =>
      async (events) => {
        if (!isUp) {
          return null;
        }
        const id = `seat-${++count}`;
        seats.set(id, { name, events, canWrite: mayWrite });
        queueMicrotask(tellPeople);

        return { canWrite: () => thinksItMay, send: (message) => pass(id, message), leave: () => void (seats.delete(id) && tellPeople()) };
      },
    drop(name: string) {
      const [id, seat] = [...seats].find(([, one]) => one.name === name)!;
      seats.delete(id);
      tellPeople();
      seat.events.lost();
    },
    up: (next: boolean) => (isUp = next)
  };
}

function person(room: ReturnType<typeof channel>, time: ReturnType<typeof clock>, join: Join) {
  const heard: PeerEdits[] = [];
  const left: string[] = [];
  const reads: number[] = [];
  const moved: MovedBox[][] = [];
  let people: LivePerson[] = [];
  let mine = NONE;
  const live = openLive({ join, after: time.after, now: time.now, frame: (run) => time.after(FRAME_MS, run), desk: { reread: async () => void reads.push(time.now()), heard: (_, theirs) => void heard.push(theirs), left: (who) => void left.push(who), mine: () => mine }, moved: (boxes) => void moved.push(boxes), people: (now) => (people = now) });

  return { live, heard, left, moved, reads, people: () => people, type: () => ((mine = typed), live.edits(typed)) };
}

const at = (x: number, moving: MovedBox[] = []) => ({ cursor: { x, y: 0 }, selected: 'note-1', moving });

describe('people on one board', () => {
  it('shows a drag while it happens, about twenty times a second, and nothing while still', async () => {
    const [room, time] = [channel(), clock()];
    const ada = person(room, time, room.join('Ada', true));
    const bo = person(room, time, room.join('Bo', true));
    await time.pass(1_000);
    room.sent.length = 0;
    for (let step = 1; step <= 100; step++) {
      ada.live.at(at(step, [{ id: 'note-1', x: step, y: 0, w: 280, h: 60 }]));
      await time.pass(10);
    }

    expect(room.sent.length).toBeLessThanOrEqual(1_000 / AT_MS + 1);
    await time.pass(AT_MS + GLIDE_MS + FRAME_MS);
    expect(bo.moved.at(-1)).toEqual([{ id: 'note-1', x: 100, y: 0, w: 280, h: 60 }]);
    expect(bo.people()).toMatchObject([{ name: 'Ada', cursor: { x: 100, y: 0 }, selected: 'note-1' }]);

    room.sent.length = 0;
    ada.live.at(at(100, [{ id: 'note-1', x: 100, y: 0, w: 280, h: 60 }]));
    await time.pass(STILL_MS - 1_000);
    expect(room.sent).toEqual([]);
    await time.pass(60_000);
    expect(room.sent).toMatchObject([{ message: { cursor: null, selected: 'note-1' } }]);
    expect(bo.people()).toMatchObject([{ cursor: null }]);
  });

  it('fills the space between two points so a move looks smooth', async () => {
    const [room, time] = [channel(), clock()];
    const ada = person(room, time, room.join('Ada', true));
    const bo = person(room, time, room.join('Bo', true));
    await time.pass(1_000);
    ada.live.at(at(0));
    await time.pass(500);
    ada.live.at(at(90));
    await time.pass(GLIDE_MS / 2);
    const middle = bo.people()[0].cursor!.x;
    await time.pass(GLIDE_MS);

    expect(middle).toBeGreaterThan(20);
    expect(middle).toBeLessThan(80);
    expect(bo.people()[0].cursor!.x).toBe(90);
  });

  it('sends nothing while alone and tells where it is when someone arrives', async () => {
    const [room, time] = [channel(), clock()];
    const ada = person(room, time, room.join('Ada', true));
    await time.pass(1_000);
    ada.type();
    ada.live.at(at(7));
    await time.pass(5_000);
    expect(room.sent).toEqual([]);
    const bo = person(room, time, room.join('Bo', true));
    await time.pass(1_000);

    expect(bo.people()).toMatchObject([{ name: 'Ada', cursor: { x: 7 } }]);
    expect(bo.reads).toHaveLength(1);
  });

  it('takes the pointer away when the page is hidden', async () => {
    const [room, time] = [channel(), clock()];
    const ada = person(room, time, room.join('Ada', true));
    const bo = person(room, time, room.join('Bo', true));
    await time.pass(1_000);
    ada.live.at(at(7));
    await time.pass(1_000);
    ada.live.hide();
    await time.pass(1_000);

    expect(bo.people()).toMatchObject([{ cursor: null }]);
  });

  it('gives everyone a colour of their own and does not show your other window', async () => {
    const [room, time] = [channel(), clock()];
    const names = ['Ada', 'Bo', 'Cleo', 'Dan', 'Eva', 'Flo'];
    const [ada] = names.map((name) => person(room, time, room.join(name, true)));
    person(room, time, room.join('Ada', true));
    await time.pass(1_000);

    expect(ada.people().map((one) => one.name)).toEqual(names.slice(1));
    expect(new Set(ada.people().map((one) => one.colour)).size).toBe(5);
  });

  it('hands unsaved edits to someone who joins late, even when they can only look', async () => {
    const [room, time] = [channel(), clock()];
    const ada = person(room, time, room.join('Ada', true));
    await time.pass(1_000);
    ada.type();
    await time.pass(5_000);
    const viewer = person(room, time, room.join('Vic', false));
    await time.pass(1_000);

    expect(viewer.heard.at(-1)).toMatchObject(typed);
  });

  it('takes nothing from someone who can only look, whatever their page believes', async () => {
    const [room, time] = [channel(), clock()];
    const ada = person(room, time, room.join('Ada', true));
    const viewer = person(room, time, room.join('Vic', false, true));
    await time.pass(1_000);
    viewer.type();
    viewer.live.at(at(5, [{ id: 'note-1', x: 5, y: 0, w: 280, h: 60 }]));
    await time.pass(1_000);

    expect(ada.heard).toEqual([]);
    expect(ada.moved).toEqual([]);
    expect(ada.people()).toMatchObject([{ name: 'Vic', cursor: null }]);
  });

  it('never sends more than the room takes, and points to the saved board instead', async () => {
    const [room, time] = [channel(), clock()];
    const ada = person(room, time, room.join('Ada', true));
    const bo = person(room, time, room.join('Bo', true));
    await time.pass(1_000);
    const long = { ...typed, texts: { [SHA]: 'è'.repeat(50_000) } };
    const many = { items: Array.from({ length: 390 }, (_, n) => ({ kind: EditKind.Remove as const, id: `note-with-a-rather-long-name-indeed-to-fill-the-space-of-one-message-${n}`, content: SHA })) };
    ada.live.edits(long);
    await time.pass(1_000);
    expect(bo.heard.at(-1)).toMatchObject({ ...typed, texts: {} });
    const reads = bo.reads.length;
    ada.live.edits({ ...NONE, done: many, edits: many });
    await time.pass(1_000);

    expect(bo.reads).toHaveLength(reads + 1);
    room.sent.forEach(({ message }) => expect(new TextEncoder().encode(JSON.stringify({ kind: 'say', message })).length).toBeLessThanOrEqual(MAX_BOARD_MESSAGE_BYTES));
  });

  it('ignores a message it cannot read', async () => {
    const [room, time] = [channel(), clock()];
    const ada = person(room, time, room.join('Ada', true));
    person(room, time, room.join('Bo', true));
    await time.pass(1_000);
    const bo = room.seatOf('Bo');
    [null, 'x', { kind: 'at', cursor: { x: 'far' } }, { kind: 'at', cursor: null, selected: null, moving: [{ id: '../a', x: 0, y: 0, w: 1, h: 1 }] }, { kind: 'edits', done: null, edits: { items: [{ kind: 'add' }] }, over: {}, texts: {} }].forEach((bad) => room.pass(bo, bad));
    await settled();

    expect(ada.heard).toEqual([]);
    expect(ada.moved).toEqual([]);
  });

  it('comes back by itself after the connection drops and tells its edits again', async () => {
    const [room, time] = [channel(), clock()];
    const ada = person(room, time, room.join('Ada', true));
    const bo = person(room, time, room.join('Bo', true));
    await time.pass(1_000);
    room.up(false);
    room.drop('Ada');
    ada.type();
    await time.pass(REJOIN_MS[0]);
    expect(bo.people()).toEqual([]);
    room.up(true);
    await time.pass(REJOIN_MS[1] + 1_000);

    expect(bo.heard.at(-1)).toMatchObject(typed);
    expect(bo.people()).toMatchObject([{ name: 'Ada' }]);
    expect(ada.people()).toMatchObject([{ name: 'Bo' }]);
    expect(ada.left).toEqual([]);
  });

  it('forgets the others when the connection stays away', async () => {
    const [room, time] = [channel(), clock()];
    const ada = person(room, time, room.join('Ada', true));
    person(room, time, room.join('Bo', true));
    await time.pass(1_000);
    room.up(false);
    room.drop('Ada');
    await time.pass(GONE_MS);

    expect(ada.left).toHaveLength(1);
    expect(ada.people()).toEqual([]);
  });
});
