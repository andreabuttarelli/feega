import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { McpScope, McpStatus, McpTransport } from '../host/ai/mcp/mcp-types';
import { SkillLoad, type AgentTools as Tools } from '../host/ai/agent-tools-types';
import AgentTools from './AgentTools.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const server = { name: 'db', transport: McpTransport.Stdio, source: '.mcp.json', scope: McpScope.Project, status: McpStatus.NeedsApproval };

const tools: Tools = {
  agent: 'claude',
  skills: [{ name: 'deploy', where: '.claude/skills', load: SkillLoad.Itself }, { name: 'lint', where: '~/.codex/skills', load: SkillLoad.Listed }],
  mcp: [server]
};

const id = (name: string) => document.querySelector(`[data-testid="${name}"]`) as HTMLElement | null;
const all = (name: string) => [...document.querySelectorAll(`[data-testid="${name}"]`)] as HTMLElement[];
const cells = (row: Element) => [...row.children].map((cell) => cell.textContent).join(' ');
const flat =(element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim();

const show = (value: Tools | undefined) => {
  mounted = mount(AgentTools, { target: document.body, props: { tools: value } });
  flushSync();
};

const opened = async (trigger: string, popover: string) => {
  id(trigger)!.click();
  await vi.waitFor(() => expect(id(popover)).not.toBeNull());
};

const many = (count: number): Tools => ({ agent: 'claude', skills: Array.from({ length: count }, (_, at) => ({ name: `skill-${at}`, where: '.claude/skills', load: SkillLoad.Itself })), mcp: [] });

describe('the skills and MCP rows of an agent', () => {
  it('counts what the agent has, one row for skills and one for MCPs', () => {
    show({ ...tools, mcp: [{ ...server, status: McpStatus.ReadByAgent }, { ...server, name: 'figma', status: McpStatus.Passed }] });

    expect(flat(id('tools-skills'))).toBe('2 skills loaded');
    expect(flat(id('tools-mcp'))).toContain('2 MCPs imported');
  });

  it('leaves out of the count what the agent cannot use, and says why in a small note', () => {
    show({ ...tools, mcp: [{ ...server, status: McpStatus.ReadByAgent }, { ...server, name: 'a' }, { ...server, name: 'b' }, { ...server, name: 'c', status: McpStatus.Disabled }] });

    expect(flat(id('tools-mcp'))).toContain('1 MCP imported');
    expect(flat(id('tools-mcp-note'))).toBe('2 need approval, 1 disabled');
  });

  it('shows no list until a row is opened', () => {
    show(tools);

    expect(all('tool-skill')).toHaveLength(0);
    expect(all('tool-mcp')).toHaveLength(0);
  });

  it('opens the skills with name, source and how the agent gets each one', async () => {
    show(tools);
    await opened('tools-skills', 'tools-skills-popover');

    expect(all('tool-skill').map(cells)).toEqual(['deploy .claude/skills loaded by the agent', 'lint ~/.codex/skills listed by Feega']);
  });

  it('opens the MCP servers with name, source and status', async () => {
    show(tools);
    await opened('tools-mcp', 'tools-mcp-popover');

    expect(all('tool-mcp').map(cells)).toEqual(['db .mcp.json needs approval']);
  });

  it('has no search field for a short list', async () => {
    show(many(10));
    await opened('tools-skills', 'tools-skills-popover');

    expect(id('tools-search')).toBeNull();
  });

  it('searches a long list by name', async () => {
    show(many(25));
    await opened('tools-skills', 'tools-skills-popover');

    const search = id('tools-search') as HTMLInputElement;
    search.value = 'skill-2';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    expect(all('tool-skill').map((row) => row.querySelector('.name')?.textContent)).toEqual(['skill-2', 'skill-20', 'skill-21', 'skill-22', 'skill-23', 'skill-24']);
  });

  it('says when a list is empty', () => {
    show({ agent: 'claude', skills: [], mcp: [] });

    expect(flat(id('tools-skills'))).toBe('No skills loaded');
    expect(flat(id('tools-mcp'))).toBe('No MCPs imported');
  });

  it('shows nothing before the host answered', () => {
    show(undefined);

    expect(id('agent-tools')).toBeNull();
  });
});
