import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApi } from '@feega/plugin-api/client';
import type { Sandbox } from '@feega/plugin-api/host';
import type { HostMessage, NoticeLevel, PluginMessage } from '@feega/plugin-api/protocol';
import { projectPluginsDir, readFolder, saveProjectPlugin } from '@feega/plugin-store/project';
import { COPY_EXAMPLE, RADIUS_EXAMPLE } from '../../../npx/src/mcp/plugin-guide';
import { dryRun } from './plugin-dry-run';

const sandboxOf =
  (notice: (level: NoticeLevel, text: string) => void): Sandbox =>
  (_id, code) => {
    let deliver: (message: HostMessage) => void = () => undefined;
    let answer: (message: PluginMessage) => void = () => undefined;
    const api = createApi({ post: (message) => setTimeout(() => answer(message)), listen: (handle) => (deliver = handle) });
    const script = code.slice(code.indexOf('//# feega-script') + '//# feega-script\n'.length, code.lastIndexOf('\n});'));
    try {
      new Function('api', script)(api);
    } catch (error) {
      notice('error' as NoticeLevel, (error as Error).message);
    }
    return { post: (message) => setTimeout(() => deliver(message)), listen: (handle) => (answer = handle), close: () => undefined };
  };

describe('the two examples an agent is given', () => {
  for (const [name, example] of [['radius', RADIUS_EXAMPLE], ['copy', COPY_EXAMPLE]] as const) {
    it(`${name} is written, read back as a plugin and passes the dry run`, async () => {
      const project = mkdtempSync(join(tmpdir(), 'feega-guide-'));
      const saved = await saveProjectPlugin(project, { name, ...example });
      expect(saved).toMatchObject({ ok: true });
      const folder = await readFolder(join(projectPluginsDir(project), name));
      if (!folder.ok) throw new Error(folder.reason);

      const report = await dryRun({ sandbox: sandboxOf, wait: () => new Promise((resolve) => setTimeout(resolve, 40)) }, folder.manifest, folder.code);

      expect(report.problems).toEqual([]);
    });
  }

  it('the radius slider proposes a style edit when the slider is released', async () => {
    const project = mkdtempSync(join(tmpdir(), 'feega-guide-'));
    await saveProjectPlugin(project, { name: 'radius', ...RADIUS_EXAMPLE });
    const folder = await readFolder(join(projectPluginsDir(project), 'radius'));
    if (!folder.ok) throw new Error(folder.reason);
    const report = await dryRun({ sandbox: sandboxOf, wait: () => new Promise((resolve) => setTimeout(resolve, 40)) }, folder.manifest, folder.code);
    expect(report.sections).toEqual([{ contribution: 'radius', controls: ['slider'] }]);
    expect(report.proposals).toEqual([{ label: 'Radius 48px', kinds: ['style'] }]);
  });
});
