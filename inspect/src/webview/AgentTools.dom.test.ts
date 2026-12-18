import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { McpScope, McpStatus, McpTransport } from '../host/ai/mcp/mcp-types';
import { SkillLoad, type AgentTools as Tools } from '../host/ai/agent-tools-types';
import AgentTools from './AgentTools.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const tools: Tools = {
  agent: 'claude',
  skills: [{ name: 'deploy', where: '.claude/skills', load: SkillLoad.Itself }, { name: 'lint', where: '~/.codex/skills', load: SkillLoad.Listed }],
  mcp: [{ name: 'db', transport: McpTransport.Stdio, source: '.mcp.json', scope: McpScope.Project, status: McpStatus.NeedsApproval }]
};

const cells = (row: Element | null | undefined) => [...(row?.children ?? [])].map((cell) => cell.textContent).join(' ');

const show = (value: Tools | undefined) => {
  mounted = mount(AgentTools, { target: document.body, props: { tools: value } });
  flushSync();
};

describe('the skills and MCP list of an agent', () => {
  it('shows each skill with where it is and how the agent gets it', () => {
    show(tools);

    const rows = [...document.querySelectorAll('[data-testid="tool-skill"]')].map(cells);

    expect(rows).toEqual(['deploy .claude/skills loaded by the agent', 'lint ~/.codex/skills listed by Feega']);
  });

  it('shows each MCP server with its source and status', () => {
    show(tools);

    expect(cells(document.querySelector('[data-testid="tool-mcp"]'))).toBe('db .mcp.json needs approval');
  });

  it('says when there is nothing, and while it is still loading', () => {
    show({ agent: 'claude', skills: [], mcp: [] });

    expect(document.body.textContent).toContain('No skills found');
    expect(document.body.textContent).toContain('No MCP servers found');
  });

  it('shows nothing before the host answered', () => {
    show(undefined);

    expect(document.querySelector('[data-testid="agent-tools"]')).toBeNull();
  });

  it('has no buttons: it only reads', () => {
    show(tools);

    expect(document.querySelectorAll('button, input')).toHaveLength(0);
  });
});
