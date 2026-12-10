import type { ChildProcess } from 'node:child_process';
import { ServerAction, type DevStop } from '../messages';

export type Exit = { code: number | null; signal: NodeJS.Signals | null };

export enum StopNext {
  Restarting = 'restarting',
  GaveUp = 'gave-up',
  Attached = 'attached'
}

type StopRow = { detail: (why: string) => string; action: DevStop['action'] };

const HEADLINE = 'Dev server stopped';

const STOP_ROWS: Record<StopNext, StopRow> = {
  [StopNext.Restarting]: { detail: (why) => `${why}. Feega is restarting it.`, action: null },
  [StopNext.GaveUp]: { detail: (why) => `${why}. It keeps stopping, so Feega stopped restarting it.`, action: { kind: ServerAction.Start, label: 'Restart' } },
  [StopNext.Attached]: { detail: (why) => `${why}. Feega did not start this server.`, action: { kind: ServerAction.RestartUnderFeega, label: 'Let Feega start it' } }
};

export const exitText = ({ code, signal }: Exit) => (signal ? `The dev server was killed by ${signal}` : `The dev server exited with code ${code}`);

export function stopNotice(next: StopNext, why: string, output: string): DevStop {
  const row = STOP_ROWS[next];

  return { headline: HEADLINE, detail: row.detail(why), output, action: row.action };
}

export const exitReporter = (child: ChildProcess) => (then: (exit: Exit) => void) => void child.once('exit', (code, signal) => then({ code, signal }));
