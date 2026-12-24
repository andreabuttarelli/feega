export enum Where {
  Cloud = 'cloud',
  Computer = 'computer'
}

export enum GateAction {
  Help = 'help',
  Edit = 'edit',
  Credits = 'credits'
}

export type Gate = { title: string; line: string; button: { label: string; action: GateAction } };

type Facts = { where: Where; noAgent: boolean; outOfCredits: boolean };

export const HELP_URL = 'https://docs.feega.app/more/chat-with-your-agent/';

const CREDITS_GATE: Gate = {
  title: "You used this month's credits",
  line: 'Add credits to keep going. Your message is kept.',
  button: { label: 'add credits', action: GateAction.Credits }
};

const NO_AGENT_GATES: Record<Where, Gate> = {
  [Where.Cloud]: {
    title: "Feego can't answer here yet",
    line: 'Meanwhile you can edit by touch.',
    button: { label: 'edit by touch', action: GateAction.Edit }
  },
  [Where.Computer]: {
    title: 'Feego needs a hand from your computer',
    line: 'Connect Claude or ChatGPT on your computer, then come back.',
    button: { label: 'how to do it', action: GateAction.Help }
  }
};

export const phoneGate = ({ where, noAgent, outOfCredits }: Facts): Gate | null => {
  if (outOfCredits) {
    return CREDITS_GATE;
  }

  return noAgent ? NO_AGENT_GATES[where] : null;
};
