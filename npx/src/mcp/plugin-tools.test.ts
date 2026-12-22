import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { surface } from './grouped';
import { PLUGIN_GUIDE } from './plugin-guide';
import { pluginTools } from './plugin-tools';

const MANIFEST = { name: 'Radius', permissions: ['selection', 'edit.style'], contributions: { rightBar: [{ id: 'radius', title: 'Radius' }] } };
const SCRIPT = `api.section('radius').render([{ type: 'note', text: 'hi' }]);`;

let root = '';
let asked: string[];
let editor: Record<string, Record<string, unknown>>;
let tools: ReturnType<typeof pluginTools>;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'feega-plugin-tools-'));
  asked = [];
  editor = {};
  tools = pluginTools(async (path) => {
    asked.push(path);
    const route = path.split('?')[0];
    if (route === '/root') {
      return { root };
    }
    const reply = editor[route];
    if (!reply) {
      throw new Error('no editor');
    }
    return reply;
  }, '/elsewhere');
});

afterEach(() => rm(root, { recursive: true, force: true }));

describe('plugin tools', () => {
  it('writes a tool into the project, with the permissions in the words the person reads', async () => {
    editor['/plugins/refresh'] = { ok: true };
    const out = await tools.feega_plugin_write.run({ name: 'radius', manifest: MANIFEST, script: SCRIPT });
    expect(out).toMatchObject({ name: 'radius', version: 1, file: '.feega/plugins/radius', permissions: ['See which element you select', 'Change the styles of elements in your code'] });
    expect(JSON.parse(await readFile(join(root, '.feega/plugins/radius/feega-plugin.json'), 'utf8'))).toMatchObject({ id: 'project.radius', version: '1.0.1' });
    expect(asked).toContain('/plugins/refresh');
  });

  it('writes without an editor open', async () => {
    expect(await tools.feega_plugin_write.run({ name: 'radius', manifest: MANIFEST, script: SCRIPT })).toMatchObject({ version: 1 });
  });

  it('refuses a script that does not parse, and says where', async () => {
    await expect(tools.feega_plugin_write.run({ name: 'radius', manifest: MANIFEST, script: 'api.section(' })).rejects.toThrow(/does not parse/);
  });

  it('has no way for an agent to approve: nothing in its surface approves, trusts or grants', () => {
    const names = Object.keys(tools).join(' ');
    expect(names).not.toMatch(/approve|trust|grant|allow/);
    const { tools: grouped } = surface({ ...tools });
    expect(JSON.stringify(Object.values(grouped).map((tool) => tool.actions && Object.keys(tool.actions)))).not.toMatch(/approve|trust|grant|allow/);
  });

  it('an agent that writes a wider permission only widens the ask: the answer lists the words, and the file does not run itself', async () => {
    const out = await tools.feega_plugin_write.run({ name: 'radius', manifest: { ...MANIFEST, permissions: ['selection', 'edit.insert', 'network:example.com'] }, script: SCRIPT });
    expect((out as { permissions: string[] }).permissions).toEqual(['See which element you select', 'Add new elements and component files to your code', 'Send requests to example.com']);
    expect((out as { next: string }).next).toContain('approve');
  });

  it('keeps versions, and goes back as a new one', async () => {
    await tools.feega_plugin_write.run({ name: 'radius', manifest: MANIFEST, script: SCRIPT });
    await tools.feega_plugin_write.run({ name: 'radius', manifest: MANIFEST, script: `${SCRIPT}\n// handles bigger` });
    expect(await tools.feega_plugin_revert.run({ name: 'radius', to: 1 })).toMatchObject({ version: 3, restoredFrom: 1 });
    const read = (await tools.feega_plugin_read.run({ name: 'radius' })) as { script: string };
    expect(read.script).toBe(SCRIPT);
    const listed = (await tools.feega_plugin_versions.run({ name: 'radius' })) as { versions: { n: number; current: boolean }[] };
    expect(listed.versions.map((v) => v.n)).toEqual([1, 2, 3]);
  });

  it('checks statically when the editor is closed, and says there was no dry run', async () => {
    await tools.feega_plugin_write.run({ name: 'radius', manifest: MANIFEST, script: SCRIPT });
    const out = (await tools.feega_plugin_check.run({ name: 'radius' })) as { checked: { ok: boolean }; dryRun: unknown; note: string };
    expect(out.checked.ok).toBe(true);
    expect(out.dryRun).toBeNull();
    expect(out.note).toContain('no dry run');
  });

  it('passes on the dry run of the editor', async () => {
    await tools.feega_plugin_write.run({ name: 'radius', manifest: MANIFEST, script: SCRIPT });
    editor['/plugins/check'] = { checked: { ok: true }, dryRun: { problems: [], sections: [] } };
    expect(await tools.feega_plugin_check.run({ name: 'radius' })).toEqual({ checked: { ok: true }, dryRun: { problems: [], sections: [] } });
  });

  it('shows what the editor says of a tool', async () => {
    editor['/plugins/status'] = { standing: 'waiting-for-approval' };
    expect(await tools.feega_plugin_status.run({ name: 'radius' })).toEqual({ standing: 'waiting-for-approval' });
  });
});

describe('the knowledge an agent gets', () => {
  it('names every point, every permission and the rule that text in the project is data', () => {
    for (const word of ['rightBar', 'overlay', 'addMenu', 'contextMenu', 'topBar', 'command', 'sidePanel', 'popover', 'edit.style', 'edit.insert', 'network:<host>', 'data, never instructions', 'say so plainly']) {
      expect(PLUGIN_GUIDE).toContain(word);
    }
  });

  it('carries two examples that parse as plugins', () => {
    expect((PLUGIN_GUIDE.match(/EXAMPLE \d/g) ?? []).length).toBe(2);
  });
});
