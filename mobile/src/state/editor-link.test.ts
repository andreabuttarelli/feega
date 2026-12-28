import { describe, expect, it } from 'vitest';
import { ProposalState, type Proposal } from '../transport/types';
import { Reach, editorFor, unlookedChanges } from './editor-link';

const LINKS = [
  { id: 'mac', online: true },
  { id: 'studio', online: false }
];

const ready = (id: string, chat: string): Proposal => ({ id, chat, agent: 'a', project: 'p', route: '/', line: '', state: ProposalState.Ready }) as unknown as Proposal;

describe('editorFor', () => {
  it('opens the editor of the computer the chat lives on', () => {
    expect(editorFor('mac|sketch', LINKS)).toEqual({ reach: Reach.Ready, host: 'mac' });
  });

  it('says the computer is off when it is not answering', () => {
    expect(editorFor('studio|sketch', LINKS)).toEqual({ reach: Reach.Offline, host: 'studio' });
  });

  it('has no editor for a chat that is not on a known computer', () => {
    expect(editorFor('ghost|sketch', LINKS)).toEqual({ reach: Reach.Unknown });
    expect(editorFor('new', LINKS)).toEqual({ reach: Reach.Unknown });
  });
});

describe('unlookedChanges', () => {
  it('counts the changes of this chat still waiting for a look', () => {
    expect(unlookedChanges([ready('1', 'mac|a'), ready('2', 'mac|a'), ready('3', 'mac|b')], 'mac|a')).toBe(2);
  });

  it('ignores changes already decided', () => {
    expect(unlookedChanges([{ ...ready('1', 'mac|a'), state: ProposalState.Accepted }], 'mac|a')).toBe(0);
  });
});
