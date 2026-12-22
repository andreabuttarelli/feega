import { describe, expect, it } from 'vitest';
import { openCors, openPreflight } from './cors';

describe('open CORS for the MCP and OAuth endpoints', () => {
  it('answers a preflight for any origin with the headers MCP clients send', () => {
    const response = openPreflight();

    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('access-control-allow-headers')).toContain('mcp-protocol-version');
    expect(response.headers.get('access-control-allow-headers')).toContain('authorization');
  });

  it('opens a response and lets a browser client read the auth challenge', () => {
    const response = openCors(new Response('{}', { status: 401, headers: { 'www-authenticate': 'Bearer' } }));

    expect(response.status).toBe(401);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('access-control-expose-headers')).toContain('www-authenticate');
    expect(response.headers.get('www-authenticate')).toBe('Bearer');
  });
});
