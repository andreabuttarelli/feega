import { describe, expect, it } from 'vitest';
import { Moment, Wait, start, type State } from '../../../packages/home-ui/src/new-project/machine';
import type { Look } from '../../../packages/home-ui/src/new-project/model';
import { Order, saidOf } from './product-say';

const LOOK = { name: 'x' } as Look;
const base = start({} as never);
const looks = (picked: number | null): State => ({ ...base, moment: Moment.Looks, picked, columns: { 0: { wait: Wait.Ready, look: LOOK }, 1: { wait: Wait.Ready, look: LOOK }, 2: { wait: Wait.Working, role: 'Type', doing: '', step: 1, steps: 1 } } });

describe('what is written in the product pill', () => {
  it('asks for two more', () => {
    expect(saidOf(looks(null), 'two more').order).toBe(Order.More);
  });

  it('picks the second one', () => {
    expect(saidOf(looks(null), 'the second one')).toEqual({ order: Order.Pick, slot: 1 });
  });

  it('chooses the look in view', () => {
    expect(saidOf(looks(1), 'this one').order).toBe(Order.Choose);
  });

  it('changes the look in view with the words', () => {
    expect(saidOf(looks(1), 'warmer, like a trattoria')).toEqual({ order: Order.Change, slot: 1, words: 'warmer, like a trattoria' });
  });

  it('changes the first ready look when none is picked', () => {
    expect(saidOf(looks(null), 'bigger title')).toEqual({ order: Order.Change, slot: 0, words: 'bigger title' });
  });

  it('holds what is written during the build', () => {
    expect(saidOf({ ...looks(1), moment: Moment.Building }, 'add a menu page')).toEqual({ order: Order.Hold, text: 'add a menu page' });
  });
});
