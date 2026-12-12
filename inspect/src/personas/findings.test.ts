import { describe, expect, it } from 'vitest';
import { Screen, Severity } from '../webview/swarm-scenario';
import { Size } from '../webview/sizes';
import type { Noted } from '../webview/swarm-engine';
import { FindingKind, filterFindings, findingsOf, folkOf, lookOf, optionsOf } from './findings';
import { ReviewStatus, type ReviewNote } from './reviews';

const ada = { id: 'ada', name: 'Ada', goal: 'x', screen: Screen.Desktop, color: '#f60', initial: 'A' };
const tested: Noted = { id: 'ada:0', persona: ada, size: Size.Desktop, afterStep: 0, route: '/pricing', at: { x: 0, y: 0 }, note: 'No price', severity: Severity.Blocker };
const reviewed: ReviewNote = { id: 'r1', route: '/', persona: 'mia', text: 'Hero too busy', severity: Severity.Friction, status: ReviewStatus.Open, at: 1 };

describe('findings', () => {
  it('puts test notes and review notes in one list', () => {
    const list = findingsOf([tested], [reviewed]);

    expect(list.map((f) => [f.kind, f.persona, f.route])).toEqual([[FindingKind.Test, 'ada', '/pricing'], [FindingKind.Review, 'mia', '/']]);
  });

  it('gives each finding the avatar seed of its persona', () => {
    const [test, review] = findingsOf([tested], [reviewed], { mia: { name: 'Mia', seed: 'k3j9' } });

    expect(test.look).toEqual({ name: 'Ada', seed: 'ada' });
    expect(review.look).toEqual({ name: 'Mia', seed: 'k3j9' });
  });

  it('falls back on the slug for a persona that is gone', () => {
    expect(lookOf('zed', {})).toEqual({ name: 'zed', seed: 'zed' });
  });

  it('makes the folk of saved personas, with the seed they carry', () => {
    const base = { slug: 'mia', name: 'Mia' };

    expect(folkOf([base, { slug: 'leo', name: 'Leo', seed: 'x1' }])).toEqual({ mia: { name: 'Mia', seed: 'mia' }, leo: { name: 'Leo', seed: 'x1' } });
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
