import { describe, expect, it } from 'vitest';
import { Way, PageStateChoice, STATE_CHOICES, wayOf } from './page-states';

describe('page states', () => {
  it('lists the states in the order a designer walks through them', () => {
    expect(STATE_CHOICES.map((choice) => choice.label)).toEqual(['Default', 'Signed in', 'Signed out', 'Loading', 'Empty', 'Error', 'Not found page']);
  });

  it('forces the app states in the page and shows the not found page by navigating', () => {
    expect(wayOf(PageStateChoice.SignedOut)).toBe(Way.Force);
    expect(wayOf(PageStateChoice.NotFound)).toBe(Way.Visit);
  });

  it('has the values the page runtime reads', () => {
    expect(STATE_CHOICES.filter((choice) => choice.way === Way.Force).map((choice) => choice.id)).toEqual(['default', 'signed-in', 'signed-out', 'loading', 'empty', 'error']);
  });
});
