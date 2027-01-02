import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CHATS_FILE, PRIVATE_FILE, PRIVATE_LIST, unpackPrivate } from './bootstrap';
import { carriedAll, carriedProbe, holdsPrivate, privateOf, type Private } from './machine-private';
import { pathsOf, placeOf } from './places';
import { Fetched, realBox, type RealBox } from './testing/real-box';

const CHAT = '.feega/chats/ada/today.json';
const PICTURE = '.feega/attachments/a b.png';
const NEIGHBOUR = '44444444-4444-4444-8444-444444444444';

const boxes: RealBox[] = [];

afterEach(() => boxes.splice(0).forEach((box) => box.discard()));

const boxOf = (fetched = Fetched.Whole): RealBox => {
  const box = realBox(fetched);
  boxes.push(box);

  return box;
};

const oldMachine = (): RealBox => {
  const box = boxOf();
  box.write('index.html', 'site\n');
  box.write('.env', 'FROM=example\n');
  box.markBaseline();

  return box;
};

const at = (box: RealBox, path: string): string => join(box.app, '..', path.replace('/vercel/', ''));

const putAt = (box: RealBox, path: string, content: string | Uint8Array): void => {
  const target = at(box, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
};

async function rebuiltWith(kept: Private): Promise<RealBox> {
  const box = boxOf();
  kept.bytes && writeFileSync(at(box, PRIVATE_FILE), kept.bytes);
  writeFileSync(at(box, PRIVATE_LIST), kept.list);
  await box.run(unpackPrivate());

  return box;
}

const arrived = async (box: RealBox): Promise<boolean> => carriedAll(await box.run(carriedProbe()));

describe('what only the machine holds, on a rebuild', () => {
  it('goes to the new machine: chats, attachments and the keys a person wrote', async () => {
    const old = oldMachine();
    old.write(CHAT, '{"said":"hello"}');
    old.write('.feega/chats/index.json', '{"one":{"author":"ada"}}');
    old.write(PICTURE, 'png');
    old.write('.env.local', 'KEY=mine\n');

    const fresh = await rebuiltWith((await privateOf(old.run))!);

    expect(readFileSync(join(fresh.app, CHAT), 'utf8')).toBe('{"said":"hello"}');
    expect(readFileSync(join(fresh.app, '.feega/chats/index.json'), 'utf8')).toBe('{"one":{"author":"ada"}}');
    expect(readFileSync(join(fresh.app, PICTURE), 'utf8')).toBe('png');
    expect(readFileSync(join(fresh.app, '.env.local'), 'utf8')).toBe('KEY=mine\n');
    expect(existsSync(join(fresh.app, 'index.html'))).toBe(false);
    expect(existsSync(join(fresh.app, '.env'))).toBe(false);
    expect(await arrived(fresh)).toBe(true);
  });

  it('carries chat files kept in the home folder to the new machine', async () => {
    const old = oldMachine();
    const key = '0123456789abcdef';
    putAt(old, '/vercel/.cache/feega/' + key + '/state.json', JSON.stringify({ 'feegaInspect.aiChats': [{ id: 'c1', agent: 'claude', title: '', createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [] }] }));
    putAt(old, '/vercel/.feega/attachments/' + key + '/c1/brief.pdf', 'pdf');
    putAt(old, '/vercel/.feega/artifacts/' + key + '/shots/made.png', 'png');
    const kept = (await privateOf(old.run))!;

    const fresh = boxOf(Fetched.Nothing);
    writeFileSync(at(fresh, PRIVATE_LIST), kept.list);
    writeFileSync(at(fresh, CHATS_FILE), kept.chats!);
    await fresh.run(unpackPrivate());

    expect(readFileSync(at(fresh, '/vercel/.feega/attachments/' + key + '/c1/brief.pdf'), 'utf8')).toBe('pdf');
    expect(readFileSync(at(fresh, '/vercel/.feega/artifacts/' + key + '/shots/made.png'), 'utf8')).toBe('png');
  });

  it('counts as arrived when there was nothing to carry', async () => {
    expect(await arrived(await rebuiltWith((await privateOf(oldMachine().run))!))).toBe(true);
    expect((await privateOf(boxOf(Fetched.Nothing).run))!.bytes).toBeNull();
  });

  it('keeps what waits for a project nobody reopened, on a sleep and on a second rebuild', async () => {
    const old = oldMachine();
    old.write('.env.local', 'KEY=mine\n');
    const kept = (await privateOf(old.run))!;
    const waiting = boxOf(Fetched.Nothing);
    writeFileSync(at(waiting, PRIVATE_FILE), kept.bytes!);
    writeFileSync(at(waiting, CHATS_FILE), '{"a":1}');
    writeFileSync(at(waiting, PRIVATE_LIST), kept.list);

    expect(await holdsPrivate(waiting.run)).toBe(true);
    const again = (await privateOf(waiting.run))!;

    expect(again.list).toBe(kept.list);
    expect(Buffer.from(again.bytes!).equals(Buffer.from(kept.bytes!))).toBe(true);
    expect(again.chats).toBe('{"a":1}');
    expect(existsSync(at(waiting, PRIVATE_FILE))).toBe(true);
    expect(existsSync(at(waiting, CHATS_FILE))).toBe(true);
  });

  it('does not count as arrived after half a copy, or when nobody read the old machine', async () => {
    const old = oldMachine();
    old.write(CHAT, 'x'.repeat(5000));
    const kept = (await privateOf(old.run))!;

    expect(await arrived(await rebuiltWith({ ...kept, bytes: kept.bytes!.slice(0, 40) }))).toBe(false);
    expect(await arrived(boxOf())).toBe(false);
  });

  it('still counts when the chat went on after the move', async () => {
    const old = oldMachine();
    old.write(CHAT, 'one');
    const fresh = await rebuiltWith((await privateOf(old.run))!);
    fresh.write(CHAT, 'one and two');

    expect(await arrived(fresh)).toBe(true);
  });

  it('counts a waiting neighbour as carried only when its archive holds every listed path and chats are there', async () => {
    const old = oldMachine();
    old.write(CHAT, '{"said":"hello"}');
    old.write(PICTURE, 'png');
    old.write('.env.local', 'KEY=mine\n');
    const kept = (await privateOf(old.run))!;
    const place = placeOf(NEIGHBOUR, 4702);
    const p = pathsOf(place);
    const arrivedAt = async (box: RealBox) => carriedAll(await box.run(carriedProbe(place)));
    const waiting = (): RealBox => {
      const box = boxOf(Fetched.Nothing);
      putAt(box, p.private, kept.bytes!);
      putAt(box, p.privateList, kept.list);
      putAt(box, p.chats, '{"a":1}');

      return box;
    };

    expect(await arrivedAt(waiting())).toBe(true);

    const noArchive = boxOf(Fetched.Nothing);
    putAt(noArchive, p.privateList, kept.list);
    putAt(noArchive, p.chats, '{"a":1}');
    expect(await arrivedAt(noArchive)).toBe(false);

    const unreadable = waiting();
    putAt(unreadable, p.private, 'not a tar');
    expect(await arrivedAt(unreadable)).toBe(false);

    const partial = boxOf();
    partial.write(CHAT, '{"said":"hello"}');
    const lacking = waiting();
    putAt(lacking, p.private, (await privateOf(partial.run))!.bytes!);
    expect(await arrivedAt(lacking)).toBe(false);

    const noChats = boxOf(Fetched.Nothing);
    putAt(noChats, p.private, kept.bytes!);
    putAt(noChats, p.privateList, kept.list);
    expect(await arrivedAt(noChats)).toBe(false);
  });

  it('does not count a waiting neighbour as carried when its chats are missing, even without private files', async () => {
    const place = placeOf(NEIGHBOUR, 4702);
    const p = pathsOf(place);
    const box = boxOf(Fetched.Nothing);
    putAt(box, p.privateList, '');
    expect(carriedAll(await box.run(carriedProbe(place)))).toBe(false);

    putAt(box, p.chats, '{}');
    expect(carriedAll(await box.run(carriedProbe(place)))).toBe(true);
  });
});
