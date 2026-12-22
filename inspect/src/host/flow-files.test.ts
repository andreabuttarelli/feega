import { PICTURE_DATA } from './test-picture';
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FlowAudience, StepKind, type Flow } from './flow-record';
import { loadFlows, saveFlow } from './flow-files';

const PNG = PICTURE_DATA.replace('data:image/webp;base64,', '');
const flow = (): Flow => ({ name: 'Onboarding', slug: 'onboarding', start: '/', viewport: { w: 1280, h: 800 }, steps: [{ url: '/', kind: StepKind.Click, label: "Click 'Go'", src: null, box: null, image: 'onboarding/01.webp' }] });

let root = '';
const fresh = async () => (root = await mkdtemp(join(tmpdir(), 'flow-files-')));
afterEach(() => rm(root, { recursive: true, force: true }));

describe('saveFlow and loadFlows', () => {
  it('writes the json and the pictures where the team will find them in git', async () => {
    await fresh();

    await saveFlow(root, flow(), [{ path: 'onboarding/01.webp', data: `data:image/webp;base64,${PNG}` }]);

    expect(await readdir(join(root, '.feega/flows'))).toEqual(['onboarding', 'onboarding.json']);
    expect((await readFile(join(root, '.feega/flows/onboarding/01.webp'))).toString('base64')).toBe(PNG);
    expect(JSON.parse(await readFile(join(root, '.feega/flows/onboarding.json'), 'utf8')).name).toBe('Onboarding');
  });

  it('reads flows back with their pictures as data urls', async () => {
    await fresh();
    await saveFlow(root, flow(), [{ path: 'onboarding/01.webp', data: `data:image/webp;base64,${PNG}` }]);

    const [loaded] = await loadFlows(root);

    expect(loaded.flow).toEqual({ ...flow(), audience: FlowAudience.Human });
    expect(loaded.images).toEqual({ 'onboarding/01.webp': `data:image/webp;base64,${PNG}` });
  });

  it('skips a file that is not a flow and a flow whose picture is missing', async () => {
    await fresh();
    await mkdir(join(root, '.feega/flows'), { recursive: true });
    await writeFile(join(root, '.feega/flows/broken.json'), 'nope');
    await writeFile(join(root, '.feega/flows/notes.json'), '[]');
    await saveFlow(root, flow(), []);

    const [loaded] = await loadFlows(root);

    expect(loaded.flow.slug).toBe('onboarding');
    expect(loaded.images).toEqual({});
  });

  it('does not show a picture that is empty or not an image', async () => {
    await fresh();
    const two = flow();
    two.steps.push({ ...two.steps[0], image: 'onboarding/02.webp' }, { ...two.steps[0], image: 'onboarding/03.webp' });
    await saveFlow(root, two, [
      { path: 'onboarding/01.webp', data: `data:image/webp;base64,${PNG}` },
      { path: 'onboarding/02.webp', data: 'data:image/webp;base64,' },
      { path: 'onboarding/03.webp', data: `data:image/webp;base64,${Buffer.from('<html>').toString('base64')}` }
    ]);

    const [loaded] = await loadFlows(root);

    expect(Object.keys(loaded.images)).toEqual(['onboarding/01.webp']);
  });

  it('is empty when the project has no flows', async () => {
    await fresh();

    expect(await loadFlows(root)).toEqual([]);
  });

  it('refuses a step without a picture path', async () => {
    await fresh();
    const bare = flow();
    bare.steps[0].image = '';

    await expect(saveFlow(root, bare, [])).rejects.toThrow(/picture/i);
    expect(await loadFlows(root)).toEqual([]);
  });

  it('gives an older file without picture paths the path of each step', async () => {
    await fresh();
    await mkdir(join(root, '.feega/flows'), { recursive: true });
    const old = JSON.parse(JSON.stringify(flow()));
    delete old.steps[0].image;
    await writeFile(join(root, '.feega/flows/onboarding.json'), JSON.stringify(old));

    const [loaded] = await loadFlows(root);

    expect(loaded.flow.steps[0].image).toBe('onboarding/01.webp');
  });

  it('refuses a picture path that climbs out of the flows folder', async () => {
    await fresh();

    await expect(saveFlow(root, flow(), [{ path: '../../evil.webp', data: `data:image/webp;base64,${PNG}` }])).rejects.toThrow();
  });

  it('loads headless agent flows with zero viewport and empty image paths', async () => {
    await fresh();
    await mkdir(join(root, '.feega/flows'), { recursive: true });
    const agent = {
      name: 'Agent MCP',
      slug: 'agent-mcp',
      start: '/',
      viewport: { w: 0, h: 0 },
      audience: 'agent',
      steps: [{ url: '', kind: 'tool', label: "Call 'feega_selection'", src: null, endpoint: 'feega_selection', box: null, image: '' }]
    };
    await writeFile(join(root, '.feega/flows/agent-mcp.json'), JSON.stringify(agent));

    const loaded = await loadFlows(root);

    expect(loaded).toHaveLength(1);
    expect(loaded[0].flow.slug).toBe('agent-mcp');
    expect(loaded[0].flow.audience).toBe('agent');
    expect(loaded[0].images).toEqual({});
  });
});

describe('a notes.json left by an older version', () => {
  it('is not read as a flow and is never rewritten', async () => {
    await fresh();
    await mkdir(join(root, '.feega/flows'), { recursive: true });
    const theirs = '[{"id":"n1","x":1,"y":2,"w":240,"h":160,"text":"mine","tone":"orange"}]\n';
    await writeFile(join(root, '.feega/flows/notes.json'), theirs);

    expect(await loadFlows(root)).toEqual([]);
    expect(await readFile(join(root, '.feega/flows/notes.json'), 'utf8')).toBe(theirs);
  });
});
