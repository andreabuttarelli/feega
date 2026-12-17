import { describe, expect, it } from 'vitest';
import { Reach, Why, type Reached } from './card-replay';
import { alertText, brokenKeys, brokenLabel, visibleReach } from './card-alert';

const broken = (reason: Why, step: string): Reached => ({ reach: Reach.Broken, failure: { reason, step } });

describe('alertText', () => {
  it('names the step that was not found', () => {
    expect(alertText({ reason: Why.NotFound, step: "button 'Add'" })).toBe("button 'Add' not found");
  });

  it('names the trigger that no longer opens', () => {
    expect(alertText({ reason: Why.NoOpen, step: "menu 'New event'" })).toBe("menu 'New event' no longer opens");
  });

  it('says the page did not answer', () => {
    expect(alertText({ reason: Why.Silent, step: 'the page' })).toBe('the page did not answer');
  });
});

describe('brokenKeys', () => {
  const reached = { a: broken(Why.NotFound, 'x'), b: { reach: Reach.Held, failure: null }, c: broken(Why.NoOpen, 'y'), d: { reach: Reach.Pending, failure: null } };

  it('lists the cards that cannot reach their state', () => {
    expect(brokenKeys(reached, [])).toEqual(['a', 'c']);
  });

  it('leaves out a card the user removed', () => {
    expect(brokenKeys(reached, ['a'])).toEqual(['c']);
  });
});

describe('brokenLabel', () => {
  it('is empty when nothing is broken', () => {
    expect(brokenLabel(0)).toBeNull();
  });

  it('counts the broken flows', () => {
    expect(brokenLabel(1)).toBe('1 broken flow');
    expect(brokenLabel(3)).toBe('3 broken flows');
  });
});

describe('visibleReach', () => {
  it('shows a card as reached only when its state was reached', () => {
    expect(visibleReach(undefined)).toBe(Reach.Pending);
    expect(visibleReach({ reach: Reach.Held, failure: null })).toBe(Reach.Held);
    expect(visibleReach(broken(Why.NotFound, 'x'))).toBe(Reach.Broken);
  });
});
