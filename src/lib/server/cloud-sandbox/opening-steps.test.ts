import { describe, expect, it } from 'vitest';
import { InstallPhase, factsOf, openingOf, timingOf, usualOf, type Facts } from './opening-steps';
import { SandboxState } from './states';

const NOW = 100_000;
const STARTED = 90_000;
const NO_USUAL = { files: null, installing: null, starting: null };

const facts = (over: Partial<Facts> = {}): Facts => ({ hostUp: false, install: InstallPhase.None, siteSettled: false, marks: {}, ...over });

const shape = (steps: ReturnType<typeof openingOf>) => steps?.steps.map((step) => `${step.id}:${step.state}`);

describe('the steps the loading bar shows while a machine opens', () => {
  it('waking while the machine is being made', () => {
    const opening = openingOf({ state: SandboxState.Creating, facts: null, usual: NO_USUAL, startedAtMs: STARTED });

    expect(shape(opening)).toEqual(['waking:active', 'files:todo', 'starting:todo', 'ready:todo']);
  });

  it('getting the files while the bootstrap runs, before the host is up', () => {
    const opening = openingOf({ state: SandboxState.Installing, facts: facts(), usual: NO_USUAL, startedAtMs: STARTED });

    expect(shape(opening)).toEqual(['waking:done', 'files:active', 'starting:todo', 'ready:todo']);
  });

  it('installing only once the host says it is installing, and done when it says so', () => {
    const during = openingOf({ state: SandboxState.Installing, facts: facts({ hostUp: true, install: InstallPhase.Active }), usual: NO_USUAL, startedAtMs: STARTED });
    const after = openingOf({ state: SandboxState.Starting, facts: facts({ hostUp: true, install: InstallPhase.Done }), usual: NO_USUAL, startedAtMs: STARTED });

    expect(shape(during)).toEqual(['waking:done', 'files:done', 'installing:active', 'starting:todo', 'ready:todo']);
    expect(shape(after)).toEqual(['waking:done', 'files:done', 'installing:done', 'starting:active', 'ready:todo']);
  });

  it('starting the site when the host is up and nothing needs installing', () => {
    const opening = openingOf({ state: SandboxState.Starting, facts: facts({ hostUp: true }), usual: NO_USUAL, startedAtMs: STARTED });

    expect(shape(opening)).toEqual(['waking:done', 'files:done', 'starting:active', 'ready:todo']);
  });

  it('keeps starting while the share is live but the site has not settled', () => {
    const opening = openingOf({ state: SandboxState.Running, facts: facts({ hostUp: true }), usual: NO_USUAL, startedAtMs: STARTED });

    expect(shape(opening)).toEqual(['waking:done', 'files:done', 'starting:active', 'ready:todo']);
  });

  it('is all done once the site settled, and nothing to show after that', () => {
    const opening = openingOf({ state: SandboxState.Running, facts: facts({ hostUp: true, siteSettled: true }), usual: NO_USUAL, startedAtMs: STARTED });

    expect(shape(opening)).toEqual(['waking:done', 'files:done', 'starting:done', 'ready:done']);
  });

  it('carries the usual duration of each step, and when the active one began', () => {
    const opening = openingOf({ state: SandboxState.Installing, facts: facts({ hostUp: true, install: InstallPhase.Active, marks: { host: 93_000, install: 94_000 } }), usual: { files: 6000, installing: 17_000, starting: 3500 }, startedAtMs: STARTED });

    const [waking, files, installing, starting] = opening!.steps;
    expect([waking.usualMs, files.usualMs, installing.usualMs, starting.usualMs]).toEqual([null, 6000, 17_000, 3500]);
    expect([files.startedAtMs, installing.startedAtMs, starting.startedAtMs]).toEqual([STARTED, 94_000, null]);
    expect(NOW).toBeGreaterThan(STARTED);
  });

  it('has nothing to show for a machine that is not opening', () => {
    expect(openingOf({ state: SandboxState.Stopped, facts: null, usual: NO_USUAL, startedAtMs: STARTED })).toBeNull();
    expect(openingOf({ state: SandboxState.Failed, facts: null, usual: NO_USUAL, startedAtMs: STARTED })).toBeNull();
  });
});

describe('what the machine tells about its opening', () => {
  it('reads the facts from the probe lines', () => {
    const out = ['host=1', 'install=active', 'site=0', 'mark host 1000', 'mark install 2000'].join('\n');

    expect(factsOf(out)).toEqual({ hostUp: true, install: InstallPhase.Active, siteSettled: false, marks: { host: 1000, install: 2000 } });
  });

  it('takes an empty answer as nothing known', () => {
    expect(factsOf('')).toEqual({ hostUp: false, install: InstallPhase.None, siteSettled: false, marks: {} });
  });

  it('reads the usual durations as the median of the last opens, and null for a step never timed', () => {
    const lines = ['usual {"files":4000,"starting":3000}', 'usual {"files":6000,"installing":17000,"starting":5000}', 'usual {"files":5000,"starting":4000}'].join('\n');

    expect(usualOf(lines)).toEqual({ files: 5000, installing: 17_000, starting: 4000 });
  });

  it('ignores a line that is not JSON', () => {
    expect(usualOf('usual nonsense')).toEqual({ files: null, installing: null, starting: null });
  });
});

describe('the line the server logs for how long an opening took', () => {
  it('says how long until the share was live and, from the machine marks, each part', () => {
    const timing = timingOf({ projectId: 'p1', startedAtMs: 1000, nowMs: 9000, marks: { begin: 100, first: 100, host: 6100, install: 6200, installed: 23_200, site: 27_100 } });

    expect(timing).toEqual({ event: 'cloud_open_timing', projectId: 'p1', kind: 'first', toShareMs: 8000, machineMs: { toHost: 6000, install: 17_000, toSite: 27_000 } });
  });

  it('is a reopen when the machine did not mark a first open, and leaves out what it did not reach', () => {
    const timing = timingOf({ projectId: 'p1', startedAtMs: 1000, nowMs: 3000, marks: { begin: 10, reopen: 10, host: 1500 } });

    expect(timing).toEqual({ event: 'cloud_open_timing', projectId: 'p1', kind: 'reopen', toShareMs: 2000, machineMs: { toHost: 1490 } });
  });
});
