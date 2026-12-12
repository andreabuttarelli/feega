import { describe, expect, it } from 'vitest';
import { composioFigma } from './composio-figma';
import { FigmaPortError } from './port';
import { tokensOfStyles } from './figma-tokens';
import { TokenKind } from './token-names';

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

  it('reads the local styles of the file, published or not, as the org', async () => {
    const BLACK = { r: 0, g: 0, b: 0, a: 1 };
    const GREY = { r: 0.8509804010391235, g: 0.8509804010391235, b: 0.8509804010391235, a: 1 };
    const { port, calls } = fakeApi({
      'GET https://backend.composio.dev/api/v3.1/connected_accounts': { body: { items: [{ id: 'ca_1', alias: 'Ada' }] } },
      'tools/execute/FIGMA_GET_FILE_JSON': {
        body: {
          successful: true,
          data: {
            styles: {
              '101:2': { name: 'ciao', styleType: 'TEXT' },
              '101:3': { name: 'prova', styleType: 'FILL' },
              '101:4': { name: 'proviamo', styleType: 'EFFECT' }
            }
          }
        }
      },
      'tools/execute/FIGMA_GET_FILE_NODES': {
        body: {
          successful: true,
          data: {
            nodes: {
              '101:2': { document: { fills: [{ type: 'SOLID', color: BLACK }], style: { fontFamily: 'Inter', fontSize: 12 } } },
              '101:3': { document: { fills: [{ type: 'SOLID', color: GREY }] } },
              '101:4': { document: { fills: [{ type: 'SOLID', color: GREY }], effects: [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.25 }, offset: { x: 0, y: 4 }, radius: 4 }] } }
            }
          }
        }
      }
    });

    const tokens = tokensOfStyles(await port.extractStyles('org-a', 'KEY123'));

    expect(tokens).toEqual(
      expect.arrayContaining([
        { name: '--color-prova', kind: TokenKind.Color, value: '#d9d9d9' },
        { name: '--font-ciao', kind: TokenKind.Font, value: 'Inter' },
        { name: '--text-ciao', kind: TokenKind.Size, value: '12px' },
        { name: '--shadow-proviamo', kind: TokenKind.Shadow, value: '0px 4px 4px rgba(0, 0, 0, 0.25)' }
      ])
    );
    expect(tokens).toHaveLength(4);
    const nodes = calls.find((c) => c.url.endsWith('FIGMA_GET_FILE_NODES'));
    expect(nodes?.body).toMatchObject({ user_id: 'org-a', connected_account_id: 'ca_1', arguments: { file_key: 'KEY123', ids: '101:2,101:3,101:4' } });
  });

  it('asks for no nodes when the file has no local styles', async () => {
    const { port, calls } = fakeApi({
      'GET https://backend.composio.dev/api/v3.1/connected_accounts': { body: { items: [{ id: 'ca_1', alias: 'Ada' }] } },
      'tools/execute/FIGMA_GET_FILE_JSON': { body: { successful: true, data: { styles: {} } } }
    });

    expect(tokensOfStyles(await port.extractStyles('org-a', 'KEY123'))).toEqual([]);
    expect(calls.some((c) => c.url.endsWith('FIGMA_GET_FILE_NODES'))).toBe(false);
  });

  it('turns a forbidden variables answer into a port error with its status', async () => {
    const { port } = fakeApi({
      'GET https://backend.composio.dev/api/v3.1/connected_accounts': { body: { items: [{ id: 'ca_1', alias: 'Ada' }] } },
      'tools/execute/FIGMA_GET_LOCAL_VARIABLES': { body: { successful: false, data: { status_code: 403 }, error: "Missing required scope: This endpoint requires the 'file_variables:read' scope." } }
    });

    await expect(port.localVariables('org-a', 'KEY123')).rejects.toMatchObject({ status: 403 });
  });

  it('keeps the rate limit of Figma as a 429', async () => {
    const { port } = fakeApi({
      'GET https://backend.composio.dev/api/v3.1/connected_accounts': { body: { items: [{ id: 'ca_1', alias: 'Ada' }] } },
      'tools/execute/FIGMA_GET_FILE_JSON': { body: { successful: false, error: 'Failed to fetch file data. Status code: 429. Response: {"status":429,"err":"Rate limit exceeded"}' } }
    });

    await expect(port.extractStyles('org-a', 'KEY123')).rejects.toMatchObject({ status: 429 });
  });

  it('refuses to run without a connection', async () => {
    const { port } = fakeApi({ 'GET https://backend.composio.dev/api/v3.1/connected_accounts': { body: { items: [] } } });

    await expect(port.extractStyles('org-b', 'KEY123')).rejects.toBeInstanceOf(FigmaPortError);
  });
});
