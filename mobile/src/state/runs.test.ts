import { describe, expect, it } from 'vitest';
import { DiffLine } from './diff';
import { Activity, FileKind, Outcome, Place, RunStatus, canDecide, runOfWire, settledOf, totalsOf, whereOf, whyNot, worktreeName, type Run } from './runs';

const wire = (patch: Record<string, unknown> = {}) => ({
  id: 'ab12cd34',
  chat: 'c1',
  agent: 'claude',
  branch: 'feega/ab12cd34',
  prompt: 'rename title',
  status: 'review',
  summary: 'Renamed the title',
  files: [{ path: 'src/a.ts', kind: 'modified', diff: { path: 'src/a.ts', added: 2, removed: 1, hunks: [{ lines: [{ kind: 'context', old: 1, now: 1, text: 'x' }, { kind: 'removed', old: 2, now: null, text: 'old' }, { kind: 'added', old: null, now: 2, text: 'new' }] }] } }],
  conflicts: [],
  note: null,
  pr: null,
  ...patch
});

const run = (patch: Record<string, unknown> = {}): Run => runOfWire(wire(patch));

describe('a run as the phone reads it', () => {
  it('turns the lines of a diff into rows', () => {
    expect(run().files[0].rows).toEqual([
      { kind: DiffLine.Same, text: 'x' },
      { kind: DiffLine.Removed, text: 'old' },
      { kind: DiffLine.Added, text: 'new' }
    ]);
  });

  it('keeps a private file without its text', () => {
    const [file] = run({ files: [{ path: '.env.local', kind: 'added', diff: null }] }).files;

    expect(file).toMatchObject({ path: '.env.local', kind: FileKind.Added, rows: null, added: null });
  });

  it('knows a diff was cut', () => {
    const [file] = run({ files: [{ path: 'a', kind: 'modified', diff: { added: 1, removed: 0, hunks: [], truncated: true } }] }).files;

    expect(file.cut).toBe(true);
  });

  it('treats an unknown status as a failure instead of a run waiting for review', () => {
    expect(run({ status: 'whatever' }).status).toBe(RunStatus.Failed);
  });

  it('adds up the lines of the files it can see', () => {
    expect(totalsOf(run())).toEqual({ files: 1, added: 2, removed: 1 });
  });
});

describe('where the agent of a chat works', () => {
  it('says main checkout when no run belongs to the chat', () => {
    expect(whereOf('c9', [run()])).toMatchObject({ place: Place.Main, label: 'main checkout', branch: null, activity: Activity.None });
  });

  it('names the worktree and its branch', () => {
    expect(whereOf('c1', [run({ status: 'working' })])).toMatchObject({ place: Place.Worktree, label: 'worktree ab12', branch: 'feega/ab12cd34', activity: Activity.Working, run: 'ab12cd34' });
  });

  it('is idle in the worktree once the run finished', () => {
    expect(whereOf('c1', [run()]).activity).toBe(Activity.Idle);
  });
});

describe('when a run may be applied or discarded', () => {
  it('lets a finished run and a conflicting one be decided on', () => {
    expect(canDecide(run())).toBe(true);
    expect(canDecide(run({ status: 'conflict' }))).toBe(true);
  });

  it.each(['working', 'applying', 'failed'])('does not let a %s run be decided on', (status) => {
    expect(canDecide(run({ status }))).toBe(false);
  });

  it('says which files stand in the way of a merge', () => {
    expect(whyNot(run({ status: 'conflict', conflicts: ['src/a.ts', 'src/b.ts'] }))).toContain('src/a.ts, src/b.ts');
  });

  it('names three files and counts the rest', () => {
    expect(whyNot(run({ status: 'conflict', conflicts: ['a', 'b', 'c', 'd', 'e'] }))).toContain('a, b, c and 2 more');
  });

  it('gives the note of a failed run as the reason', () => {
    expect(whyNot(run({ status: 'failed', note: 'git said no' }))).toBe('git said no');
  });

  it('has no reason for a run that can be applied', () => {
    expect(whyNot(run())).toBeNull();
  });
});

describe('what happened after Apply', () => {
  it('waits while the run is still there and applying', () => {
    expect(settledOf([run({ status: 'applying' })], 'ab12cd34')).toEqual({ outcome: Outcome.Waiting });
  });

  it('is applied when the run is gone from the list', () => {
    expect(settledOf([], 'ab12cd34')).toEqual({ outcome: Outcome.Applied });
  });

  it('is refused, with the reason, on a conflict', () => {
    expect(settledOf([run({ status: 'conflict', conflicts: ['a.ts'] })], 'ab12cd34')).toMatchObject({ outcome: Outcome.Refused, reason: expect.stringContaining('a.ts') });
  });

  it('is refused, with the note, when it failed', () => {
    expect(settledOf([run({ status: 'failed', note: 'no room' })], 'ab12cd34')).toEqual({ outcome: Outcome.Refused, reason: 'no room' });
  });
});

describe('the name of a worktree', () => {
  it('leaves out the computer a joined id starts with', () => {
    expect(worktreeName('67ce|3092')).toBe('worktree 3092');
    expect(worktreeName('ab12cd34')).toBe('worktree ab12');
  });
});
