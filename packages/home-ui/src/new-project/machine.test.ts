import { describe, expect, it } from 'vitest';
import { Brief, LOOKS } from './fixtures';
import { Moment, Wait, allReady, chosenLook, reduce, start, type Action, type State } from './machine';
import { Framework, Source, type Look } from './model';

const OPTIONS = { framework: Framework.Next, folder: '/Users/marta/Documents', name: 'nocturne' };
const [LOOK] = LOOKS[Brief.Site];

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
    const working = asked({ kind: 'column', slot: 1, column: { wait: Wait.Working, agent: 'Tomas', initial: 'T', doing: 'x', step: 1, steps: 4 } }, { kind: 'pick', slot: 1 });
    expect(working.picked).toBeNull();
    expect(play(working, { kind: 'choose' }).moment).toBe(Moment.Looks);
  });

  it('builds with the look that was picked', () => {
    const state = asked(ready(0), ready(1), ready(2), { kind: 'pick', slot: 2 }, { kind: 'choose' });
    expect(state.moment).toBe(Moment.Building);
    expect(chosenLook(state)).toBe(LOOK);
  });

  it('drops the looks when asking for three more', () => {
    const state = asked(ready(0), ready(1), ready(2), { kind: 'pick', slot: 0 });
    expect(allReady(state)).toBe(true);
    const more = reduce(state, { kind: 'more' });
    expect(more.round).toBe(1);
    expect(more.picked).toBeNull();
    expect(allReady(more)).toBe(false);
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
});
