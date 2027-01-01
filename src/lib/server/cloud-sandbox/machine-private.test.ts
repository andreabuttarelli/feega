import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CHATS_FILE, PRIVATE_FILE, PRIVATE_LIST, unpackPrivate } from './bootstrap';
import { carriedAll, carriedProbe, holdsPrivate, privateOf, type Private } from './machine-private';
import { Fetched, realBox, type RealBox } from './testing/real-box';

const CHAT = '.feega/chats/ada/today.json';
const PICTURE = '.feega/attachments/a b.png';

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
    old.write(PICTURE, 'png');
    old.write('.env.local', 'KEY=mine\n');

    const fresh = await rebuiltWith((await privateOf(old.run))!);

    expect(readFileSync(join(fresh.app, CHAT), 'utf8')).toBe('{"said":"hello"}');
    expect(readFileSync(join(fresh.app, PICTURE), 'utf8')).toBe('png');
    expect(readFileSync(join(fresh.app, '.env.local'), 'utf8')).toBe('KEY=mine\n');
    expect(existsSync(join(fresh.app, 'index.html'))).toBe(false);
    expect(existsSync(join(fresh.app, '.env'))).toBe(false);
    expect(await arrived(fresh)).toBe(true);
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
});
