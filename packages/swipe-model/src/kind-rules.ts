export enum CardKind {
  PageChange = 'page-change',
  ContentChange = 'content-change',
  AgentWork = 'agent-work',
  Problem = 'problem',
  Outside = 'outside',
  Offer = 'offer'
}

export enum Tier {
  Broken = 0,
  Waiting = 1,
  Idea = 2
}

export enum Risk {
  Safe = 'safe',
  LeavesComputer = 'leaves-computer',
  Permanent = 'permanent'
}

export enum Decision {
  Yes = 'yes',
  No = 'no',
  Change = 'change',
  Later = 'later'
}

type KindRule = { tier: Tier; risk: Risk; groupable: boolean; yesUndoable: boolean };

export const KIND_RULES: Record<CardKind, KindRule> = {
  [CardKind.Problem]: { tier: Tier.Broken, risk: Risk.Safe, groupable: true, yesUndoable: true },
  [CardKind.Outside]: { tier: Tier.Waiting, risk: Risk.LeavesComputer, groupable: false, yesUndoable: false },
  [CardKind.AgentWork]: { tier: Tier.Waiting, risk: Risk.Safe, groupable: true, yesUndoable: true },
  [CardKind.ContentChange]: { tier: Tier.Idea, risk: Risk.Safe, groupable: true, yesUndoable: true },
  [CardKind.Offer]: { tier: Tier.Idea, risk: Risk.Safe, groupable: true, yesUndoable: false },
  [CardKind.PageChange]: { tier: Tier.Idea, risk: Risk.Safe, groupable: true, yesUndoable: true }
};
