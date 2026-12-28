import { ProposalState, type Proposal } from '../transport/types';

export enum Reach {
  Ready = 'ready',
  Offline = 'offline',
  Unknown = 'unknown'
}

export type EditorLink = { reach: Reach.Ready | Reach.Offline; host: string } | { reach: Reach.Unknown };

type Computer = { id: string; online: boolean };

const SOURCE_SEPARATOR = '|';

export function editorFor(chat: string, computers: Computer[]): EditorLink {
  const cut = chat.indexOf(SOURCE_SEPARATOR);
  const computer = cut < 0 ? undefined : computers.find((one) => one.id === chat.slice(0, cut));

  if (!computer) {
    return { reach: Reach.Unknown };
  }

  return { reach: computer.online ? Reach.Ready : Reach.Offline, host: computer.id };
}

export const unlookedChanges = (proposals: Proposal[], chat: string): number => proposals.filter((one) => one.chat === chat && one.state === ProposalState.Ready).length;

export function changedSince(proposals: Proposal[], chat: string, updatedAt: number, lookedAt: number | undefined): boolean {
  if (unlookedChanges(proposals, chat) > 0) {
    return true;
  }

  const touched = proposals.some((one) => one.chat === chat);

  return touched && lookedAt !== undefined && updatedAt > lookedAt;
}
