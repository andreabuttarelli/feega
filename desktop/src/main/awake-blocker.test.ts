import { describe, expect, it } from 'vitest';
import { awakeBlocker } from './awake-blocker';

const rig = () => {
  const log = { started: 0, stopped: [] as number[] };
  const blocker = awakeBlocker({ start: () => ++log.started, stop: (id) => void log.stopped.push(id) });

  return { log, blocker };
};

describe('awakeBlocker', () => {
  it('starts the power save blocker on hold and stops it on release', () => {
    const { log, blocker } = rig();

    expect(blocker.heard('feega-awake hold')).toBe(true);
    expect(blocker.heard('feega-awake release')).toBe(true);

    expect(log).toEqual({ started: 1, stopped: [1] });
  });

  it('starts only one blocker for a repeated hold', () => {
    const { log, blocker } = rig();
    blocker.heard('feega-awake hold');
    blocker.heard('feega-awake hold');

    expect(log.started).toBe(1);
  });

  it('stops the blocker when the process that asked is gone', () => {
    const { log, blocker } = rig();
    blocker.heard('feega-awake hold');
    blocker.end();
    blocker.end();

    expect(log.stopped).toEqual([1]);
  });

  it('lets other lines through', () => {
    const { log, blocker } = rig();

    expect(blocker.heard('feega: editor ready on http://127.0.0.1:1')).toBe(false);
    expect(log.started).toBe(0);
  });
});
