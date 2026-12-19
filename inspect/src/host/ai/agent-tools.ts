import type { AcpId } from './acp-agents';
import { SkillLoad, type AgentTools } from './agent-tools-types';
import { listMcp } from './mcp/mcp-plan';
import { loadMcpOf } from './mcp/mcp-sources';
import { loadsNatively } from './skills/skill-brief';
import { SkillScope } from './skills/skill-files';
import { allSkills } from './skills/skill-index';

export const agentTools = async (agent: AcpId, home: string, projects: string[]): Promise<AgentTools> => {
  const [project] = projects;
  const skills = (await allSkills(home, projects)).map((skill) => ({
    name: skill.name,
    where: skill.scope === SkillScope.User ? `~/${skill.dir}` : skill.dir,
    load: loadsNatively(agent, skill, project) ? SkillLoad.Itself : SkillLoad.Listed
  }));
  const loaded = await loadMcpOf(home, projects);

  return { agent, skills, mcp: listMcp(agent, loaded.entries, loaded.approvals) };
};
