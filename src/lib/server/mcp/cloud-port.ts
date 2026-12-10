import { can, OrgAction, type OrgRole } from '$lib/org-roles';
import { projectPathOf } from '$lib/projects/paths';
import { CloudAction, PlanRefusal, refusalFor, type Plan } from '$lib/server/cloud/plan';
import type { Caller, CloudLink, CloudPort, ProjectInfo } from './ports';

export type CloudFacts = { role: OrgRole; plan: Plan };

export type CloudPortDeps = { origin: string; factsOf: (project: ProjectInfo, caller: Caller) => Promise<CloudFacts | null> };

const DEFAULT_BRANCH = 'main';
const SESSION_PATH = '/s';
const TEAM_PATH = '/app/team';

const NOT_A_MEMBER = 'You are not a member of the team of this project.';
const NO_REPO = 'This project has no GitHub repo, so it cannot open in Feega Cloud. Push it to GitHub from Feega first.';

const REFUSAL_TEXT: Record<PlanRefusal, (origin: string) => string> = {
  [PlanRefusal.SeatsRequired]: (origin) => `Feega Cloud needs a paid plan: this team has more than one editor. The team owner can subscribe at ${origin}${TEAM_PATH}.`,
  [PlanRefusal.TeamRequired]: (origin) => `Feega Cloud needs a Feega team plan. See ${origin}${TEAM_PATH}.`,
  [PlanRefusal.CloudRequired]: (origin) => `This needs a paid Feega Cloud plan. See ${origin}${TEAM_PATH}.`
};

export function cloudPortOf({ origin, factsOf }: CloudPortDeps): CloudPort {
  return {
    liveLink: (session) => `${origin}${SESSION_PATH}/${session}`,
    link: async (project, caller): Promise<CloudLink> => {
      const facts = await factsOf(project, caller);
      if (!facts) {
        return { ok: false, reason: NOT_A_MEMBER };
      }
      if (!project.repo) {
        return { ok: false, reason: NO_REPO };
      }

      const refusal = can(facts.role, OrgAction.Edit) ? refusalFor(facts.plan, CloudAction.UseCloud, facts.role) : null;
      if (refusal) {
        return { ok: false, reason: REFUSAL_TEXT[refusal](origin) };
      }

      return { ok: true, url: `${origin}${projectPathOf(project.repo)}?${new URLSearchParams({ ref: project.branch ?? DEFAULT_BRANCH })}` };
    }
  };
}
