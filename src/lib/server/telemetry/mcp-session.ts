import { randomUUID } from 'node:crypto';
import type { UsageRow } from './usage';

export const REMOTE_MCP_VERSION = 'mcp';

const SERVER = 'server';

export const mcpSessionRow = (source: string, newId: () => string = randomUUID): UsageRow => ({
  event: 'mcp_session',
  install_id: newId(),
  session_id: newId(),
  ext_version: REMOTE_MCP_VERSION,
  editor: 'other',
  os: SERVER,
  arch: SERVER,
  device: 'web',
  agent: source,
  edit_count: null,
  duration_ms: null,
  framework: null,
  edit_kind: null,
  signed_in: null,
  step: null,
  tier: null,
  country: null,
  region: null,
  city: null
});
