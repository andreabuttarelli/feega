import { moveChat } from '../transport/move-chat';
import type { Trails } from '../transport/trails';
import type { Item } from '../transport/types';

export enum MovePhase {
  Idle = 'idle',
  Chosen = 'chosen',
  Opening = 'opening',
  Failed = 'failed'
}

export type MoveState = { phase: MovePhase; target: string; from: string; failure: string };

export const EMPTY_MOVE: MoveState = { phase: MovePhase.Idle, target: '', from: '', failure: '' };

export const failLine = (target: string, from: string): string => `Could not open ${target}. Still in ${from}.`;

export type RunnerConfig<M> = {
  trails: Trails;
  trail: string;
  start: (project: string, text: string, message: M) => Promise<string>;
  send: (chat: string, message: M) => Promise<void>;
  onChange: (state: MoveState) => void;
  onUnsent: (messages: M[], error: unknown) => void;
};

export function moveRunner<M extends { text: string }>({ trails, trail, start, send, onChange, onUnsent }: RunnerConfig<M>) {
  let state: MoveState = EMPTY_MOVE;
  let waiting: M[] = [];

  const update = (next: MoveState): void => {
    state = next;
    onChange(state);
  };

  const flush = async (chat: string): Promise<void> => {
    for (let message = waiting.shift(); message !== undefined; message = waiting.shift()) {
      const current = message;
      await send(chat, current).catch((error) => onUnsent([current], error));
    }
  };

  const open = async (first: M, items: Item[]): Promise<void> => {
    const { target, from } = state;
    update({ phase: MovePhase.Opening, target, from, failure: '' });

    try {
      const chat = await moveChat({ trails, trail, to: target, start: (project, text) => start(project, text, first), items, ask: first.text });
      await flush(chat);
      update(EMPTY_MOVE);
    } catch (error) {
      const unsent = [first, ...waiting];
      waiting = [];
      update({ phase: MovePhase.Failed, target, from, failure: failLine(target, from) });
      onUnsent(unsent, error);
    }
  };

  return {
    leaving: (): boolean => state.phase === MovePhase.Chosen || state.phase === MovePhase.Opening,
    choose(from: string, to: string): void {
      if (state.phase === MovePhase.Opening) {
        return;
      }

      update(to === from ? EMPTY_MOVE : { phase: MovePhase.Chosen, target: to, from, failure: '' });
    },
    holdOrSend(message: M, items: Item[]): Promise<void> | null {
      if (state.phase === MovePhase.Opening) {
        waiting.push(message);

        return null;
      }

      if (state.phase === MovePhase.Chosen) {
        void open(message, items);

        return null;
      }

      state.phase === MovePhase.Failed && update(EMPTY_MOVE);

      return send(trails.of(trail)?.legs.at(-1)?.chat ?? trail, message);
    }
  };
}
