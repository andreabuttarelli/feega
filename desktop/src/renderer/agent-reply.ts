import { ActionId, type Candidate, type Step } from './intent';

export type AgentReply = { kind: 'do'; step: Step } | { kind: 'say'; text: string };

export const AGENT_ACTIONS = Object.values(ActionId);

const MAX_SAY = 240;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export const agentBrief = (candidates: Candidate[]) => ({ actions: AGENT_ACTIONS, projects: candidates.map((one) => ({ key: one.key, name: one.name })), answer: { action: 'one of actions, or null', arg: 'project key, path, link or idea', say: 'two lines at most' } });

export const parseAgentReply = (raw: string, candidates: Candidate[]): AgentReply | null => {
  let data: unknown;
  try {
    data = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  } catch {
    return null;
  }
  if (!isRecord(data)) {
    return null;
  }
  const action = AGENT_ACTIONS.find((one) => one === data.action);
  if (action) {
    const arg = typeof data.arg === 'string' ? data.arg : '';
    const project = candidates.find((one) => one.key === arg);
    if (action === ActionId.OpenProject && !project) {
      return null;
    }

    return { kind: 'do', step: { action, arg, label: project?.name ?? arg, follow: typeof data.follow === 'string' ? data.follow : '' } };
  }

  return typeof data.say === 'string' && data.say.trim().length > 0 ? { kind: 'say', text: data.say.trim().slice(0, MAX_SAY) } : null;
};
