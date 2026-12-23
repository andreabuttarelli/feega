import { describe, expect, it } from 'vitest';
import { extrasFile, messyFile } from '@feega/figma-components/fixtures';
import { composioFigma } from './composio-figma';
import { fakeComposio } from './fake-composio';
import { importComponents } from './figma-components';
import { FigmaPortError } from './port';

const TEAM = 'org-1';
const KEY = 'AbC123xyz';
const IMAGE_URL = 'http://figma.test/img/a1b2c3d4.png';

const portOf = (over: Partial<Parameters<typeof fakeComposio>[0]> = {}) => composioFigma({ apiKey: 'k', fetcher: fakeComposio({ images: { a1b2c3d4: IMAGE_URL }, ...over, files: { [KEY]: extrasFile() } }).fetcher });

describe('importComponents', () => {
  it('reads the file, the variable names and the image links through the team connection', async () => {
    const out = await importComponents(portOf(), TEAM, KEY);

    expect((out.file as { document: { name: string } }).document.name).toBe('Document');
    expect(out.images).toEqual({ a1b2c3d4: IMAGE_URL });
    expect(out.variables).toEqual({ v1: 'color/surface' });
  });

  it('asks for vector paths, so icons are not lost', async () => {
    const fake = fakeComposio({ files: { [KEY]: messyFile() } });
    await importComponents(composioFigma({ apiKey: 'k', fetcher: fake.fetcher }), TEAM, KEY);

    expect(fake.calls).toContainEqual({ tool: 'FIGMA_GET_FILE_JSON', arguments: { file_key: KEY, response_detail: 'full', geometry: 'paths' } });
  });

  it('a plan without Variables still imports, with no variable names', async () => {
    const out = await importComponents(portOf({ variables: 'enterprise-only' }), TEAM, KEY);

    expect(out.variables).toEqual({});
  });

  it('a file whose images cannot be listed still imports, and says so', async () => {
    const out = await importComponents(portOf({ images: 'unreadable' }), TEAM, KEY);

    expect(out.images).toEqual({});
    expect(out.imagesUnreadable).toBe(true);
  });

  it('a team without a connection is refused as not connected', async () => {
    await expect(importComponents(portOf({ connected: false }), TEAM, KEY)).rejects.toMatchObject({ status: 409 });
  });

  it('an unknown file is a 404, not a crash', async () => {
    await expect(importComponents(portOf(), TEAM, 'Missing999')).rejects.toBeInstanceOf(FigmaPortError);
  });
});
