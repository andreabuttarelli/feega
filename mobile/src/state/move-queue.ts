import { moveChat } from '../transport/move-chat';
import type { Trails } from '../transport/trails';
import type { Item } from '../transport/types';

export enum MovePhase {
  Idle = 'idle',
  Opening = 'opening',
  Failed = 'failed'
}

export type MoveState = { phase: MovePhase; target: string; from: string; failure: string };

export const EMPTY_MOVE: MoveState = { phase: MovePhase.Idle, target: '', from: '', failure: '' };

export const failLine = (target: string, from: string): string => `Could not open ${target}. Still in ${from}.`;

export type RunnerConfig<M> = {
  trails: Trails;
  trail: string;
  start: (project: string, text: string) => Promise<string>;
  send: (chat: string, message: M) => Promise<void>;
  onChange: (state: MoveState) => void;
  onUnsent: (message: M, error: unknown) => void;
};

export function moveRunner<M>({ trails, trail, start, send, onChange, onUnsent }: RunnerConfig<M>) {
  let state: MoveState = EMPTY_MOVE;
  let waiting: M[] = [];

  const update = (next: MoveState): void => {
    state = next;
    onChange(state);
  };

  const flush = async (chat: string): Promise<void> => {
    while (waiting.length > 0) {
      const batch = waiting;
      waiting = [];

      for (const message of batch) {
        await send(chat, message).catch((error) => onUnsent(message, error));
      }
    }
  };

  const currentChat = (): string => {
    const found = trails.of(trail);
    if (!found || found.legs.length === 0) {
      return trail;
    }

    return found.legs[found.legs.length - 1].chat;
  };

  return {
    state: (): MoveState => state,
    isMoving: (): boolean => state.phase === MovePhase.Opening,
    holdOrSend(message: M): Promise<void> | null {
      if (state.phase === MovePhase.Opening) {
        waiting.push(message);

        return null;
      }

      return send(currentChat(), message);
    },
    async move(from: string, to: string, items: Item[], ask?: string): Promise<string | null> {
      update({ phase: MovePhase.Opening, target: to, from, failure: '' });

      const chat = await moveChat({ trails, trail, to, start, items, ask }).catch(() => null);
      await flush(chat ?? currentChat());
      update(chat === null ? { phase: MovePhase.Failed, target: to, from, failure: failLine(to, from) } : EMPTY_MOVE);

      return chat;
    },
    clear(): void {
      update(EMPTY_MOVE);
    }
  };
}
