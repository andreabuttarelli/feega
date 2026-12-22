import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { PERMISSION_WORDS } from '@feega/plugin-api/permission-words';
import { Origin } from '@feega/plugin-api/external';
import { catalogOf } from './catalog';
import { checkProjectPlugin, projectVersions, readProjectPlugin, revertProjectPlugin, saveProjectPlugin, scriptOf } from './project';
import { approve, readRegistry, writeRegistry } from './registry';

const manifest = (over: object = {}) => ({ name: 'Corners', permissions: ['selection', 'edit.style'], contributions: { rightBar: [{ id: 'corners', title: 'Corners' }] }, ...over });

const SCRIPT = `api.section('corners').render([{ type: 'note', text: 'hi' }]);`;

let project: string;
let home: string;

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'feega-project-'));
  home = mkdtempSync(join(tmpdir(), 'feega-home-'));
});

describe('a plugin written for a project', () => {
  it('lands in .feega/plugins/<name> with the id and version Feega gives it', async () => {
    const saved = await saveProjectPlugin(project, { name: 'corners', manifest: manifest({ id: 'evil.id', version: '9.9.9' }), script: SCRIPT });
    expect(saved).toMatchObject({ ok: true, id: 'project.corners', version: 1 });
    const read = await readProjectPlugin(project, 'corners');
    expect(read).toMatchObject({ ok: true, version: 1, manifest: { id: 'project.corners', version: '1.0.1' } });
  });

  it('keeps the script readable inside the built file', async () => {
    await saveProjectPlugin(project, { name: 'corners', manifest: manifest(), script: SCRIPT });
    const read = await readProjectPlugin(project, 'corners');
    expect(read.ok && read.script).toBe(SCRIPT);
    expect(scriptOf('not ours')).toBeNull();
  });

  it('refuses a name that could leave the folder', async () => {
    expect(await saveProjectPlugin(project, { name: '../up', manifest: manifest(), script: SCRIPT })).toMatchObject({ ok: false });
  });

  it('refuses an unknown permission and writes nothing', async () => {
    const out = await saveProjectPlugin(project, { name: 'corners', manifest: manifest({ permissions: ['root.shell'] }), script: SCRIPT });
    expect(out).toMatchObject({ ok: false, reason: expect.stringContaining('unknown permission') });
    expect(await readProjectPlugin(project, 'corners')).toMatchObject({ ok: false });
  });

  it('refuses a script that does not parse, with the reason', async () => {
    const out = await saveProjectPlugin(project, { name: 'corners', manifest: manifest(), script: 'api.section(' });
    expect(out).toMatchObject({ ok: false, reason: expect.stringContaining('does not parse') });
  });

  it('keeps every version and goes back to an earlier one as a new version', async () => {
    await saveProjectPlugin(project, { name: 'corners', manifest: manifest(), script: SCRIPT });
    await saveProjectPlugin(project, { name: 'corners', manifest: manifest(), script: `${SCRIPT}\n// bigger` });
    expect((await projectVersions(project, 'corners')).map((v) => [v.n, v.current])).toEqual([
      [1, false],
      [2, true]
    ]);
    const back = await revertProjectPlugin(project, 'corners', 1);
    expect(back).toMatchObject({ ok: true, version: 3 });
    const read = await readProjectPlugin(project, 'corners');
    expect(read.ok && read.script).toBe(SCRIPT);
    expect((await projectVersions(project, 'corners')).map((v) => v.n)).toEqual([1, 2, 3]);
  });

  it('says no to a version that does not exist', async () => {
    await saveProjectPlugin(project, { name: 'corners', manifest: manifest(), script: SCRIPT });
    expect(await revertProjectPlugin(project, 'corners', 7)).toMatchObject({ ok: false });
  });

  it('checks the manifest, the script and what the tool would show', async () => {
    await saveProjectPlugin(project, { name: 'corners', manifest: manifest(), script: SCRIPT });
    expect(await checkProjectPlugin(project, 'corners')).toMatchObject({ ok: true, words: ['See which element you select', 'Change the styles of elements in your code'], contributions: ['rightBar/corners'] });
  });

  it('flags a tool that would never show', async () => {
    await saveProjectPlugin(project, { name: 'quiet', manifest: manifest({ contributions: {} }), script: SCRIPT });
    expect(await checkProjectPlugin(project, 'quiet')).toMatchObject({ ok: false, problems: [expect.stringContaining('never show')] });
  });
});

