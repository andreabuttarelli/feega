import type { AcpId } from './acp-agents';
import { SkillLoad, type AgentTools } from './agent-tools-types';
import { listMcp } from './mcp/mcp-plan';
import { loadMcp } from './mcp/mcp-sources';
import { loadsNatively } from './skills/skill-brief';
import { SkillScope } from './skills/skill-files';
import { allSkills } from './skills/skill-index';

export const agentTools = async (agent: AcpId, home: string, project: string): Promise<AgentTools> => {
  const skills = (await allSkills(home, [project])).map((skill) => ({
    name: skill.name,
    where: skill.scope === SkillScope.User ? `~/${skill.dir}` : skill.dir,
    load: loadsNatively(agent, skill, project) ? SkillLoad.Itself : SkillLoad.Listed
  }));
  const loaded = await loadMcp(home, project);

  return { agent, skills, mcp: listMcp(agent, loaded.entries, loaded.approvals) };
};
