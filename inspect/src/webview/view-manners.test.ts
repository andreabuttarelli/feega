import { describe, expect, it } from 'vitest';
import { ShowSource } from '../agents/show-steps';
import { decide, MoveSetting, Say, tabRoom, TabRoom, type Moment } from './view-manners';

const calm: Moment = { typingAgoMs: null, movedAgoMs: null, askedAgoMs: 1000, dragging: false, playing: false, handEditing: false };
const feego = (moment: Partial<Moment>, setting = MoveSetting.Asked) => decide({ source: ShowSource.Feego, setting, moment: { ...calm, ...moment } });

describe('decide', () => {
  it('moves the view when the person asked and is idle', () => {
    expect(feego({})).toBe(Say.Move);
  });

  it('only offers while the person types, drags, edits by hand or plays', () => {
    expect(feego({ typingAgoMs: 500 })).toBe(Say.Offer);
    expect(feego({ dragging: true })).toBe(Say.Offer);
    expect(feego({ handEditing: true })).toBe(Say.Offer);
    expect(feego({ playing: true })).toBe(Say.Offer);
  });

  it('only offers after the canvas moved in the last 2 s, unless it answers what was just asked', () => {
    expect(feego({ movedAgoMs: 1000, askedAgoMs: 60000 }, MoveSetting.Always)).toBe(Say.Offer);
    expect(feego({ movedAgoMs: 1000, askedAgoMs: 5000 })).toBe(Say.Move);
  });

  it('never moves for an outside agent', () => {
    expect(decide({ source: ShowSource.Outside, setting: MoveSetting.Always, moment: calm })).toBe(Say.Offer);
  });

  it('follows the setting', () => {
    expect(feego({}, MoveSetting.Never)).toBe(Say.Offer);
    expect(feego({ askedAgoMs: null }, MoveSetting.Asked)).toBe(Say.Offer);
    expect(feego({ askedAgoMs: null }, MoveSetting.Always)).toBe(Say.Move);
  });
});

describe('tabRoom', () => {
  it('allows two new tabs a turn, then reuses one', () => {
    expect(tabRoom(1)).toBe(TabRoom.New);
    expect(tabRoom(2)).toBe(TabRoom.Reuse);
  });
});
