import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { ServerAction } from '../messages';
import { StopNext, exitReporter, exitText, stopNotice } from './server-stop';

describe('exitText', () => {
  it('names the exit code', () => {
    expect(exitText({ code: 1, signal: null })).toBe('The dev server exited with code 1');
  });

  it('names the signal that killed it', () => {
    expect(exitText({ code: null, signal: 'SIGKILL' })).toBe('The dev server was killed by SIGKILL');
  });
});

describe('stopNotice', () => {
  const why = 'The dev server exited with code 1';

  it('says Feega is restarting it and offers no action', () => {
    expect(stopNotice(StopNext.Restarting, why, 'Error: boom')).toEqual({ headline: 'Dev server stopped', detail: `${why}. Feega is restarting it.`, output: 'Error: boom', action: null });
  });

  it('after the cap offers a Restart', () => {
    expect(stopNotice(StopNext.GaveUp, why, '').action).toEqual({ kind: ServerAction.Start, label: 'Restart' });
    expect(stopNotice(StopNext.GaveUp, why, '').detail).toContain('keeps stopping');
  });

  it('for a server Feega did not start offers to start it under Feega', () => {
    expect(stopNotice(StopNext.Attached, 'Nothing answers on http://localhost:5173', '').action).toEqual({ kind: ServerAction.RestartUnderFeega, label: 'Let Feega start it' });
  });
});

describe('exitReporter', () => {
  it('reports the code of a dev server that dies after printing its error', async () => {
    const child = spawn('node', ['-e', "console.error('Error: boom'); process.exit(1)"]);
    const exit = await new Promise((resolve) => exitReporter(child)(resolve));

    expect(exit).toEqual({ code: 1, signal: null });
  });
});
