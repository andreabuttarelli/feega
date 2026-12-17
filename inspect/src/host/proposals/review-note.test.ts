import { describe, expect, it } from 'vitest';
import { ProposalState, type Proposal } from './proposal';
import { reviewNote } from './review-note';

const SINCE = '2026-12-17T09:00:00.000Z';

const proposal = (id: string, state: ProposalState, decidedAt?: string): Proposal => ({ id, agent: 'Designer', project: 'app', route: '/pricing', line: `Line ${id}`, variant: `v-${id}`, signal: { kind: 'manual', fingerprint: id }, state, at: SINCE, decidedAt });

describe('review note', () => {
  it('lists the proposals waiting for review with id, title and route', () => {
    const note = reviewNote([proposal('a1', ProposalState.Ready)], SINCE, new Set());

    expect(note).toContain('waiting for the user');
    expect(note).toContain('a1');
    expect(note).toContain('Line a1');
    expect(note).toContain('/pricing');
  });

  it('says a decision once, after it is made', () => {
    const told = new Set<string>();
    const decided = [proposal('a1', ProposalState.Accepted, '2026-12-17T10:00:00.000Z')];

    expect(reviewNote(decided, SINCE, told)).toContain('a1 accepted');
    expect(reviewNote(decided, SINCE, told)).toBeNull();
  });

  it('ignores decisions made before the session began', () => {
    expect(reviewNote([proposal('a1', ProposalState.Discarded, '2026-12-16T10:00:00.000Z')], SINCE, new Set())).toBeNull();
  });

  it('says nothing when there is nothing to say', () => {
    expect(reviewNote([], SINCE, new Set())).toBeNull();
  });

  it('lists runs awaiting review too', () => {
    const note = reviewNote([], SINCE, new Set(), [{ id: 'r1', summary: 'Made the hero bigger', prompt: 'Bigger hero' }]);

    expect(note).toContain('r1');
    expect(note).toContain('Made the hero bigger');
  });
});
