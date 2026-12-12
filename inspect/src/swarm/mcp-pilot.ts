import { ActionKind, type Action, type Pilot, type Say, type Turn } from './types';
import type { Move } from './types';

type Waiting = { resolve: (move: Move) => void; say: Say };

export type McpPilot = Pilot & { deliver: (persona: string, action: Action) => void; release: () => void };

export function mcpPilot(offer: (turn: Turn) => void): McpPilot {
  const waiting = new Map<string, Waiting>();

  return {
    decide: (turn, say) =>
      new Promise<Move>((resolve) => {
        waiting.set(turn.persona.id, { resolve, say });
        offer(turn);
      }),
    deliver(persona, action) {
      const asked = waiting.get(persona);
      if (!asked) {
        return;
      }
      if (action.kind === ActionKind.Note) {
        void asked.say(action.text, action.severity);

        return;
      }
      waiting.delete(persona);
      asked.resolve(action);
    },
    release() {
      for (const [, asked] of waiting) {
        asked.resolve({ kind: ActionKind.Done, success: false, summary: 'The agent stopped answering' });
      }
      waiting.clear();
    }
  };
}
