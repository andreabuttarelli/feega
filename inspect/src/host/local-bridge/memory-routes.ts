import { Scope } from '../../memory/memory-log';
import { OpKind, type Op } from '../../memory/memory-ops';
import { Outcome, type Listed, type MemoryAsk, type Reply } from '../memory/memory-host';

export type MemoryState = { write: (ask: MemoryAsk) => Promise<Reply>; list: (ask: { chat: string; scope: Scope }) => Promise<Listed> };

const BAD_CALL = 'A memory call needs a chat, a scope of shared or agent, and an action of remember, update or forget with the words it needs: text to remember, match to find a note.';
const BAD_LIST = 'Listing memory needs a chat and a scope of shared or agent.';

type Body = { chat?: unknown; scope?: unknown; action?: unknown; text?: unknown; match?: unknown };

const scopeOf = (value: unknown): Scope | null => (Object.values(Scope) as unknown[]).includes(value) ? (value as Scope) : null;

const wordsOf = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);

function opOf({ action, text, match }: Body): Op | null {
  const said = wordsOf(text);
  const found = wordsOf(match);

  switch (action) {
    case OpKind.Remember:
      return said ? { kind: OpKind.Remember, text: said } : null;
    case OpKind.Update:
      return said && found ? { kind: OpKind.Update, match: found, text: said } : null;
    case OpKind.Forget:
      return found ? { kind: OpKind.Forget, match: found } : null;
    default:
      return null;
  }
}

export const memoryRoutes = (state: MemoryState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/memory/write': async (_query, raw) => {
    const body = (raw ?? {}) as Body;
    const scope = scopeOf(body.scope);
    const op = opOf(body);
    if (typeof body.chat !== 'string' || !body.chat || !scope || !op) {
      return { outcome: Outcome.Refused, note: BAD_CALL };
    }

    return state.write({ chat: body.chat, scope, op });
  },
  '/memory/list': async (query) => {
    const scope = scopeOf(query.get('scope'));
    const chat = query.get('chat');

    return chat && scope ? state.list({ chat, scope }) : { error: BAD_LIST };
  }
});
