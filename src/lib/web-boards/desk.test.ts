import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../../../packages/boards/src/model';
import { bytesOfText, shaOfBytes } from './blob-sha';
import { GAP_MS, IDLE_MS, Notice, Saving, openDesk, type Desk, type DeskPorts, type PeerEdits, type State } from './desk';
import { applyEdits, type Conflict, type Sheet } from './edits';
import { memoryKeeper, type Keeper } from './keeper';
import { Why, type Outcome } from './save-wire';
import { Editing, type OpenBoard, type SaveAsk } from './types';

const BOARD = 'launch';
const PICTURE = `data:image/png;base64,${btoa('picture')}`;
const sha = (text: string) => shaOfBytes(bytesOfText(text));
const kept = (ask: SaveAsk) => Object.fromEntries(Object.entries(ask.contents).map(([key, base64]) => [key, atob(base64)]));

function clock() {
  let now = 0;
  let timers: { at: number; run: () => void }[] = [];

  return {
    now: () => now,
    after(ms: number, run: () => void) {
      const timer = { at: now + ms, run };
      timers.push(timer);

      return () => void (timers = timers.filter((one) => one !== timer));
    },
    async pass(ms: number) {
      const end = now + ms;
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

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

function hub() {
  const texts = new Map<string, string>();
  const put = (text: string) => (texts.set(sha(text), text), sha(text));
  const item = (id: string, x: number) => ({ id, kind: ItemKind.Text, x, y: 0, w: 280, h: 60, author: null, source: `${id}.txt` });
  let sheet: Sheet = { title: 'Launch', items: [item('a', 0), item('b', 400)], versions: { a: put('one'), b: put('two') } };
  const asks: SaveAsk[] = [];
  let answer: 'ok' | 'lost' | Why = 'ok';

  return {
    asks,
    texts,
    set: (next: typeof answer) => (answer = next),
    sheet: () => sheet,
    write: (id: string, text: string) => (sheet = { ...sheet, versions: { ...sheet.versions, [id]: put(text) } }),
    textOf: (id: string) => texts.get(sheet.versions[id]),
    async push(ask: SaveAsk): Promise<Outcome> {
      asks.push(ask);
      if (answer !== 'ok' && answer !== 'lost') {
        return { ok: false, why: answer, item: null };
      }
      Object.entries(kept(ask)).forEach(([key, text]) => texts.set(key, text));
      const made: { sheet: Sheet; conflicts: Conflict[] } = applyEdits(sheet, ask.edits);
      sheet = made.sheet;
      if (answer === 'lost') {
        return { ok: false, why: Why.Later, item: null };
      }
      const news = sheet.items.filter((one) => one.kind !== ItemKind.Image && ask.have[one.id] !== sheet.versions[one.id]);

      return { ok: true, saved: { ...sheet, conflicts: made.conflicts, contents: Object.fromEntries(news.map((one) => [one.id, texts.get(sheet.versions[one.id])!])) } };
    },
    open: (): OpenBoard => ({
      project: { name: 'shop', edit: null },
      board: { id: BOARD, title: sheet.title, items: sheet.items.map((one) => ({ ...one, content: texts.get(sheet.versions[one.id]) ?? '' })) as Item[] },
      shots: {},
      tooLarge: [],
      editing: { how: Editing.Here, versions: sheet.versions, raw: {} }
    })
  };
}

function person(server: ReturnType<typeof hub>, time: ReturnType<typeof clock>, keeper: Keeper = memoryKeeper(), share?: (mine: PeerEdits) => void, over: Partial<OpenBoard> = {}) {
  const states: State[] = [];
  const notices: [Notice, string][] = [];
  const ports: DeskPorts = {
    push: server.push,
    read: async () => server.open(),
    sources: async () => ({}),
    picture: async () => PICTURE,
    urlOf: (item, version) => `/files/${item}?v=${version}`,
    keeper,
    key: 'u1/p1/launch/tab',
    now: time.now,
    after: time.after,
    changed: () => undefined,
    say: (state) => void states.push(state),
    tell: (notice, item) => void notices.push([notice, item]),
    share
  };
  const desk = openDesk({ ...server.open(), ...over }, ports);

  return { desk, states, notices, state: () => states.at(-1), text: (id: string) => desk.board().items.find((one) => one.id === id)?.content };
}

const write = (desk: Desk, id: string, content: string) => desk.ask({ op: 'update', board: BOARD, id, patch: { content } });
const move = (desk: Desk, id: string, x: number) => desk.ask({ op: 'place', board: BOARD, boxes: [{ id, x }] });
const add = (desk: Desk, id: string, content: string, kind = ItemKind.Text) => desk.ask({ op: 'add', board: BOARD, item: { id, kind, content, x: 0, y: 200, w: 100, h: 100, ext: kind === ItemKind.Image ? 'png' : undefined } });

describe('saving a board from the page', () => {
  it('saves a burst of moves once', async () => {
    const [server, time] = [hub(), clock()];
    const me = person(server, time);
    for (let x = 1; x <= 50; x++) {
      move(me.desk, 'a', x);
    }
    expect(me.state()?.saving).toBe(Saving.Waiting);
    await time.pass(IDLE_MS);

    expect(server.asks).toHaveLength(1);
    expect(server.sheet().items[0].x).toBe(50);
    expect(me.state()?.saving).toBe(Saving.Saved);
  });

  it('leaves room between two saves', async () => {
    const [server, time] = [hub(), clock()];
    const me = person(server, time);
    write(me.desk, 'a', 'first');
    await time.pass(IDLE_MS);
    write(me.desk, 'a', 'second');
    await time.pass(IDLE_MS);
    expect(server.asks).toHaveLength(1);
    await time.pass(GAP_MS);

    expect(server.textOf('a')).toBe('second');
    expect(server.sheet().items).toHaveLength(2);
  });

  it('keeps both when someone else changed the same text', async () => {
    const [server, time] = [hub(), clock()];
    const me = person(server, time);
    write(me.desk, 'a', 'mine');
    server.write('a', 'theirs');
    await time.pass(IDLE_MS);

    expect(me.desk.board().items.map((one) => one.content).sort()).toEqual(['mine', 'theirs', 'two']);
    expect(me.notices).toEqual([[Notice.KeptBoth, 'a']]);
  });

  it('sends the same save again when the answer was lost and keeps later typing', async () => {
    const [server, time] = [hub(), clock()];
    const me = person(server, time);
    write(me.desk, 'a', 'first');
    server.set('lost');
    await time.pass(IDLE_MS);
    expect(me.state()).toMatchObject({ saving: Saving.Waiting, why: Why.Later });
    write(me.desk, 'a', 'second');
    server.set('ok');
    await time.pass(60_000);
    await time.pass(GAP_MS);

    expect(server.asks[1]).toEqual(server.asks[0]);
    expect(server.textOf('a')).toBe('second');
    expect(server.sheet().items).toHaveLength(2);
  });

  it.each([Why.SignedOut, Why.InCloud])('keeps the edits while the save is refused: %s', async (why) => {
    const [server, time, keeper] = [hub(), clock(), memoryKeeper()];
    const me = person(server, time, keeper);
    server.set(why);
    write(me.desk, 'a', 'mine');
    await time.pass(IDLE_MS);

    expect(me.state()?.why).toBe(why);
    expect(await keeper.under('u1/p1/launch/')).toHaveLength(1);
    server.set('ok');
    await time.pass(60_000);
    expect(server.textOf('a')).toBe('mine');
    expect(await keeper.under('u1/p1/launch/')).toHaveLength(0);
  });

  it('stops asking when a save can never pass, until something changes', async () => {
    const [server, time] = [hub(), clock()];
    const me = person(server, time);
    server.set(Why.Refused);
    write(me.desk, 'a', 'mine');
    await time.pass(10 * 60_000);
    expect(server.asks).toHaveLength(1);
    server.set('ok');
    write(me.desk, 'a', 'better');
    await time.pass(GAP_MS);

    expect(server.textOf('a')).toBe('better');
  });

  it('gives back edits of a page that closed before they were saved', async () => {
    const [server, time, keeper] = [hub(), clock(), memoryKeeper()];
    const before = person(server, time, keeper);
    write(before.desk, 'a', 'mine');
    add(before.desk, 'text-new', 'fresh');
    add(before.desk, 'image-new', PICTURE, ItemKind.Image);
    before.desk.close();
    server.write('b', 'theirs');
    const [[, held]] = await keeper.under('u1/p1/launch/');
    const after = person(server, time);
    after.desk.putBack(held);
    await time.pass(IDLE_MS);

    expect(server.textOf('a')).toBe('mine');
    expect(server.textOf('b')).toBe('theirs');
    expect(server.textOf('text-new')).toBe('fresh');
    expect(server.sheet().items.map((one) => one.id)).toContain('image-new');
  });

  it('tells the others about a picture without sending the picture', async () => {
    const [server, time] = [hub(), clock()];
    const told: PeerEdits[] = [];
    const me = person(server, time, memoryKeeper(), (mine) => void told.push(mine));
    add(me.desk, 'image-new', PICTURE, ItemKind.Image);
    await time.pass(IDLE_MS);

    expect(told.length).toBeGreaterThan(0);
    expect(JSON.stringify(told)).toContain('image-new');
    expect(JSON.stringify(told)).not.toContain(PICTURE);
  });

  it('offers nothing back when the last save landed after all', async () => {
    const [server, time, keeper] = [hub(), clock(), memoryKeeper()];
    const before = person(server, time, keeper);
    write(before.desk, 'a', 'first');
    const [[, unsent]] = await keeper.under('u1/');
    expect(person(server, time).desk.adds(unsent)).toBe(true);
    server.set('lost');
    await time.pass(IDLE_MS);
    before.desk.close();
    server.set('ok');
    const [[, held]] = await keeper.under('u1/');

    expect(person(server, time).desk.adds(held)).toBe(false);
  });

  it('does not clash with its own save when the page closed before the answer', async () => {
    const [server, time, keeper] = [hub(), clock(), memoryKeeper()];
    const before = person(server, time, keeper);
    write(before.desk, 'a', 'first');
    server.set('lost');
    await time.pass(IDLE_MS);
    write(before.desk, 'a', 'second');
    before.desk.close();
    server.set('ok');
    const [[, held]] = await keeper.under('u1/');
    const after = person(server, time);
    after.desk.putBack(held);
    await time.pass(IDLE_MS);

    expect(server.sheet().items).toHaveLength(2);
    expect(server.textOf('a')).toBe('second');
  });

  it('fetches a picture before it is deleted, so undo can bring it back', async () => {
    const [server, time] = [hub(), clock()];
    const first = person(server, time);
    add(first.desk, 'image-1', PICTURE, ItemKind.Image);
    await time.pass(IDLE_MS);
    const me = person(server, time);
    const url = me.text('image-1')!;
    expect(url).toMatch(/^\/files\/image-1/);
    me.desk.ask({ op: 'remove', board: BOARD, ids: ['image-1'] });
    await time.pass(IDLE_MS);
    expect(server.sheet().items).toHaveLength(2);
    add(me.desk, 'image-1', url, ItemKind.Image);
    await time.pass(GAP_MS);

    expect(server.sheet().items).toHaveLength(3);
    expect(Object.values(server.asks.at(-1)!.contents)).toEqual([btoa('picture')]);
  });

  it('does not write or delete what it could not show', async () => {
    const [server, time] = [hub(), clock()];
    const me = person(server, time, memoryKeeper(), undefined, { tooLarge: ['a'] });
    write(me.desk, 'a', '');
    me.desk.ask({ op: 'remove', board: BOARD, ids: ['a'] });
    await time.pass(GAP_MS);

    expect(server.textOf('a')).toBe('one');
    expect(me.notices.map(([notice]) => notice)).toEqual([Notice.Fixed, Notice.Fixed]);
  });

  it('takes in what others saved without losing what is not saved yet', async () => {
    const [server, time] = [hub(), clock()];
    const me = person(server, time);
    move(me.desk, 'a', 90);
    server.write('b', 'theirs');
    await me.desk.reread();

    expect(me.text('b')).toBe('theirs');
    expect(me.desk.board().items[0].x).toBe(90);
    expect(me.state()?.saving).toBe(Saving.Waiting);
  });
});

function team() {
  const [server, time] = [hub(), clock()];
  const desks = new Map<string, Desk>();
  const cut = new Set<string>();
  const join = (name: string) => {
    const share = (mine: PeerEdits) => desks.forEach((desk, other) => other !== name && !cut.has(name) && !cut.has(other) && desk.heard(name, structuredClone(mine)));
    const made = person(server, time, memoryKeeper(), share);
    desks.forEach((desk, other) => made.desk.heard(other, structuredClone(desk.mine())));
    desks.set(name, made.desk);

    return made;
  };

  return { server, time, join, cut, leave: (name: string) => (desks.get(name)!.close(), desks.delete(name), desks.forEach((desk) => desk.left(name))) };
}

describe('editing a board together', () => {
  it('shows an edit to the others before it is saved, and saves it once', async () => {
    const { server, time, join } = team();
    const [ana, ben] = [join('ana'), join('ben')];
    write(ana.desk, 'a', 'hello');
    move(ana.desk, 'b', 700);

    expect(ben.text('a')).toBe('hello');
    expect(ben.desk.board().items[1].x).toBe(700);
    expect(ben.state()?.saving).toBe(Saving.Saved);
    await time.pass(GAP_MS);
    expect(server.asks).toHaveLength(1);
    expect(ben.text('a')).toBe('hello');
  });

  it('keeps showing the text it knows when the new one did not arrive', () => {
    const { join } = team();
    const ana = join('ana');
    const before = ana.text('a');
    write(ana.desk, 'a', 'hello');
    add(ana.desk, 'text-new', 'fresh');
    const late = team().join('cleo');
    late.desk.heard('ana', { ...ana.desk.mine(), texts: {} });

    expect(late.text('a')).toBe(before);
    expect(late.desk.board().items.map(({ id }) => id)).not.toContain('text-new');
  });

  it('gives someone who joins late what is not saved yet', () => {
    const { server, join } = team();
    const ana = join('ana');
    write(ana.desk, 'a', 'hello');
    add(ana.desk, 'text-new', 'fresh');

    expect(server.asks).toHaveLength(0);
    const cleo = join('cleo');
    expect(cleo.text('a')).toBe('hello');
    expect(cleo.text('text-new')).toBe('fresh');
  });

  it('keeps both when two people rewrite the same text at once, the same on every screen', async () => {
    const { server, time, join, cut } = team();
    const [ana, ben] = [join('ana'), join('ben')];
    cut.add('ben');
    write(ana.desk, 'a', 'from ana');
    write(ben.desk, 'a', 'from ben');
    cut.delete('ben');
    ana.desk.heard('ben', ben.desk.mine());
    ben.desk.heard('ana', ana.desk.mine());
    expect([ana.text('a'), ben.text('a')]).toEqual(['from ana', 'from ben']);
    await time.pass(3 * GAP_MS);
    await Promise.all([ana.desk.reread(), ben.desk.reread()]);

    const wanted = ['from ana', 'from ben', 'two'];
    expect([...server.sheet().items.map((one) => server.textOf(one.id))].sort()).toEqual(wanted);
    expect(ana.desk.board().items.map((one) => one.content).sort()).toEqual(wanted);
    expect(ben.desk.board()).toEqual(ana.desk.board());
  });

  it('lets one person carry on a text another has not saved yet', async () => {
    const { server, time, join } = team();
    const [ana, ben] = [join('ana'), join('ben')];
    write(ana.desk, 'a', 'hello');
    write(ben.desk, 'a', 'hello there');
    expect(ana.text('a')).toBe('hello there');
    await time.pass(3 * GAP_MS);

    expect(server.sheet().items).toHaveLength(2);
    expect(server.textOf('a')).toBe('hello there');
    expect([ana.state()?.saving, ben.state()?.saving]).toEqual([Saving.Saved, Saving.Saved]);
  });

  it('saves a change to something another person just added, after they saved it', async () => {
    const { server, time, join } = team();
    const [ana, ben] = [join('ana'), join('ben')];
    add(ana.desk, 'text-new', 'fresh');
    move(ben.desk, 'text-new', 333);
    await time.pass(3 * GAP_MS);

    expect(server.sheet().items.find((one) => one.id === 'text-new')?.x).toBe(333);
    expect(server.sheet().items).toHaveLength(3);
  });

  it('goes on saving alone when the connection drops, and catches up after', async () => {
    const { server, time, join, cut } = team();
    const [ana, ben] = [join('ana'), join('ben')];
    cut.add('ana');
    write(ana.desk, 'a', 'alone');
    await time.pass(IDLE_MS);
    expect(server.textOf('a')).toBe('alone');
    expect(ben.text('a')).toBe('one');
    cut.delete('ana');
    await ben.desk.reread();

    expect(ben.text('a')).toBe('alone');
  });

  it('forgets the unsaved edits of someone who left, and keeps the saved ones', async () => {
    const { time, join, leave } = team();
    const [ana, ben] = [join('ana'), join('ben')];
    write(ana.desk, 'a', 'saved');
    await time.pass(IDLE_MS);
    write(ana.desk, 'b', 'not saved');
    expect(ben.text('b')).toBe('not saved');
    leave('ana');
    await time.pass(GAP_MS);

    expect([ben.text('a'), ben.text('b')]).toEqual(['saved', 'two']);
  });
});
