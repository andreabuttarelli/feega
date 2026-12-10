import { describe, expect, it } from 'vitest';
import { composioFigma } from './composio-figma';
import { FigmaPortError } from './port';

type Call = { url: string; method: string; body: unknown };

function fakeApi(answers: Record<string, { status?: number; body: unknown }>) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ url, method, body: init.body ? JSON.parse(String(init.body)) : undefined });
    const hit = Object.entries(answers).find(([key]) => `${method} ${url}`.includes(key));
    const { status = 200, body } = hit?.[1] ?? { status: 404, body: {} };

    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;

  return { calls, port: composioFigma({ apiKey: 'k', authConfigId: 'ac_1', fetcher }) };
}

describe('composioFigma', () => {
  it('uses the org id as the Composio user and keeps the connector in the alias', async () => {
    const { port, calls } = fakeApi({ 'POST https://backend.composio.dev/api/v3.1/connected_accounts/link': { body: { redirect_url: 'https://connect.composio.dev/l/1' } } });

    expect(await port.startConnect('org-a', 'Ada')).toEqual({ redirectUrl: 'https://connect.composio.dev/l/1' });
    expect(calls[0].body).toMatchObject({ auth_config_id: 'ac_1', user_id: 'org-a', alias: 'Ada' });
  });

  it('reports the active connection of the org only', async () => {
    const { port, calls } = fakeApi({ 'GET https://backend.composio.dev/api/v3.1/connected_accounts': { body: { items: [{ id: 'ca_1', alias: 'Ada' }] } } });

    expect(await port.connection('org-a')).toEqual({ connectedBy: 'Ada' });
    expect(calls[0].url).toContain('user_ids=org-a');
    expect(calls[0].url).toContain('statuses=ACTIVE');
  });

  it('is disconnected without an active account', async () => {
    const { port } = fakeApi({ 'GET https://backend.composio.dev/api/v3.1/connected_accounts': { body: { items: [] } } });

    expect(await port.connection('org-b')).toBeNull();
  });

  it('runs the extraction tool as the org', async () => {
    const { port, calls } = fakeApi({
      'GET https://backend.composio.dev/api/v3.1/connected_accounts': { body: { items: [{ id: 'ca_1', alias: 'Ada' }] } },
      'POST https://backend.composio.dev/api/v3.1/tools/execute/FIGMA_EXTRACT_DESIGN_TOKENS': { body: { successful: true, data: { colors: {} } } }
    });

    expect(await port.extractStyles('org-a', 'KEY123')).toEqual({ colors: {} });
    const run = calls.find((c) => c.method === 'POST');
    expect(run?.body).toMatchObject({ user_id: 'org-a', connected_account_id: 'ca_1', arguments: { file_key: 'KEY123', include_variables: false } });
  });

  it('turns a forbidden variables answer into a port error with its status', async () => {
    const { port } = fakeApi({
      'GET https://backend.composio.dev/api/v3.1/connected_accounts': { body: { items: [{ id: 'ca_1', alias: 'Ada' }] } },
      'tools/execute/FIGMA_GET_LOCAL_VARIABLES': { body: { successful: false, data: { status_code: 403 }, error: "Missing required scope: This endpoint requires the 'file_variables:read' scope." } }
    });

    await expect(port.localVariables('org-a', 'KEY123')).rejects.toMatchObject({ status: 403 });
  });

  it('refuses to run without a connection', async () => {
    const { port } = fakeApi({ 'GET https://backend.composio.dev/api/v3.1/connected_accounts': { body: { items: [] } } });

    await expect(port.extractStyles('org-b', 'KEY123')).rejects.toBeInstanceOf(FigmaPortError);
  });
});
