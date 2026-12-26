import { router } from 'expo-router';
import { useRef, useState } from 'react';
import type { LimitPayload } from '../../../packages/cloud-limit/src';
import { progressOf, type Memory } from '../../../packages/opening-progress/src';
import { useApp } from '../app-state';
import type { Opening } from '../editor/opening';
import { Result, SLOW_LINE, openCloud, realClock, stopMachine } from './open';
import { stepsOfStage } from './steps';

export type Line = { id: string; line: string };

export type Ready = (sid: string) => void;

export type Shown = { id: string; name: string; opening: Opening; failure: string | null; limit: LimitPayload | null };

const FIRST_WORDS = 'waking it up';

export function useOpenCloud() {
  const { api, setProject } = useApp();
  const [shown, setShown] = useState<Shown | null>(null);
  const busy = useRef(false);
  const cancelled = useRef(false);
  const chosen = useRef<string | undefined>(undefined);

  const cancel = () => {
    cancelled.current = true;
    setShown(null);
  };

  const open = async (project: { id: string; name: string }, onReady?: Ready, app?: string) => {
    const current = api();
    if (!current) {
      router.push('/login');

      return;
    }

    if (busy.current) {
      return;
    }

    busy.current = true;
    cancelled.current = false;
    chosen.current = app;
    let stage: string | null = null;
    let stageSince = realClock.now();
    let memory: Memory | null = null;
    let slow = false;

    const show = (failure: string | null, limit: LimitPayload | null = null) => {
      const progress = progressOf({ steps: stepsOfStage(stage, stageSince), nowMs: realClock.now(), memory });
      memory = progress.memory;
      setShown({ id: project.id, name: project.name, failure, limit, opening: { words: slow ? SLOW_LINE : progress.label || FIRST_WORDS, progress: progress.fraction, percent: progress.percent } });
    };

    show(null);
    try {
      const outcome = await openCloud({
        api: current,
        projectId: project.id,
        app,
        say: (text) => {
          slow = text === SLOW_LINE;
          show(null);
        },
        stage: (next) => {
          if (next !== stage) {
            stage = next;
            stageSince = realClock.now();
          }
          show(null);
        },
        cancelled: () => cancelled.current,
        clock: realClock
      });

      if (outcome.result === Result.Cancelled) {
        return;
      }

      if (outcome.result === Result.NeedsPlan) {
        setShown(null);
        router.push('/paywall');

        return;
      }

      if (outcome.result === Result.Ready) {
        setShown(null);
        setProject(project.name);
        if (onReady) {
          onReady(outcome.sid);

          return;
        }

        router.push({ pathname: '/editor', params: { sid: outcome.sid, name: project.name, project: project.id } });

        return;
      }

      show(outcome.line, 'limit' in outcome ? (outcome.limit ?? null) : null);
    } finally {
      busy.current = false;
    }
  };

  const freeUp = async (machineId: string) => {
    const current = api();
    if (!current || !shown) {
      return;
    }

    await stopMachine(current, machineId);
    await open({ id: shown.id, name: shown.name }, undefined, chosen.current);
  };

  return { open, cancel, freeUp, shown };
}
