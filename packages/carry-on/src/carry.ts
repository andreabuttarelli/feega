import { gitBusy } from './busy';
import { Consent } from './consent';
import { runWorker } from './runner';
import { carryScheduler, type CarryScheduler } from './scheduler';
import type { SnapshotBody } from './wire';

export enum Sent {
  Saved = 'saved',
  TryLater = 'try-later',
  Refused = 'refused'
}

export type CarryPorts = {
  cwd: string;
  gitDir: string;
  launch: string[];
  project: () => string | null;
  place: string;
  consent: () => Consent;
  base: () => Promise<string | null>;
  send: (body: SnapshotBody) => Promise<Sent>;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
};

export function startCarry(ports: CarryPorts): CarryScheduler {
  let seenTree: string | null = null;

  async function once(signal: AbortSignal): Promise<void> {
    if (ports.consent() !== Consent.On) {
      return;
    }

    const project = ports.project();
    if (!project) {
      return;
    }

    const answer = await runWorker(ports.launch, { cwd: ports.cwd, base: await ports.base(), project, place: ports.place, previousTree: seenTree }, signal);
    if (!answer.body) {
      return;
    }

    const sent = await ports.send(answer.body);
    if (sent === Sent.TryLater) {
      throw new Error('carry-on not saved yet');
    }
    if (sent === Sent.Saved) {
      seenTree = answer.tree;
    }
  }

  return carryScheduler({ setTimer: ports.setTimer, clearTimer: ports.clearTimer, busy: () => gitBusy(ports.gitDir), run: once });
}
