import { describe, expect, it } from 'vitest';
import { Hold } from './hold-policy';
import { processHolder } from './process-holder';

const fakeSpawn = () => {
  const log = { started: [] as string[][], killed: 0, onError: null as null | (() => void), unref: 0 };
  const spawn = (file: string, args: string[]) => {
    log.started.push([file, ...args]);

    return {
      kill: () => (log.killed++, true),
      on: (event: string, handler: () => void) => (event === 'error' && (log.onError = handler), undefined as never),
      unref: () => void log.unref++
    };
  };

  return { log, spawn };
};

describe('processHolder', () => {
  it('starts the system command bound to the process and kills it on release', () => {
    const { log, spawn } = fakeSpawn();
    const release = processHolder({ platform: 'darwin', pid: 7, spawn }).hold(Hold.Turn);

    expect(log.started).toEqual([['caffeinate', '-i', '-w', '7']]);
    expect(log.unref).toBe(1);

    release();

    expect(log.killed).toBe(1);
  });

  it('says so when the platform has no way', () => {
    const { log, spawn } = fakeSpawn();
    const said: string[] = [];
    const release = processHolder({ platform: 'freebsd', pid: 7, spawn, failed: (why) => said.push(why) }).hold(Hold.Turn);
    release();

    expect(log.started).toEqual([]);
    expect(said).toEqual(['Keeping the computer awake is not supported on freebsd.']);
  });

  it('says so when the command is missing', () => {
    const { log, spawn } = fakeSpawn();
    const said: string[] = [];
    processHolder({ platform: 'linux', pid: 7, spawn, failed: (why) => said.push(why) }).hold(Hold.Turn);
    log.onError?.();

    expect(said).toEqual(['Feega could not run systemd-inhibit, so it cannot keep this computer awake.']);
  });
});
