import { describe, expect, it } from 'vitest';
import { designSystem, extrasFile } from '@feega/figma-components/fixtures';
import { cachedFigma } from './figma-cache';
import { composioFigma } from './composio-figma';
import { fakeComposio } from './fake-composio';
import { importComponents } from './figma-components';

const TEAM = 'org-1';
const KEY = 'AbC123xyz';
const MINUTE = 60_000;
const OUTLINE_DEPTH = 2;

const setup = (file: () => unknown, world: Partial<Parameters<typeof fakeComposio>[0]> = {}) => {
  const fake = fakeComposio(Object.assign(world, { images: world.images ?? { a1b2c3d4: 'http://figma.test/a.png' }, files: { [KEY]: file() } }));
  let clock = 0;
  const port = cachedFigma(composioFigma({ apiKey: 'k', fetcher: fake.fetcher }), { now: () => clock });

  return { fake, port, later: (ms: number) => (clock += ms) };
};

const tools = (fake: ReturnType<typeof fakeComposio>) => fake.calls.map((call) => call.tool);

describe('the reads of one components import', () => {
  it('lists the file shallowly, then reads only the chosen nodes with their paths', async () => {
    const { fake, port } = setup(designSystem);
    await importComponents(port, TEAM, KEY);

    expect(tools(fake)).toEqual(['FIGMA_GET_FILE_JSON', 'FIGMA_GET_FILE_NODES', 'FIGMA_GET_LOCAL_VARIABLES']);
    expect(fake.calls[0]!.arguments).toMatchObject({ file_key: KEY, depth: OUTLINE_DEPTH });
    expect(fake.calls[1]!.arguments).toMatchObject({ file_key: KEY, geometry: 'paths' });
  });

  it('asks for image links only when a chosen node has an image fill', async () => {
    const plain = setup(designSystem);
    await importComponents(plain.port, TEAM, KEY);
    const pictured = setup(extrasFile);
    await importComponents(pictured.port, TEAM, KEY);

    expect(tools(plain.fake)).not.toContain('FIGMA_GET_IMAGE_FILLS');
    expect(tools(pictured.fake)).toContain('FIGMA_GET_IMAGE_FILLS');
  });

  it('a second import of the same file inside the window reads nothing', async () => {
    const { fake, port } = setup(extrasFile);
    await importComponents(port, TEAM, KEY);
    const first = fake.calls.length;
    await importComponents(port, TEAM, KEY);

    expect(fake.calls.length).toBe(first);
  });

  it('reads again once the window has passed', async () => {
    const { fake, port, later } = setup(designSystem);
    await importComponents(port, TEAM, KEY);
    const first = fake.calls.length;
    later(11 * MINUTE);
    await importComponents(port, TEAM, KEY);

    expect(fake.calls.length).toBe(first * 2);
  });

  it('remembers that variables are refused, so the refusal is not asked twice', async () => {
    const { fake, port } = setup(designSystem, { variables: 'enterprise-only' });
    await importComponents(port, TEAM, KEY);
    await importComponents(port, TEAM, KEY);

    expect(tools(fake).filter((tool) => tool === 'FIGMA_GET_LOCAL_VARIABLES')).toHaveLength(1);
  });
});

describe('when Figma limits the reads', () => {
  it('says how long to wait', async () => {
    const { port } = setup(extrasFile, { limited: { tool: 'FIGMA_GET_FILE_JSON', after: 90 } });

    await expect(importComponents(port, TEAM, KEY)).rejects.toMatchObject({ status: 429, retryAfter: 90 });
  });

  it('keeps what was read, so the retry repeats only the limited read', async () => {
    const world = { limited: { tool: 'FIGMA_GET_IMAGE_FILLS', after: 30 } } as Partial<Parameters<typeof fakeComposio>[0]>;
    const { fake, port } = setup(extrasFile, world);

    await expect(importComponents(port, TEAM, KEY)).rejects.toMatchObject({ status: 429 });
    const before = fake.calls.length;
    delete world.limited;
    await importComponents(port, TEAM, KEY);

    expect(tools(fake).slice(before)).toEqual(['FIGMA_GET_IMAGE_FILLS']);
  });
});
