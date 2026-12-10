import { describe, expect, it } from 'vitest';
import { AGENT_PROMPT, CLAUDE_CODE_COMMAND, MCP_URL, PLUGIN_INSTALL_COMMAND, PLUGIN_MARKETPLACE_COMMAND, claudeConnectorLink } from './connect';

describe('connect Feega to Claude', () => {
  it('builds the claude.ai add-connector link', () => {
    expect(claudeConnectorLink()).toBe('https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Feega&connectorUrl=https%3A%2F%2Foh.feega.app%2Fmcp');
  });

  it('adds the remote server to Claude Code over http', () => {
    expect(CLAUDE_CODE_COMMAND).toBe('claude mcp add --transport http feega https://oh.feega.app/mcp');
    expect(CLAUDE_CODE_COMMAND.endsWith(MCP_URL)).toBe(true);
  });

  it('installs the plugin from the feega marketplace', () => {
    expect(PLUGIN_MARKETPLACE_COMMAND).toBe('/plugin marketplace add andreabuttarelli/feega');
    expect(PLUGIN_INSTALL_COMMAND).toBe('/plugin install feega@feega');
  });

  it('points any agent to llms.txt', () => {
    expect(AGENT_PROMPT).toBe('set up feega — https://www.feega.app/llms.txt');
  });
});
