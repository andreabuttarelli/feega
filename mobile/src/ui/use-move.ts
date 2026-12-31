import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../app-state';
import { startThere } from '../cloud/use-wake';
import { Home, type ProjectRow } from '../projects';
import { CLOUD_CHATS } from '../state/cloud-chats';
import { newMid } from '../state/first-message';
import { EMPTY_MOVE, MovePhase, moveRunner, type MoveState } from '../state/move-queue';
import { book } from '../transport/trail-book';
import { useTransport } from '../transport/context';
import type { Item, StartTarget } from '../transport/types';

type Config<M> = {
  from: string;
  items: Item[];
  target: StartTarget | null;
  projects: ProjectRow[];
  send: (chat: string, message: M) => Promise<void>;
  onUnsent: (message: M, error: unknown) => void;
};

export function useMove<M>(trail: string, { from, items, target, projects, send, onUnsent }: Config<M>) {
  const transport = useTransport();
  const { api, enterProject } = useApp();
  const [state, setState] = useState<MoveState>(EMPTY_MOVE);
  const lastRef = useRef<{ from: string; to: string; items: Item[] } | null>(null);
  const latest = useRef({ transport, api, enterProject, projects, target, send, onUnsent });
  latest.current = { transport, api, enterProject, projects, target, send, onUnsent };

  const runnerRef = useRef<ReturnType<typeof moveRunner<M>> | null>(null);
  const currentTrail = useRef(trail);
  if (runnerRef.current === null || currentTrail.current !== trail) {
    currentTrail.current = trail;
    runnerRef.current = moveRunner<M>({
      trails: book,
      trail,
      start: async (project, text) => {
        const now = latest.current;
        const mid = newMid();
        const cloudRow = CLOUD_CHATS ? now.projects.find((row) => row.name === project && row.where === Home.Cloud) : undefined;
        if (cloudRow) {
          return startThere(cloudRow, now, text, mid);
        }

        const startTarget: StartTarget = { ...(now.target ?? { provider: '' }), project };

        return now.transport.start(text, startTarget, { context: null, files: [], mid });
      },
      send: (chat, message) => latest.current.send(chat, message),
      onChange: setState,
      onUnsent: (message, error) => latest.current.onUnsent(message, error)
    });
  }

  useEffect(() => {
    setState(EMPTY_MOVE);
  }, [trail]);

  const to = useCallback(
    (project: string) => {
      if (!project || project === from) {
        return;
      }

      lastRef.current = { from, to: project, items };
      void runnerRef.current!.move(from, project, items);
    },
    [from, items]
  );

  const retry = useCallback(() => {
    const last = lastRef.current;
    if (!last) {
      return;
    }

    void runnerRef.current!.move(last.from, last.to, last.items);
  }, []);

  const holdOrSend = useCallback((message: M): Promise<void> | null => runnerRef.current!.holdOrSend(message), []);

  return {
    to,
    retry,
    holdOrSend,
    phase: state.phase,
    target: state.target,
    from: state.from,
    failure: state.failure,
    opening: state.phase === MovePhase.Opening
  };
}
