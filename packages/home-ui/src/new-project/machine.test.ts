import { describe, expect, it } from 'vitest';
import { Brief, CLEAN, FREE } from './fixtures';
import { Moment, Wait, allReady, chosenLook, reduce, start, type Action, type State } from './machine';
import { BuildFailure, Framework, ImportProblem, Source, type Look } from './model';

const OPTIONS = { framework: Framework.Next, folder: '/Users/marta/Documents', name: 'nocturne' };
const LOOK = CLEAN[Brief.Site];
const [FREE_LOOK] = FREE[Brief.Site];

const play = (state: State, ...actions: Action[]) => actions.reduce(reduce, state);

const ready = (slot: number, look: Look = LOOK): Action => ({ kind: 'column', slot, column: { wait: Wait.Ready, look } });

const asked = (...actions: Action[]) => play(start(OPTIONS), { kind: 'type', request: 'a site' }, { kind: 'submit' }, ...actions);

describe('new project moments', () => {
  it('does not leave the first moment without a request', () => {
    expect(play(start(OPTIONS), { kind: 'submit' }).moment).toBe(Moment.Ask);
    expect(play(start(OPTIONS), { kind: 'type', request: '   ' }, { kind: 'submit' }).moment).toBe(Moment.Ask);
  });

  it('moves to the looks once there is a request', () => {
    expect(asked().moment).toBe(Moment.Looks);
  });

  it('cannot pick a look that is still being made', () => {
    const working = asked({ kind: 'column', slot: 1, column: { wait: Wait.Working, role: 'Type', doing: 'x', step: 1, steps: 4 } }, { kind: 'pick', slot: 1 });
    expect(working.picked).toBeNull();
    expect(play(working, { kind: 'choose' }).moment).toBe(Moment.Looks);
  });

  it('builds with the look that was picked', () => {
    const state = asked(ready(0), ready(1, FREE_LOOK), ready(2, FREE_LOOK), { kind: 'pick', slot: 0 }, { kind: 'choose' });
    expect(state.moment).toBe(Moment.Building);
    expect(chosenLook(state)).toBe(LOOK);
  });

  it('drops the looks when asking for three more', () => {
    const state = asked(ready(0), ready(1, FREE_LOOK), ready(2, FREE_LOOK), { kind: 'pick', slot: 0 });
    expect(allReady(state)).toBe(true);
    const more = reduce(state, { kind: 'more' });
    expect(more.round).toBe(1);
    expect(allReady(more)).toBe(false);
  });

  it('keeps the Clean look and its pick when asking for three more', () => {
    const state = asked(ready(0), ready(1, FREE_LOOK), ready(2, FREE_LOOK), { kind: 'pick', slot: 0 }, { kind: 'more' });
    expect(state.columns[0]).toEqual({ wait: Wait.Ready, look: LOOK });
    expect(state.picked).toBe(0);
    expect(state.columns[1]).toBeUndefined();
    expect(state.columns[2]).toBeUndefined();
  });

  it('drops the pick on a free look when asking for three more', () => {
    const state = asked(ready(0), ready(1, FREE_LOOK), ready(2, FREE_LOOK), { kind: 'pick', slot: 2 }, { kind: 'more' });
    expect(state.picked).toBeNull();
  });

  it('refuses a free look in the Clean slot', () => {
    expect(asked(ready(0, FREE_LOOK)).columns[0]).toBeUndefined();
  });

  it('ignores a look that arrives after leaving the looks', () => {
    const back = asked({ kind: 'back' }, ready(0));
    expect(back.moment).toBe(Moment.Ask);
    expect(back.columns).toEqual({});
  });

  it('shows an imported design system as the one picked look', () => {
    const imported = { source: Source.Figma as const, fileName: 'Kit', look: LOOK, found: [], missing: ['No shadows'] };
    const state = play(start(OPTIONS), { kind: 'source', source: Source.Figma }, { kind: 'type', request: 'a site' }, { kind: 'submit' }, { kind: 'imported', imported });
    expect(state.picked).toBe(0);
    expect(chosenLook(state)).toBe(LOOK);
  });

  it('keeps the request when going back to change it', () => {
    expect(asked({ kind: 'back' }).request).toBe('a site');
  });

  it('keeps a failed build, and leaves it by choosing again or another look', () => {
    const building = asked(ready(0), { kind: 'pick', slot: 0 }, { kind: 'choose' });
    const failed = play(building, { kind: 'failed', reason: BuildFailure.ScaffoldFailed });

    expect(failed.failure).toBe(BuildFailure.ScaffoldFailed);
    expect(play(failed, { kind: 'choose' }).failure).toBeNull();
    expect(play(failed, { kind: 'revise' })).toMatchObject({ moment: Moment.Looks, failure: null, picked: 0 });
  });

  it('goes back to asking when a file cannot be read, and says why', () => {
    const state = play(start(OPTIONS), { kind: 'source', source: Source.Figma }, { kind: 'type', request: 'figma design' }, { kind: 'submit' }, { kind: 'problem', problem: ImportProblem.NotConnected });

    expect(state.moment).toBe(Moment.Ask);
    expect(state.problem).toBe(ImportProblem.NotConnected);
    expect(state.source).toBe(Source.Figma);
  });

  it('forgets the problem when the person tries again', () => {
    const stuck = play(start(OPTIONS), { kind: 'type', request: 'figma design' }, { kind: 'problem', problem: ImportProblem.SignedOut });

    expect(play(stuck, { kind: 'submit' }).problem).toBeNull();
  });
});
