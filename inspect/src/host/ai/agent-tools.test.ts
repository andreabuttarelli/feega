import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AcpId } from './acp-agents';
import { McpStatus } from './mcp/mcp-types';
import { SkillLoad } from './agent-tools-types';
import { agentTools } from './agent-tools';

const made: string[] = [];

const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-tools-'));
  made.push(dir);

  return dir;
};

const put = (root: string, path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('what an agent has loaded', () => {
  it('lists each skill with where it is and whether the agent loads it or Feega lists it', async () => {
    const home = folder();
    const project = folder();
    put(home, '.claude/skills/mine/SKILL.md', '---\nname: mine\ndescription: d\n---\n');
    put(project, '.codex/skills/own/SKILL.md', '---\nname: own\ndescription: d\n---\n');

    const claude = await agentTools(AcpId.Claude, home, [project]);
    const codex = await agentTools(AcpId.Codex, home, [project]);

    expect(claude.skills.map((s) => [s.name, s.where, s.load])).toEqual([['mine', '~/.claude/skills', SkillLoad.Itself], ['own', '.codex/skills', SkillLoad.Listed]]);
    expect(codex.skills.map((s) => [s.name, s.load])).toEqual([['mine', SkillLoad.Listed], ['own', SkillLoad.Itself]]);
  });

  it('lists the MCP servers with their source and status, and none of their secrets', async () => {
    const home = folder();
    const project = folder();
    put(project, '.mcp.json', JSON.stringify({ mcpServers: { db: { command: 'db', env: { TOKEN: 'secret' } } } }));

    const tools = await agentTools(AcpId.Goose, home, [project]);

    expect(tools.mcp).toMatchObject([{ name: 'db', source: '.mcp.json', status: McpStatus.NeedsApproval }]);
    expect(JSON.stringify(tools)).not.toContain('secret');
  });
});
