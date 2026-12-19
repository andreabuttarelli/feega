import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { McpScope } from './mcp-types';
import { loadMcp, loadMcpOf } from './mcp-sources';

const made: string[] = [];

const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-mcp-'));
  made.push(dir);

  return dir;
};

const put = (root: string, path: string, content: unknown) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), typeof content === 'string' ? content : JSON.stringify(content));
};

const stdio = (command: string) => ({ command, args: [] });

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('loadMcp', () => {
  it('reads project files and every user config, tagging scope and source', async () => {
    const home = folder();
    const project = folder();
    put(project, '.mcp.json', { mcpServers: { p1: stdio('p1') } });
    put(project, '.cursor/mcp.json', { mcpServers: { p2: stdio('p2') } });
    put(project, '.vscode/mcp.json', { servers: { p3: stdio('p3') } });
    put(home, '.claude.json', { mcpServers: { u1: stdio('u1') }, projects: { [project]: { mcpServers: { l1: stdio('l1') } } } });
    put(home, 'Library/Application Support/Claude/claude_desktop_config.json', { mcpServers: { u2: stdio('u2') } });
    put(home, '.codex/config.toml', '[mcp_servers.u3]\ncommand = "u3"\n');
    put(home, '.cursor/mcp.json', { mcpServers: { u4: stdio('u4') } });
    put(home, '.codeium/windsurf/mcp_config.json', { mcpServers: { u5: stdio('u5') } });
    put(home, '.gemini/settings.json', { mcpServers: { u6: stdio('u6') } });
    put(home, '.config/zed/settings.json', { context_servers: { u7: stdio('u7') } });
    put(home, 'Library/Application Support/Code/User/settings.json', { mcp: { servers: { u8: stdio('u8') } } });

    const { entries } = await loadMcp(home, project);

    expect(entries.map((e) => [e.name, e.scope])).toEqual([
      ['p1', McpScope.Project],
      ['p2', McpScope.Project],
      ['p3', McpScope.Project],
      ['l1', McpScope.Local],
      ['u1', McpScope.User],
      ['u2', McpScope.User],
      ['u3', McpScope.User],
      ['u4', McpScope.User],
      ['u5', McpScope.User],
      ['u6', McpScope.User],
      ['u7', McpScope.User],
      ['u8', McpScope.User]
    ]);
    expect(entries.find((e) => e.name === 'u3')?.source).toBe('~/.codex/config.toml');
    expect(entries.find((e) => e.name === 'p1')?.source).toBe('.mcp.json');
  });

  it('reads the approvals Claude Code keeps for the project', async () => {
    const home = folder();
    const project = folder();
    put(home, '.claude.json', { projects: { [project]: { enabledMcpjsonServers: ['p1'], disabledMcpjsonServers: ['p2'], disabledMcpServers: ['u1'] } } });
    put(project, '.claude/settings.local.json', { enabledMcpjsonServers: ['p4'], enableAllProjectMcpServers: true });

    const { approvals } = await loadMcp(home, project);

    expect(approvals).toEqual({ enabled: ['p1', 'p4'], disabled: ['p2'], disabledUser: ['u1'], all: true });
  });

  it('finds nothing and does not fail when no config exists', async () => {
    expect(await loadMcp(folder(), folder())).toEqual({ entries: [], approvals: { enabled: [], disabled: [], disabledUser: [], all: false } });
  });
});

describe('loadMcpOf', () => {
  it('reads the servers of every project of a workspace, the current one first, each name once', async () => {
    const home = folder();
    const landing = folder();
    const app = folder();
    put(landing, '.mcp.json', { mcpServers: { shared: stdio('from-landing'), l: stdio('l') } });
    put(app, '.mcp.json', { mcpServers: { shared: stdio('from-app'), a: stdio('a') } });
    put(home, '.claude.json', { projects: { [app]: { enabledMcpjsonServers: ['a'] } } });

    const loaded = await loadMcpOf(home, [landing, app]);

    expect(loaded.entries.map((entry) => entry.name).sort()).toEqual(['a', 'l', 'shared']);
    expect(loaded.entries.find((entry) => entry.name === 'shared')?.command).toBe('from-landing');
    expect(loaded.approvals.enabled).toEqual(['a']);
  });
});
