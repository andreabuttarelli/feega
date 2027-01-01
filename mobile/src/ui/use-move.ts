import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../app-state';
import { startThere } from '../cloud/use-wake';
import { Home, type ProjectRow } from '../projects';
import { CLOUD_CHATS } from '../state/cloud-chats';
import { EMPTY_MOVE, MovePhase, moveRunner, type MoveState } from '../state/move-queue';
import { book } from '../transport/trail-book';
import { useTransport } from '../transport/context';
import type { Attach, Item, StartTarget } from '../transport/types';

export type Moving = { text: string; attach: Attach };

type Config<M> = {
  from: string;
  target: StartTarget | null;
  projects: ProjectRow[];
  send: (chat: string, message: M) => Promise<void>;
  onUnsent: (messages: M[], error: unknown) => void;
};

export function useMove<M extends Moving>(trail: string, { from, target, projects, send, onUnsent }: Config<M>) {
  const transport = useTransport();
  const { api, enterProject } = useApp();
  const [state, setState] = useState<MoveState>(EMPTY_MOVE);
  const latest = useRef({ transport, api, enterProject, projects, target, send, onUnsent });
  latest.current = { transport, api, enterProject, projects, target, send, onUnsent };

  const runnerRef = useRef<ReturnType<typeof moveRunner<M>> | null>(null);
  const currentTrail = useRef(trail);
  if (runnerRef.current === null || currentTrail.current !== trail) {
    currentTrail.current = trail;
    runnerRef.current = moveRunner<M>({
      trails: book,
      trail,
      start: async (project, text, { attach }) => {
        const now = latest.current;
        const cloudRow = CLOUD_CHATS ? now.projects.find((row) => row.name === project && row.where === Home.Cloud) : undefined;
        if (cloudRow) {
          return startThere(cloudRow, now, text, attach);
        }

        const startTarget: StartTarget = { ...(now.target ?? { provider: '' }), project };

        return now.transport.start(text, startTarget, attach);
      },
      send: (chat, message) => latest.current.send(chat, message),
      onChange: setState,
      onUnsent: (messages, error) => latest.current.onUnsent(messages, error)
    });
  }

  useEffect(() => {
    setState(EMPTY_MOVE);
  }, [trail]);

  return {
    choose: useCallback((project: string) => runnerRef.current!.choose(from, project), [from]),
    leaving: useCallback(() => runnerRef.current!.leaving(), []),
    holdOrSend: useCallback((message: M, items: Item[]) => runnerRef.current!.holdOrSend(message, items), []),
    phase: state.phase,
    target: state.target,
    failure: state.failure,
    bound: state.phase === MovePhase.Chosen || state.phase === MovePhase.Opening
  };
}
