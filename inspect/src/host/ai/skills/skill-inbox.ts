import { SkillDecision } from '../../../messages';
import { acceptProposal, dismissProposal, proposedSkills, type ProposedSkill } from './skill-proposals';

export type SkillInboxDeps = { root: () => string; show: (skills: ProposedSkill[]) => void; fail: (text: string) => void };

export const skillInbox = ({ root, show, fail }: SkillInboxDeps) => {
  const refresh = async () => show(await proposedSkills(root()));

  const decisions: Record<SkillDecision, (name: string) => Promise<void>> = {
    [SkillDecision.Accept]: (name) => acceptProposal(root(), name),
    [SkillDecision.Dismiss]: (name) => dismissProposal(root(), name)
  };

  const decide = async (name: string, decision: SkillDecision) => {
    await decisions[decision](name).catch((error: Error) => fail(error.message));
    await refresh();
  };

  return { refresh, decide };
};
