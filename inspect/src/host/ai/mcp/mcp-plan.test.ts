import { describe, expect, it } from 'vitest';
import { AcpId } from '../acp-agents';
import { McpScope, McpStatus, McpTransport, type McpApprovals, type McpEntry } from './mcp-types';
import { listMcp, planMcp } from './mcp-plan';

const entry = (name: string, scope: McpScope, source: string, extra: Partial<McpEntry> = {}): McpEntry => ({ name, transport: McpTransport.Stdio, command: name, args: [], env: { KEY: `secret-${name}` }, url: '', headers: {}, source, scope, ...extra });

const NONE: McpApprovals = { enabled: [], disabled: [], disabledUser: [], all: false };

const all: McpEntry[] = [
  entry('proj', McpScope.Project, '.mcp.json'),
  entry('local', McpScope.Local, '~/.claude.json (project)'),
  entry('global', McpScope.User, '~/.claude.json'),
  entry('codexy', McpScope.User, '~/.codex/config.toml')
];

const names = (specs: { name: string }[]) => specs.map((s) => s.name);

describe('which servers Feega passes to an agent', () => {
  it('passes Claude Code nothing: it reads its own configs, approvals included, in a worktree too', () => {
    expect(planMcp(AcpId.Claude, all, { ...NONE, all: true })).toEqual([]);
  });

  it('never passes an unapproved project server', () => {
    expect(names(planMcp(AcpId.Goose, all, NONE))).not.toContain('proj');
  });

  it('passes every project server when the user approved all of them, except the disabled ones', () => {
    const two = [entry('a', McpScope.Project, '.mcp.json'), entry('b', McpScope.Project, '.mcp.json')];

    expect(names(planMcp(AcpId.Goose, two, { ...NONE, all: true, disabled: ['b'] }))).toEqual(['a']);
  });

  it('drops servers the user disabled for this project', () => {
    expect(names(planMcp(AcpId.Goose, all, { ...NONE, disabledUser: ['global'] }))).not.toContain('global');
  });

  it('translates everything for a provider that reads none of it, except what it reads itself', () => {
    expect(names(planMcp(AcpId.Goose, all, { ...NONE, enabled: ['proj'] }))).toEqual(['proj', 'local', 'global', 'codexy']);
    expect(names(planMcp(AcpId.Codex, all, { ...NONE, enabled: ['proj'] }))).toEqual(['proj', 'local', 'global']);
  });

  it('lists a server once, by name and by command, the nearest scope winning', () => {
    const twice = [entry('x', McpScope.Project, '.mcp.json'), entry('x', McpScope.User, '~/.claude.json'), entry('y', McpScope.User, '~/.cursor/mcp.json', { command: 'x' }), entry('z', McpScope.User, 'a', { transport: McpTransport.Http, command: '', url: 'https://z.dev' }), entry('z2', McpScope.User, 'b', { transport: McpTransport.Http, command: '', url: 'https://z.dev' })];

    expect(names(planMcp(AcpId.Goose, twice, { ...NONE, all: true }))).toEqual(['x', 'z']);
  });

  it('never replaces the Feega server', () => {
    expect(planMcp(AcpId.Goose, [entry('feega', McpScope.User, 'x')], NONE)).toEqual([]);
  });

  it('turns remote servers into http and sse specs with headers, and stdio into command specs', () => {
    const remote = [entry('h', McpScope.User, 's', { transport: McpTransport.Http, command: '', url: 'https://h.dev', headers: { Authorization: 'Bearer t' } }), entry('s', McpScope.User, 's', { transport: McpTransport.Sse, command: '', url: 'https://s.dev/sse' }), entry('c', McpScope.User, 's', { args: ['--a'] })];

    expect(planMcp(AcpId.Goose, remote, NONE)).toEqual([
      { name: 'h', type: 'http', url: 'https://h.dev', headers: { Authorization: 'Bearer t' } },
      { name: 's', type: 'sse', url: 'https://s.dev/sse', headers: {} },
      { name: 'c', command: 'c', args: ['--a'], env: { KEY: 'secret-c' } }
    ]);
  });
});

describe('the list shown to the user', () => {
  it('names each server and where it comes from, and never carries env or headers', () => {
    const rows = listMcp(AcpId.Goose, all, { ...NONE, enabled: ['proj'] });

    expect(rows.map((r) => [r.name, r.source])).toEqual([['proj', '.mcp.json'], ['local', '~/.claude.json (project)'], ['global', '~/.claude.json'], ['codexy', '~/.codex/config.toml']]);
    expect(JSON.stringify(rows)).not.toContain('secret');
  });

  it('says how each reaches the agent', () => {
    const status = (agent: AcpId, approvals: McpApprovals) => Object.fromEntries(listMcp(agent, all, approvals).map((r) => [r.name, r.status]));

    expect(status(AcpId.Goose, NONE)).toEqual({ proj: McpStatus.NeedsApproval, local: McpStatus.Passed, global: McpStatus.Passed, codexy: McpStatus.Passed });
    expect(status(AcpId.Codex, { ...NONE, enabled: ['proj'] })).toMatchObject({ proj: McpStatus.Passed, codexy: McpStatus.ReadByAgent });
    expect(status(AcpId.Claude, NONE)).toMatchObject({ global: McpStatus.ReadByAgent });
    expect(status(AcpId.Goose, { ...NONE, disabled: ['proj'], disabledUser: ['global'] })).toMatchObject({ proj: McpStatus.Disabled, global: McpStatus.Disabled });
  });
});
