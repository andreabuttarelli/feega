import { describe, expect, it } from 'vitest';
import { Screen, Severity } from '../webview/swarm-scenario';
import { Size } from '../webview/sizes';
import type { Noted } from '../webview/swarm-engine';
import { FindingKind, filterFindings, findingsOf, lookOf, optionsOf } from './findings';
import { ReviewStatus, type ReviewNote } from './reviews';

const ada = { id: 'ada', name: 'Ada', goal: 'x', screen: Screen.Desktop, color: '#f60', initial: 'A' };
const tested: Noted = { id: 'ada:0', persona: ada, size: Size.Desktop, afterStep: 0, route: '/pricing', at: { x: 0, y: 0 }, note: 'No price', severity: Severity.Blocker };
const reviewed: ReviewNote = { id: 'r1', route: '/', persona: 'mia', text: 'Hero too busy', severity: Severity.Friction, status: ReviewStatus.Open, at: 1 };

describe('findings', () => {
  it('puts test notes and review notes in one list', () => {
    const list = findingsOf([tested], [reviewed]);

    expect(list.map((f) => [f.kind, f.persona, f.route])).toEqual([[FindingKind.Test, 'ada', '/pricing'], [FindingKind.Review, 'mia', '/']]);
  });

  it('keeps the colour of a test persona and gives a review persona a stable one', () => {
    const [test, review] = findingsOf([tested], [reviewed], { mia: "Mia" });

    expect(test.look.color).toBe('#f60');
    expect(review.look).toEqual(lookOf('Mia', 'mia'));
    expect(lookOf('Mia', 'mia')).toEqual(lookOf('Mia', 'mia'));
    expect(lookOf('Mia', 'mia').initial).toBe('M');
  });

  it('hides resolved reviews', () => {
    expect(findingsOf([], [{ ...reviewed, status: ReviewStatus.Resolved }])).toEqual([]);
  });

  it('filters by persona and by page', () => {
    const list = findingsOf([tested], [reviewed]);

    expect(filterFindings(list, { persona: 'mia' }).map((f) => f.id)).toEqual(['r1']);
    expect(filterFindings(list, { route: '/pricing' }).map((f) => f.id)).toEqual(['ada:0']);
    expect(filterFindings(list, {})).toHaveLength(2);
    expect(filterFindings(list, { persona: 'mia', route: '/pricing' })).toEqual([]);
  });

  it('lists the personas and pages to filter by', () => {
    expect(optionsOf(findingsOf([tested], [reviewed]))).toEqual({ personas: ['ada', 'mia'], routes: ['/', '/pricing'] });
  });
});
