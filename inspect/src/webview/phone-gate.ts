export enum Where {
  Cloud = 'cloud',
  Computer = 'computer'
}

export enum GateAction {
  Edit = 'edit',
  Credits = 'credits'
}

export type Gate = { title: string; line: string; button: { label: string; action: GateAction } };

type Facts = { where: Where; noAgent: boolean; outOfCredits: boolean };

const CREDITS_GATE: Gate = {
  title: "You used this month's credits",
  line: 'Add credits to keep going. Your message is kept.',
  button: { label: 'add credits', action: GateAction.Credits }
};

const NO_AGENT_GATES: Record<Where, Gate | null> = {
  [Where.Cloud]: {
    title: "Your agent can't answer here yet",
    line: 'Meanwhile you can edit by touch.',
    button: { label: 'edit by touch', action: GateAction.Edit }
  },
  [Where.Computer]: null
};

export const phoneGate = ({ where, noAgent, outOfCredits }: Facts): Gate | null => {
  if (noAgent && NO_AGENT_GATES[where] === null) {
    return null;
  }
  if (outOfCredits) {
    return CREDITS_GATE;
  }

  return noAgent ? NO_AGENT_GATES[where] : null;
};
