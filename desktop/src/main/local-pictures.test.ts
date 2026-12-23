import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { saveLocalPicture } from '../../../inspect/src/host/local-picture';
import { HomeAction, type HomeRow } from '../../../packages/home-ui/src/host';
import { withLocalPictures } from './local-pictures';

let home: string;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'feega-pic-'));
});

afterEach(() => rm(home, { recursive: true, force: true }));

const row = (over: Partial<HomeRow>): HomeRow => ({ name: 'shop', dir: '/code/shop', at: 1, projectId: null, action: HomeAction.OpenLocal, browserUrl: null, cloneUrl: null, lines: [], active: false, ...over });

describe('withLocalPictures', () => {
  it('gives a local project the picture saved on this computer', async () => {
    await saveLocalPicture('/code/shop', { data: Buffer.from('abc').toString('base64'), mime: 'image/webp', kind: 'page', hash: 'h' }, home);

    const [shown] = withLocalPictures([row({})], home);

    expect(shown.picture?.url).toBe(`data:image/webp;base64,${Buffer.from('abc').toString('base64')}`);
  });

  it('leaves a project without a saved picture as it is', async () => {
    const [shown] = withLocalPictures([row({})], home);

    expect(shown.picture).toBeUndefined();
  });

  it('leaves a project in a team on its team picture', async () => {
    await saveLocalPicture('/code/shop', { data: 'YWJj', mime: 'image/webp', kind: 'page', hash: 'h' }, home);

    const [shown] = withLocalPictures([row({ projectId: 'p1' })], home);

    expect(shown.picture).toBeUndefined();
  });
});
