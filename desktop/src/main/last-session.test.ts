import { describe, expect, it } from 'vitest';
import { reopenPlan } from './last-session';

const exists = (dir: string) => dir !== '/gone';

describe('reopening the last session', () => {
  it('reopens the tabs in order with the active one selected', () => {
    expect(reopenPlan({ openDirs: ['/a', '/b', '/c'], activeDir: '/b' }, exists)).toEqual({ dirs: ['/a', '/b', '/c'], active: '/b' });
  });

  it('skips a folder that no longer exists', () => {
    expect(reopenPlan({ openDirs: ['/a', '/gone'], activeDir: '/gone' }, exists)).toEqual({ dirs: ['/a'], active: '/a' });
  });

  it('opens nothing when no tab was open', () => {
    expect(reopenPlan({ openDirs: [], activeDir: null }, exists)).toEqual({ dirs: [], active: null });
  });

  it('reopens the most recent folder when no session was ever saved', () => {
    const exists = (dir: string) => dir !== '/gone';
    expect(reopenPlan({ openDirs: [], activeDir: null, recents: [{ dir: '/gone' }, { dir: '/b' }] }, exists)).toEqual({ dirs: ['/b'], active: '/b' });
  });

  it('comes back to the home when the person left it there', () => {
    expect(reopenPlan({ openDirs: ['/a'], activeDir: null, sessionSaved: true }, exists)).toEqual({ dirs: ['/a'], active: null });
  });

  it('stays empty when the person closed everything', () => {
    expect(reopenPlan({ openDirs: [], activeDir: null, sessionSaved: true, recents: [{ dir: '/b' }] }, () => true)).toEqual({ dirs: [], active: null });
  });
});
