import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { n } from './test-paths';
import { portsServing, servesWorkspace } from './listener';

describe('servesWorkspace', () => {
  it('attacca solo a un server avviato dalla cartella del workspace', async () => {
    expect(await servesWorkspace(3000, n('/w/app'), async () => n('/w/app'))).toBe(true);
    expect(await servesWorkspace(3000, n('/w/app'), async () => n('/w/app/sub'))).toBe(true);
  });

  it('non attacca a un server di un altra app sulla stessa porta', async () => {
    expect(await servesWorkspace(3000, n('/w/app'), async () => n('/other/app'))).toBe(false);
    expect(await servesWorkspace(3000, n('/w/app'), async () => n('/w/app-two'))).toBe(false);
    expect(await servesWorkspace(3000, n('/w/app'), async () => null)).toBe(false);
  });
});

describe('portsServing', () => {
  const LISTEN = 'p101\nn127.0.0.1:5173\np101\nn[::1]:5173\np202\nn*:3000\np303\nn127.0.0.1:4000\n';
  const CWDS = `p101\nfcwd\nn${n('/w/app')}\np202\nfcwd\nn${n('/other')}\np303\nfcwd\nn${n('/w/app/web')}\n`;

  it('trova le porte di un server avviato dalla cartella dell app, su qualunque porta', async () => {
    const found = await portsServing(n('/w/app'), { listening: async () => LISTEN, cwds: async () => CWDS }, new Set());
    expect(found).toEqual([5173, 4000]);
  });

  it('salta i server avviati da Feega stesso', async () => {
    const found = await portsServing(n('/w/app'), { listening: async () => LISTEN, cwds: async () => CWDS }, new Set([101]));
    expect(found).toEqual([4000]);
  });

  it('salta le porte del processo stesso, come il secondo listener dell editor', async () => {
    const own = `p${process.pid}\nn127.0.0.1:5555\n`;
    const cwds = `p${process.pid}\nfcwd\nn${n('/w/app')}\n`;
    const found = await portsServing(n('/w/app'), { listening: async () => own, cwds: async () => cwds }, new Set());
    expect(found).toEqual([]);
  });
});

describe('un server di un altra app dentro il workspace', () => {
  const monorepo = () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'feega-own-')));
    const landing = join(root, 'landing');
    mkdirSync(join(root, 'scripts'));
    mkdirSync(landing);
    writeFileSync(join(root, 'package.json'), '{}');
    writeFileSync(join(landing, 'package.json'), '{}');
    return { root, landing, scripts: join(root, 'scripts') };
  };

  it('non e il server del workspace se parte da una sottocartella con un package.json proprio', async () => {
    const { root, landing } = monorepo();
    expect(await servesWorkspace(3000, root, async () => landing)).toBe(false);
  });

  it('non porta una porta di un altra app tra i server del workspace', async () => {
    const { root, landing } = monorepo();
    const lsof = { listening: async () => 'p1\nn127.0.0.1:4100\n', cwds: async () => `p1\nfcwd\nn${landing}\n` };
    expect(await portsServing(root, lsof, new Set())).toEqual([]);
  });

  it('resta il server del workspace se parte da una sottocartella senza package.json', async () => {
    const { root, scripts } = monorepo();
    expect(await servesWorkspace(3000, root, async () => scripts)).toBe(true);
  });

  it('con due tab aperte, ognuno vede solo il server della propria app', async () => {
    const { root, landing } = monorepo();
    const lsof = { listening: async () => 'p1\nn127.0.0.1:4100\np2\nn127.0.0.1:4200\n', cwds: async () => `p1\nfcwd\nn${root}\np2\nfcwd\nn${landing}\n` };
    expect(await portsServing(root, lsof, new Set())).toEqual([4100]);
    expect(await portsServing(landing, lsof, new Set())).toEqual([4200]);
  });
});
