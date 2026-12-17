import { ToHost, type HostMessage } from '../messages';
import { Verdict, type DeckTake } from './review-deck';

const redoText = (take: DeckTake): string => `Make another version of "${take.proposal.line}".`;

export function runMessage(verdict: Verdict, take: DeckTake, chat: string | null): HostMessage {
  const id = take.proposal.id;
  const byVerdict: Record<Verdict, HostMessage> = {
    [Verdict.Accept]: { kind: ToHost.AgentRunApprove, id },
    [Verdict.Discard]: { kind: ToHost.AgentRunReject, id },
    [Verdict.Edit]: { kind: ToHost.AgentRunEnter, id },
    [Verdict.Redo]: { kind: ToHost.AiSend, text: redoText(take), context: null, images: [], ...(chat ? { chat } : {}) }
  };

  return byVerdict[verdict];
}
