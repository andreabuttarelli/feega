export enum AgentState {
  Active = 'active',
  Hidden = 'hidden',
  Off = 'off'
}

export enum Reach {
  InRail = 'inRail',
  Callable = 'callable',
  StartsAlone = 'startsAlone',
  Openable = 'openable'
}

export type Reaches = Record<Reach, boolean>;

export const STATES: Record<AgentState, Reaches> = {
  [AgentState.Active]: { inRail: true, callable: true, startsAlone: true, openable: true },
  [AgentState.Hidden]: { inRail: false, callable: true, startsAlone: true, openable: true },
  [AgentState.Off]: { inRail: false, callable: false, startsAlone: false, openable: true }
};

type Stateful = { name?: string; state?: AgentState };

const KNOWN = new Set<string>(Object.values(AgentState));

export const parseState = (raw: string | undefined): AgentState => (raw && KNOWN.has(raw) ? (raw as AgentState) : AgentState.Active);

export const stateOf = (agent: Stateful): AgentState => agent.state ?? AgentState.Active;

export const allows = (agent: Stateful, reach: Reach): boolean => STATES[stateOf(agent)][reach];

export const refusalOf = (agent: Stateful & { name: string }, reach: Reach): string | null => (allows(agent, reach) ? null : `${agent.name} is ${stateOf(agent)} and not available. Ask the user to turn it on.`);
