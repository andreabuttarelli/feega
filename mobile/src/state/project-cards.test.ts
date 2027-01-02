import { describe, expect, it } from 'vitest';
import { Home, type ProjectRow } from '../projects';
import { CardKind, ProposalState, type Proposal, type Thread } from '../transport/types';
import { Tap, cardOfProject, machineOfProject, statusLine, tapOf } from './project-cards';

describe('what a tap on a project does', () => {
  it('opens a project the connected machine already lists', () => {
    expect(tapOf('shop', [{ project: 'shop' }])).toBe(Tap.Here);
  });

  it('starts it in Feega Cloud when no connected machine lists it', () => {
    expect(tapOf('shop', [{ project: 'blog' }])).toBe(Tap.Cloud);
    expect(tapOf('shop', [])).toBe(Tap.Cloud);
  });
});

const row = (over: Partial<ProjectRow> = {}): ProjectRow => ({ id: 'p1', name: 'shop', framework: 'next', activity: '5m', usedAt: 0, by: null, where: Home.Computer, live: false, ...over });
const thread = (project: string, running: boolean): Thread => ({ id: `${project}${running}${Math.random()}`, agent: 'claude', title: 't', last: '', updatedAt: 1, running, project });
const proposal = (project: string, over: Partial<Proposal> = {}): Proposal => ({ id: `${project}${Math.random()}`, kind: CardKind.Proposal, chat: null, files: 1, added: 1, removed: 0, agent: 'a', title: 't', route: '/', summary: '', paths: [], pr: null, note: null, state: ProposalState.Ready, beforeUrl: '', afterUrl: '', project, ...over });

describe('what a project says about itself', () => {
  it('says quiet when nothing is going on', () => {
    expect(statusLine({ working: 0, waiting: 0 })).toBe('Quiet');
  });

  it('counts agents working and requests waiting, in the singular too', () => {
    expect(statusLine({ working: 1, waiting: 3 })).toBe('1 agent working · 3 requests waiting');
    expect(statusLine({ working: 2, waiting: 1 })).toBe('2 agents working · 1 request waiting');
  });
});

describe('a project card', () => {
  it('counts only its own running chats and ready proposals', () => {
    const card = cardOfProject(row(), [thread('shop', true), thread('shop', false), thread('site', true)], [proposal('shop'), proposal('site'), proposal('shop', { state: ProposalState.Accepted })], { label: 'Studio Mac', online: true });

    expect(card.working).toBe(1);
    expect(card.waiting).toBe(1);
  });

  it('names the computer and whether it is on, and the cloud for a cloud project', () => {
    expect(cardOfProject(row(), [], [], { label: 'Studio Mac', online: false }).where).toBe('Studio Mac · off');
    expect(cardOfProject(row(), [], [], { label: 'Studio Mac', online: true }).where).toBe('Studio Mac · on');
    expect(cardOfProject(row({ where: Home.Cloud }), [], [], null).where).toBe('Feega Cloud');
    expect(cardOfProject(row(), [], [], null).where).toBe('');
  });
});

describe('which computer a project lives on', () => {
  const computers = [{ id: 'mac', label: 'Studio Mac', online: true }, { id: 'old', label: 'Old Mac', online: false }];

  it('is the computer that lists the project, never the first one by default', () => {
    expect(machineOfProject('shop', [{ id: 'old|c1', project: 'shop' }, { id: 'mac|c2', project: 'site' }], computers)).toEqual({ label: 'Old Mac', online: false });
  });

  it('is unknown when no computer lists it', () => {
    expect(machineOfProject('ghost', [{ id: 'mac|c2', project: 'site' }], computers)).toBeNull();
  });
});
