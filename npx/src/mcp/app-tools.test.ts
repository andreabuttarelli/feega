import { describe, expect, it, vi } from 'vitest';
import type { AppToolsApi } from '../../../inspect/src/host/apps-host';
import { appTools } from './app-tools';

const NO_APPS = 'No app is connected to this team yet. Connect apps from Connectors in the Feega editor.';

function rig(found: unknown[] = []) {
  const api: AppToolsApi = { findTools: vi.fn(async () => found), runTool: vi.fn(async (tool, args) => ({ tool, args })) };

  return { api, tools: appTools(api) };
}

describe('feega_find_app_tools', () => {
  it('returns the tools of the connected apps of the team', async () => {
    const { api, tools } = rig([{ slug: 'POSTHOG_QUERY' }]);

    expect(await tools.feega_find_app_tools.run({ query: 'pageviews' })).toEqual({ tools: [{ slug: 'POSTHOG_QUERY' }] });
    expect(api.findTools).toHaveBeenCalledWith('pageviews');
  });

  it('says where to connect an app when the team has none', async () => {
    const { tools } = rig([]);

    expect(await tools.feega_find_app_tools.run({ query: 'pageviews' })).toEqual({ tools: [], note: NO_APPS });
  });
});

describe('feega_run_app_tool', () => {
  it('runs the tool as the team and returns its data', async () => {
    const { api, tools } = rig();

    expect(await tools.feega_run_app_tool.run({ tool: 'POSTHOG_QUERY', arguments: { q: 1 } })).toEqual({ data: { tool: 'POSTHOG_QUERY', args: { q: 1 } } });
    expect(api.runTool).toHaveBeenCalledWith('POSTHOG_QUERY', { q: 1 });
  });
});