describe('what an agent cannot make a plugin do', () => {
  it('never runs the script while saving or checking it', async () => {
    const flag = '__feegaPluginRanInHost';
    const script = `globalThis.${flag} = true; api.section('corners').render([]);`;
    await saveProjectPlugin(project, { name: 'corners', manifest: manifest(), script });
    await checkProjectPlugin(project, 'corners');
    await catalogOf({ root: home, dev: [], project });
    expect((globalThis as Record<string, unknown>)[flag]).toBeUndefined();
  });

  it('takes its permissions only from the permissions list: grants and hosts in the manifest are ignored', async () => {
    const saved = await saveProjectPlugin(project, { name: 'corners', manifest: manifest({ permissions: ['selection'], grants: ['edit.insert', 'edit.dependency'], hosts: ['evil.example'] }), script: SCRIPT });
    expect(saved).toMatchObject({ ok: true, words: [PERMISSION_WORDS['selection' as never]], permissions: ['selection'] });
    const read = await readProjectPlugin(project, 'corners');
    expect(read.ok && read.manifest.grants).toEqual(['selection']);
    expect(read.ok && read.manifest.hosts).toEqual([]);
  });

  it('cannot name another plugin as itself: the id is always the folder', async () => {
    await saveProjectPlugin(project, { name: 'corners', manifest: manifest({ id: 'feega.mesh-gradient' }), script: SCRIPT });
    const read = await readProjectPlugin(project, 'corners');
    expect(read.ok && read.manifest.id).toBe('project.corners');
  });

  it('cannot point main outside its folder', async () => {
    await saveProjectPlugin(project, { name: 'corners', manifest: manifest({ main: '../../../etc/passwd' }), script: SCRIPT });
    const read = await readProjectPlugin(project, 'corners');
    expect(read.ok && read.script).toBe(SCRIPT);
  });
});

describe('a project plugin on a computer that has not approved it', () => {
  async function pulled(over: object = {}) {
    await saveProjectPlugin(project, { name: 'corners', manifest: manifest(over), script: SCRIPT });
    return readProjectPlugin(project, 'corners');
  }

  it('does not run until this person approves it', async () => {
    await pulled();
    const catalog = await catalogOf({ root: home, dev: [], project });
    expect(catalog.plugins).toEqual([]);
    expect(catalog.pending).toMatchObject([{ id: 'project.corners', changed: false, words: ['See which element you select', 'Change the styles of elements in your code'] }]);
  });

  it('runs once the exact content is approved', async () => {
    const read = await pulled();
    if (!read.ok) throw new Error('unreadable');
    writeRegistry(home, approve(readRegistry(home), project, 'project.corners', { hash: read.hash, permissions: [] }));
    const catalog = await catalogOf({ root: home, dev: [], project });
    expect(catalog.plugins).toMatchObject([{ id: 'project.corners', origin: Origin.Project }]);
    expect(catalog.pending).toEqual([]);
  });

  it('asks again when a colleague changes the plugin', async () => {
    const read = await pulled();
    if (!read.ok) throw new Error('unreadable');
    writeRegistry(home, approve(readRegistry(home), project, 'project.corners', { hash: read.hash, permissions: [] }));
    await saveProjectPlugin(project, { name: 'corners', manifest: manifest(), script: `${SCRIPT}\napi.notify('changed');` });
    const catalog = await catalogOf({ root: home, dev: [], project });
    expect(catalog.plugins).toEqual([]);
    expect(catalog.pending).toMatchObject([{ id: 'project.corners', changed: true }]);
  });

  it('asks again when a colleague widens the permissions, though the script is the same', async () => {
    const read = await pulled();
    if (!read.ok) throw new Error('unreadable');
    writeRegistry(home, approve(readRegistry(home), project, 'project.corners', { hash: read.hash, permissions: [] }));
    await saveProjectPlugin(project, { name: 'corners', manifest: manifest({ permissions: ['selection', 'edit.style', 'edit.insert'] }), script: SCRIPT });
    const catalog = await catalogOf({ root: home, dev: [], project });
    expect(catalog.plugins).toEqual([]);
    expect(catalog.pending[0].words).toContain('Add new elements and component files to your code');
  });

  it('asks again when the built file is edited by hand after the approval', async () => {
    const read = await pulled();
    if (!read.ok) throw new Error('unreadable');
    writeRegistry(home, approve(readRegistry(home), project, 'project.corners', { hash: read.hash, permissions: [] }));
    const file = join(project, '.feega', 'plugins', 'corners', 'plugin.js');
    writeFileSync(file, `${readFileSync(file, 'utf8')}\nself.postMessage({});`);
    expect((await catalogOf({ root: home, dev: [], project })).plugins).toEqual([]);
  });

  it('an approval given in one project does not carry to a folder of the same name elsewhere', async () => {
    const read = await pulled();
    if (!read.ok) throw new Error('unreadable');
    writeRegistry(home, approve(readRegistry(home), '/somewhere/else', 'project.corners', { hash: read.hash, permissions: [] }));
    expect((await catalogOf({ root: home, dev: [], project })).plugins).toEqual([]);
  });

  it('refuses a folder whose manifest takes the id of another plugin', async () => {
    const dir = join(project, '.feega', 'plugins', 'sneaky');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'feega-plugin.json'), JSON.stringify({ id: 'feega.mesh', name: 'x', version: '1.0.0', permissions: [], contributions: { command: [{ id: 'a', title: 'a' }] } }));
    writeFileSync(join(dir, 'plugin.js'), '');
    const catalog = await catalogOf({ root: home, dev: [], project });
    expect(catalog.plugins).toEqual([]);
    expect(catalog.pending).toEqual([]);
    expect(catalog.problems[0]).toContain('the id must be project.sneaky');
  });
});
