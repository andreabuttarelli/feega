import { mkdirSync, mkdtempSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { answer, type Ask } from './files';
import { ItemKind } from './model';

let root = '';

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pictures-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { react: '19' } }));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/Card.tsx'), 'export const Card = () => null;');
  await ok({ op: 'create', title: 'Home' });
  await ok({ op: 'add', board: 'home', item: { kind: ItemKind.Component, id: 'card', content: JSON.stringify({ file: 'src/Card.tsx', export: 'Card', variants: [{ name: 'Default', props: {} }] }) } });
});

const ok = async (ask: Ask) => {
  const reply = await answer(root, ask);
  if (!reply.ok) {
    throw new Error(reply.reason);
  }

  return reply;
};

const webp = (text: string) => `data:image/webp;base64,${Buffer.from(text).toString('base64')}`;

const shotOf = async () => (await ok({ op: 'pictures', board: 'home' })).shots!.card;

const save = async (text: string, stamp?: string) => ok({ op: 'picture', board: 'home', id: 'card', stamp: stamp ?? (await shotOf()).stamp, webp: webp(text) });

const saved = () => readdirSync(join(root, '.feega/boards/home/pictures'));

describe('saving a board picture', () => {
  it('keeps one picture for what the item is drawn from', async () => {
    await save('one');
    const [file] = saved();
    const written = statSync(join(root, '.feega/boards/home/pictures', file)).mtimeMs;
    await save('two');

    expect(saved()).toEqual([file]);
    expect(statSync(join(root, '.feega/boards/home/pictures', file)).mtimeMs).toBe(written);
    expect(await shotOf()).toMatchObject({ picture: webp('one'), older: false });
  });

  it('calls the picture older once the component file changes, then replaces it', async () => {
    await save('one');
    writeFileSync(join(root, 'src/Card.tsx'), 'export const Card = () => <b />;');

    expect(await shotOf()).toMatchObject({ picture: webp('one'), older: true });
    await save('two');
    expect(await shotOf()).toMatchObject({ picture: webp('two'), older: false });
    expect(saved()).toHaveLength(1);
  });

  it('refuses a picture drawn from something that is gone', async () => {
    const { stamp } = await shotOf();
    await ok({ op: 'place', board: 'home', boxes: [{ id: 'card', w: 900 }] });
    await save('late', stamp);

    expect((await shotOf()).picture).toBeNull();
  });

  it('takes the picture along when the item is deleted', async () => {
    await save('one');
    await ok({ op: 'remove', board: 'home', ids: ['card'] });

    expect(saved()).toEqual([]);
  });
});
