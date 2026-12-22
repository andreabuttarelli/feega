import { describe, expect, it } from 'vitest';
import type { Sandbox } from '@feega/plugin-api/host';
import { parseManifest, type Manifest } from '@feega/plugin-api/manifest';
import { createApi } from '@feega/plugin-api/client';
import type { HostMessage, NoticeLevel, PluginMessage } from '@feega/plugin-api/protocol';
import { dryRun } from './plugin-dry-run';

const manifestOf = (over: object = {}): Manifest => {
  const parsed = parseManifest({ id: 'project.corners', name: 'Corners', version: '1.0.1', permissions: ['selection', 'edit.style'], contributions: { rightBar: [{ id: 'corners', title: 'Corners' }], command: [{ id: 'go', title: 'Go' }] }, ...over });
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.manifest;
};

const inProcess =
  (): ((notice: (level: NoticeLevel, text: string) => void) => Sandbox) =>
  (notice) =>
  (_id, code) => {
    let deliver: (message: HostMessage) => void = () => undefined;
    let answer: (message: PluginMessage) => void = () => undefined;
    const api = createApi({ post: (message) => setTimeout(() => answer(message)), listen: (handle) => (deliver = handle) });
    const log = { log: (...a: unknown[]) => notice('log' as NoticeLevel, a.join(' ')), error: (...a: unknown[]) => notice('error' as NoticeLevel, a.join(' ')) };
    try {
      new Function('api', 'console', code)(api, log);
    } catch (error) {
      notice('error' as NoticeLevel, (error as Error).message);
    }
    return { post: (message) => setTimeout(() => deliver(message)), listen: (handle) => (answer = handle), close: () => undefined };
  };

const run = (code: string, manifest = manifestOf()) => dryRun({ sandbox: inProcess(), wait: () => new Promise((resolve) => setTimeout(resolve, 40)) }, manifest, code);

describe('the dry run of a plugin against a fake selection', () => {
  it('shows what a good tool does: draws controls, answers them, proposes an edit', async () => {
    const report = await run(`
      const section = api.section('corners');
      const draw = (radius) => section.render([{ type: 'slider', id: 'radius', label: 'Radius', min: 0, max: 64, step: 1, value: radius }]);
      api.selection.watch((selection) => selection && draw(8));
      section.on(async (id, value) => { await api.propose('Radius', [{ kind: 'style', at: 'src/App.svelte:12:3', css: { 'border-radius': value + 'px' } }]); });
      api.command.on(() => api.notify('went'));
    `);
    expect(report.problems).toEqual([]);
    expect(report.sections).toEqual([{ contribution: 'corners', controls: ['slider'] }]);
    expect(report.proposals).toEqual([{ label: 'Radius', kinds: ['style'] }]);
    expect(report.notified).toEqual(['went']);
  });

  it('reports a script that throws as it starts', async () => {
    const report = await run('throw new Error("api.nothing is not a function");');
    expect(report.problems).toEqual(['api.nothing is not a function']);
  });

  it('reports a section that draws nothing for the fake selection', async () => {
    const report = await run('api.command.on(() => undefined);');
    expect(report.problems).toEqual(['the rightBar section corners drew no controls for the fake selection']);
  });

  it('reports a proposal the permissions do not allow', async () => {
    const report = await run(
      `
      const section = api.section('corners');
      section.render([{ type: 'button', id: 'go', label: 'Go' }]);
      section.on(async () => { const out = await api.propose('Add', [{ kind: 'markup', at: 'src/App.svelte:12:3', place: 'child', markup: '<i></i>' }]); if (!out.ok) console.error(out.reason); });
    `
    );
    expect(report.problems).toEqual(['project.corners lacks the edit.insert permission']);
  });

  it('refuses a manifest the host would not load', async () => {
    const report = await run('', { ...manifestOf(), id: 'Bad Id' });
    expect(report.problems).toEqual(['id must be lowercase letters, digits, dots and dashes']);
  });
});
