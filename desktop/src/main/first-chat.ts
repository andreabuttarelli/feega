import { LEAD, rolePrompt } from '../../../inspect/src/agents/agent-def';
import type { ChatRecord } from '../../../inspect/src/host/ai/ai-chat';
import type { AcpId } from '../../../inspect/src/host/ai/acp-agents';
import { ItemKind, type Item } from '../../../inspect/src/host/ai/transcript';
import type { Line } from '../../../inspect/src/webview/home/home-bridge';

const TITLE_CHARS = 60;

export const itemsOf = (lines: Line[]): Item[] => lines.map((line) => (line.from === 'you' ? { kind: ItemKind.User, text: line.text, context: null } : { kind: ItemKind.Agent, text: line.text }));

export const recordOf = (lines: Line[], agent: string | null, now: number): ChatRecord | null => {
  const first = lines.find((line) => line.from === 'you');
  if (!first) {
    return null;
  }

  return { id: `start-${now.toString(36)}`, agent: (agent ?? LEAD.provider) as AcpId, slug: LEAD.slug, role: rolePrompt(LEAD), title: first.text.slice(0, TITLE_CHARS), createdAt: now, updatedAt: now, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: itemsOf(lines) };
};
