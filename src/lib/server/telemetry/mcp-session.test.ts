import { describe, expect, it } from 'vitest';
import { mcpSessionRow, REMOTE_MCP_VERSION } from './mcp-session';

const IDS = ['3f1c9a52-5b0e-4c1d-9a54-0d2f6f1e7a10', '7d9e1c40-2b6a-4f43-8a2e-5c1b9d0e4f77'];

describe('mcpSessionRow', () => {
  const row = () => {
    const ids = [...IDS];

    return mcpSessionRow('claude_ai', () => ids.shift() as string);
  };

  it('names the client and nothing about the person', () => {
    expect(row()).toMatchObject({ event: 'mcp_session', agent: 'claude_ai', install_id: IDS[0], session_id: IDS[1] });
    expect(Object.keys(row()).sort()).toEqual(['agent', 'arch', 'city', 'country', 'device', 'duration_ms', 'edit_count', 'edit_kind', 'editor', 'event', 'ext_version', 'framework', 'install_id', 'os', 'region', 'session_id', 'signed_in', 'step', 'tier']);
  });

  it('stays outside the install statistics, which only count semver versions', () => {
    expect(REMOTE_MCP_VERSION).not.toMatch(/^\d+\.\d+\.\d+/);
    expect(row().ext_version).toBe(REMOTE_MCP_VERSION);
  });
});
