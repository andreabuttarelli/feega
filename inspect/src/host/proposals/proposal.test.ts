import { describe, expect, it } from 'vitest';
import { ProposalState, moveTo, parseProposal, serializeProposal, type Proposal } from './proposal';

const proposal: Proposal = { id: 'a1b2c3d4', agent: 'Designer', project: 'site', route: '/pricing', line: 'Tightened the hero spacing', variant: 'bold', signal: { kind: 'manual', fingerprint: 'bold' }, state: ProposalState.Ready, at: '2026-12-17T10:00:00.000Z' };

describe('proposal record', () => {
  it('survives a write and a read', () => {
    expect(parseProposal(serializeProposal(proposal))).toEqual(proposal);
  });

  it('rejects text that is not a proposal', () => {
    expect(parseProposal('nope')).toBeNull();
    expect(parseProposal(JSON.stringify({ ...proposal, state: 'sleeping' }))).toBeNull();
    expect(parseProposal(JSON.stringify({ ...proposal, line: '' }))).toBeNull();
  });

  it.each([ProposalState.Accepted, ProposalState.Discarded, ProposalState.Failed])('a ready proposal can become %s', (state) => {
    expect(moveTo(proposal, state)?.state).toBe(state);
  });

  it.each([ProposalState.Accepted, ProposalState.Discarded, ProposalState.Failed])('a %s proposal stays settled', (state) => {
    expect(moveTo({ ...proposal, state }, ProposalState.Accepted)).toBeNull();
  });

  it.each([ProposalState.Accepted, ProposalState.Discarded])('a %s proposal can be undone to ready', (state) => {
    expect(moveTo({ ...proposal, state }, ProposalState.Ready)?.state).toBe(ProposalState.Ready);
  });

  it('a failed proposal cannot be undone', () => {
    expect(moveTo({ ...proposal, state: ProposalState.Failed }, ProposalState.Ready)).toBeNull();
  });
});
