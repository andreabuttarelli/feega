import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Role, Setting } from '../../../src/lib/onboarding/profile';
import { emptyProfileFile, fileProfileStore, profilePath } from './profile-store';

const dir = () => mkdtempSync(join(tmpdir(), 'feega-profile-'));

describe('fileProfileStore', () => {
  it('starts empty when there is no file', async () => {
    expect(await fileProfileStore(join(dir(), 'profile.json')).read()).toEqual(emptyProfileFile());
  });

  it('writes the answers where the next launch finds them', async () => {
    const path = join(dir(), 'nested', 'profile.json');
    const answers = { role: Role.Designer, setting: Setting.Agency, teamSize: null, foundVia: null };

    await fileProfileStore(path).write({ ...emptyProfileFile(), answers, asks: 1, askedAt: 5 });

    expect(await fileProfileStore(path).read()).toEqual({ answers, asks: 1, askedAt: 5, synced: false });
  });

  it('starts empty when the file is damaged or holds answers off the list', async () => {
    const path = join(dir(), 'profile.json');

    writeFileSync(path, '{nope');
    expect(await fileProfileStore(path).read()).toEqual(emptyProfileFile());

    writeFileSync(path, JSON.stringify({ answers: { role: 'astronaut', setting: 'personal' }, asks: 'many' }));
    expect(await fileProfileStore(path).read()).toEqual(emptyProfileFile());
  });

  it('lives in the feega folder of the home directory', () => {
    expect(profilePath('/home/ada')).toBe(join('/home/ada', '.feega', 'profile.json'));
  });

  it('keeps nothing but the answers and the asking state', async () => {
    const path = join(dir(), 'profile.json');

    await fileProfileStore(path).write({ ...emptyProfileFile(), asks: 2 });

    expect(Object.keys(JSON.parse(readFileSync(path, 'utf8'))).sort()).toEqual(['answers', 'asks', 'askedAt', 'synced'].sort());
  });
});
