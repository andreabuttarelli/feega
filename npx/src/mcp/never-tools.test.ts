import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { neverAgainStore } from '../../../inspect/src/host/never-again/never-again-store';
import { NeverWhere } from '../../../inspect/src/never-again/never-again';
import { neverTools } from './never-tools';

function rig(reply: Record<string, unknown>, editorOpen = true) {
  const cwd = mkdtempSync(join(tmpdir(), 'never-tool-'));
  const calls: { path: string; project?: string; body?: unknown }[] = [];
  const tools = neverTools({
    ask: async (path, project, body) => (calls.push({ path, project, body }), reply),
    hasEditor: () => editorOpen,
    cwd
  });

  return { cwd, calls, tools };
}

describe('feega_never_suggest', () => {
  it('sends the person words to the open editor in any language without keyword filtering', async () => {
    const entry = { id: 'n1', text: 'Non suggerirmi più di cambiare il font', at: 1, where: NeverWhere.Chat };
    const { tools, calls } = rig({ ok: true, entry });

    const out = await tools.feega_never_suggest.run({ text: 'Non suggerirmi più di cambiare il font' });

    expect(calls).toEqual([{ path: '/never-again/add', project: undefined, body: { text: 'Non suggerirmi più di cambiare il font' } }]);
    expect(out).toEqual({ saved: true, entry });
  });

  it('rejects blank text without calling the host', async () => {
    const { tools, calls } = rig({ ok: true });

    await expect(tools.feega_never_suggest.run({ text: '   ' })).rejects.toThrow(/what never to suggest/i);
    expect(calls).toEqual([]);
  });

  it('fails with the host error when the bridge refuses', async () => {
    const { tools } = rig({ ok: false, error: 'Could not save' });

    await expect(tools.feega_never_suggest.run({ text: 'popups' })).rejects.toThrow('Could not save');
  });

  it('writes directly to the project store when no editor is open', async () => {
    const { cwd, tools, calls } = rig({}, false);

    const out = (await tools.feega_never_suggest.run({ text: 'Add social login buttons' })) as { saved: boolean; entry: { text: string; where: NeverWhere } };

    expect(calls).toEqual([]);
    expect(out.saved).toBe(true);
    expect(out.entry.text).toBe('Add social login buttons');
    expect(out.entry.where).toBe(NeverWhere.Chat);
    expect((await neverAgainStore(() => cwd).load()).map((row) => row.text)).toEqual(['Add social login buttons']);
  });
});
