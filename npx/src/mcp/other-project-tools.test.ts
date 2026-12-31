import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_EXPIRY_MS } from '../../../inspect/src/host/governance/approvals';
import { otherProjectTools } from './other-project-tools';

describe('otherProjectTools', () => {
  it('refuses outside a Feega agent chat', async () => {
    const ask = vi.fn();
    const tools = otherProjectTools(ask, undefined);

    await expect(tools.feega_other_projects!.run({})).rejects.toThrow('works only inside a Feega agent chat');
    expect(ask).not.toHaveBeenCalled();
  });

  it('notes when there are no other projects here', async () => {
    const ask = vi.fn(async () => ({ projects: [] }));
    const tools = otherProjectTools(ask, 'chat-1');

    const reply = await tools.feega_other_projects!.run({});
    expect(reply).toEqual({ projects: [], note: 'There are no other projects here.' });
    expect(ask).toHaveBeenCalledWith('/other-projects', undefined, { chat: 'chat-1' }, DEFAULT_EXPIRY_MS);
  });

  it('waits as long as approval expiry when inspecting another project', async () => {
    const ask = vi.fn(async () => ({ project: 'alpha', files: ['index.ts'] }));
    const tools = otherProjectTools(ask, 'chat-1');

    const reply = await tools.feega_other_projects!.run({ project: 'alpha' });
    expect(reply).toEqual({ project: 'alpha', files: ['index.ts'] });
    expect(ask).toHaveBeenCalledWith('/other-projects', undefined, { chat: 'chat-1', project: 'alpha' }, DEFAULT_EXPIRY_MS);
  });

  it('throws bridge error messages', async () => {
    const ask = vi.fn(async () => ({ error: 'Other projects are closed while this one is shared.' }));
    const tools = otherProjectTools(ask, 'chat-1');

    await expect(tools.feega_other_projects!.run({ project: 'alpha' })).rejects.toThrow('Other projects are closed while this one is shared.');
  });
});
