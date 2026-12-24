import { describe, expect, it } from 'vitest';
import { Moment, Wait, start, type State } from '../../../../../packages/home-ui/src/new-project/machine';
import { Source, type Look } from '../../../../../packages/home-ui/src/new-project/model';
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

  it('reads an idea as a request', () => {
    expect(saidOf(base, 'a site for my bakery')).toEqual({ order: Order.Request, text: 'a site for my bakery' });
  });

  it('reads a Figma link as a design to bring in', () => {
    expect(saidOf(base, 'https://www.figma.com/design/abc/Shop')).toEqual({ order: Order.Design, source: Source.Figma, link: 'https://www.figma.com/design/abc/Shop', text: '' });
  });

  it('keeps the words around a Penpot link as the idea', () => {
    expect(saidOf(base, 'a shop from https://design.penpot.app/#/workspace?file-id=1 please')).toEqual({ order: Order.Design, source: Source.Penpot, link: 'https://design.penpot.app/#/workspace?file-id=1', text: 'a shop from please' });
  });

  it('takes the name of a tool as choosing it', () => {
    expect(saidOf(base, 'Figma')).toEqual({ order: Order.Source, source: Source.Figma });
    expect(saidOf(base, 'penpot')).toEqual({ order: Order.Source, source: Source.Penpot });
  });

  it('asks again for the link when a tool is chosen and none arrives', () => {
    expect(saidOf({ ...base, source: Source.Figma }, 'a site for my bakery')).toEqual({ order: Order.NeedLink, source: Source.Figma });
  });

  it('opens the options by the word', () => {
    expect(saidOf(base, 'options')).toEqual({ order: Order.Options });
  });

  it('does not take options as a word for the looks', () => {
    expect(saidOf(looks(1), 'options').order).toBe(Order.Change);
  });
});
