import { describe, expect, it } from 'vitest';
import { McpTransport } from './mcp-types';
import { fromJson, fromToml, JsonShape } from './mcp-parse';

describe('JSON MCP configs', () => {
  it('reads stdio servers with args and env', () => {
    const text = JSON.stringify({ mcpServers: { db: { command: 'npx', args: ['-y', 'db-mcp'], env: { TOKEN: 's3cret' } } } });

    expect(fromJson(text, JsonShape.McpServers)).toEqual([{ name: 'db', transport: McpTransport.Stdio, command: 'npx', args: ['-y', 'db-mcp'], env: { TOKEN: 's3cret' }, url: '', headers: {} }]);
  });

  it('reads http and sse servers with headers, and the url keys other tools use', () => {
    const text = JSON.stringify({
      mcpServers: {
        a: { type: 'http', url: 'https://a.dev/mcp', headers: { Authorization: 'Bearer x' } },
        b: { type: 'sse', url: 'https://b.dev/sse' },
        c: { serverUrl: 'https://c.dev/mcp' },
        d: { httpUrl: 'https://d.dev/mcp' },
        e: { type: 'streamable-http', url: 'https://e.dev/mcp' }
      }
    });

    const found = fromJson(text, JsonShape.McpServers);

    expect(found.map((e) => [e.name, e.transport, e.url])).toEqual([
      ['a', McpTransport.Http, 'https://a.dev/mcp'],
      ['b', McpTransport.Sse, 'https://b.dev/sse'],
      ['c', McpTransport.Http, 'https://c.dev/mcp'],
      ['d', McpTransport.Http, 'https://d.dev/mcp'],
      ['e', McpTransport.Http, 'https://e.dev/mcp']
    ]);
    expect(found[0].headers).toEqual({ Authorization: 'Bearer x' });
  });

  it('reads the VS Code servers key', () => {
    expect(fromJson(JSON.stringify({ servers: { x: { command: 'node', args: ['x.js'] } } }), JsonShape.Servers).map((e) => e.name)).toEqual(['x']);
  });

  it('reads Zed context servers, with comments in the file', () => {
    const text = '// zed\n{ "context_servers": { "z": { "command": { "path": "zed-mcp", "args": ["--x"], "env": { "A": "1" } } }, "r": { "url": "https://r.dev/mcp" } } }';

    const found = fromJson(text, JsonShape.ContextServers);

    expect(found[0]).toMatchObject({ name: 'z', transport: McpTransport.Stdio, command: 'zed-mcp', args: ['--x'], env: { A: '1' } });
    expect(found[1]).toMatchObject({ name: 'r', transport: McpTransport.Http, url: 'https://r.dev/mcp' });
  });

  it('reads the VS Code settings key', () => {
    expect(fromJson(JSON.stringify({ 'mcp': { servers: { s: { command: 'c' } } } }), JsonShape.SettingsMcp).map((e) => e.name)).toEqual(['s']);
  });

  it('gives nothing for broken or foreign files', () => {
    expect(fromJson('not json', JsonShape.McpServers)).toEqual([]);
    expect(fromJson('{"mcpServers": {"x": 3}}', JsonShape.McpServers)).toEqual([]);
    expect(fromJson('{}', JsonShape.McpServers)).toEqual([]);
  });
});

describe('Codex config.toml', () => {
  it('reads stdio and http servers, with their env and header tables', () => {
    const text = [
      'model = "gpt"',
      '[mcp_servers.docs]',
      'command = "npx"',
      'args = ["-y", "docs-mcp", "--flag"]',
      '',
      '[mcp_servers.docs.env]',
      'KEY = "v"',
      '',
      '[mcp_servers.remote]',
      'url = "https://r.dev/mcp"',
      'http_headers = { Authorization = "Bearer t" }',
      '',
      '[tui]',
      'x = 1'
    ].join('\n');

    const found = fromToml(text);

    expect(found).toEqual([
      { name: 'docs', transport: McpTransport.Stdio, command: 'npx', args: ['-y', 'docs-mcp', '--flag'], env: { KEY: 'v' }, url: '', headers: {} },
      { name: 'remote', transport: McpTransport.Http, command: '', args: [], env: {}, url: 'https://r.dev/mcp', headers: { Authorization: 'Bearer t' } }
    ]);
  });

  it('gives nothing when there is no mcp_servers table', () => {
    expect(fromToml('[tui]\nx = 1')).toEqual([]);
  });
});
