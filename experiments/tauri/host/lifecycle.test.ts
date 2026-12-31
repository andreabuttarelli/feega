import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { lifecycle, lifelog, repoRecents } from './lifecycle';

const root = mkdtempSync(join(tmpdir(), 'feega-life-'));
const shop = join(root, 'shop');
mkdirSync(join(shop, '.git'), { recursive: true });
writeFileSync(join(shop, '.git', 'config'), '[remote "origin"]\n\turl = https://github.com/acme/shop.git\n');
afterAll(() => rmSync(root, { recursive: true, force: true }));

const heard = () => {
  const calls: string[] = [];
  const life = lifecycle({
    open: (dir) => void calls.push(`open ${dir}`),
    focus: () => void calls.push('focus'),
    say: (why) => void calls.push(`say ${why}`),
    recents: () => repoRecents([{ dir: shop, at: 1 }])
  });

  return { life, calls };
};

describe('links from outside', () => {
  it('opens the local folder of a repo link', async () => {
    const { life, calls } = heard();
    await life.link('feega://open?repo=acme/shop');
    expect(calls).toEqual(['focus', `open ${shop}`]);
  });

  it('says so when the repo is not on this computer', async () => {
    const { life, calls } = heard();
    await life.link('feega://open?repo=acme/other');
    expect(calls).toEqual(['focus', expect.stringContaining('say acme/other')]);
  });

  it('clones it instead when the home screen can', async () => {
    const cloned: string[] = [];
    await lifecycle({ open: () => undefined, focus: () => undefined, say: () => undefined, recents: async () => [], clone: (repo) => void cloned.push(repo) }).link('feega://open?repo=acme/other');

    expect(cloned).toEqual(['acme/other']);
  });

  it('opens the folder of a proposal link', async () => {
    const { life, calls } = heard();
    await life.link(`feega://proposal?${new URLSearchParams({ dir: shop, id: 'p-1' })}`);
    expect(calls).toEqual(['focus', `open ${shop}`]);
  });

  it('opens nothing for a proposal in a folder never opened here', async () => {
    const { life, calls } = heard();
    await life.link(`feega://proposal?${new URLSearchParams({ dir: join(root, 'evil'), id: 'p-1' })}`);
    expect(calls).toEqual(['focus', expect.stringContaining('say ')]);
  });

  it('ignores every link Electron would reject', async () => {
    const { life, calls } = heard();
    for (const url of ['https://open?repo=acme/shop', 'feega://open?repo=a/b/c', 'feega://proposal?dir=relative&id=1', `feega://proposal?dir=${shop}&id=../x`, 'feega://signin?state=nobody&access_token=a', 'feega://other', 'file:///etc', 'junk']) {
      await life.link(url);
    }
    expect(calls).toEqual([]);
  });
});

describe('a second launch', () => {
  it('opens the folder it was given', () => {
    const { life, calls } = heard();
    life.launched(['/Applications/Feega.app/Contents/MacOS/feega', '--flag', 'shop'], root);
    expect(calls).toEqual([`open ${shop}`]);
  });

  it('does not open the working directory or a missing path', () => {
    const { life, calls } = heard();
    life.launched(['/feega', join(root, 'gone'), join(shop, '.git', 'config')], shop);
    expect(calls).toEqual([]);
  });

  it('follows a link in the arguments', async () => {
    const { life, calls } = heard();
    life.launched(['/feega', 'feega://open?repo=acme/shop'], root);
    await expect.poll(() => calls).toEqual(['focus', `open ${shop}`]);
  });
});

describe('a crashing editor page', () => {
  it('is reloaded three times, then given up on', () => {
    const { life } = heard();
    expect([1, 2, 3, 4].map(() => life.crashed('project-1'))).toEqual(['again', 'again', 'again', 'give-up']);
    expect(life.crashed('project-2')).toBe('again');
  });
});

describe('the log', () => {
  it('writes one dated line per event in Electron’s file', () => {
    lifelog(root)('host-exit', { code: 9 });
    expect(readFileSync(join(root, 'diagnostics.log'), 'utf8')).toMatch(/^\d{4}-\S+Z host-exit \{"code":9\}\n$/);
  });
});
