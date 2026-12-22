import { describe, expect, it } from 'vitest';
import { Home, type ProjectRow } from '../projects';
import { CardKind, ProposalState, type Proposal, type Thread } from '../transport/types';
import { cardOfProject, statusLine } from './project-cards';

const row = (over: Partial<ProjectRow> = {}): ProjectRow => ({ id: 'p1', name: 'shop', framework: 'next', activity: '5m', by: null, where: Home.Computer, live: false, ...over });
const thread = (project: string, running: boolean): Thread => ({ id: `${project}${running}${Math.random()}`, agent: 'claude', title: 't', last: '', updatedAt: 1, running, project });
const proposal = (project: string, over: Partial<Proposal> = {}): Proposal => ({ id: `${project}${Math.random()}`, kind: CardKind.Proposal, chat: null, files: 1, added: 1, removed: 0, agent: 'a', title: 't', route: '/', summary: '', paths: [], pr: null, note: null, state: ProposalState.Ready, beforeUrl: '', afterUrl: '', project, ...over });

describe('what a project says about itself', () => {
  it('says quiet when nothing is going on', () => {
    expect(statusLine({ working: 0, waiting: 0 })).toBe('Quiet');
  });

  it('counts agents working and swipes waiting, in the singular too', () => {
    expect(statusLine({ working: 1, waiting: 3 })).toBe('1 agent working · 3 swipes waiting');
    expect(statusLine({ working: 2, waiting: 1 })).toBe('2 agents working · 1 swipe waiting');
  });
});

describe('a project card', () => {
  it('counts only its own running chats and ready proposals', () => {
    const card = cardOfProject(row(), [thread('shop', true), thread('shop', false), thread('site', true)], [proposal('shop'), proposal('site'), proposal('shop', { state: ProposalState.Accepted })], { label: 'Studio Mac', online: true });

    expect(card.working).toBe(1);
    expect(card.waiting).toBe(1);
  });

  it('shows the page of the first proposal that has one, nothing otherwise', () => {
    const rows = [proposal('shop'), proposal('shop', { afterUrl: 'http://x/pricing' })];

    expect(cardOfProject(row(), [], rows, null).thumb).toBe('http://x/pricing');
    expect(cardOfProject(row(), [], [], null).thumb).toBeNull();
  });

  it('names the computer and whether it is on, and the cloud for a cloud project', () => {
    expect(cardOfProject(row(), [], [], { label: 'Studio Mac', online: false }).where).toBe('Studio Mac · off');
    expect(cardOfProject(row(), [], [], { label: 'Studio Mac', online: true }).where).toBe('Studio Mac · on');
    expect(cardOfProject(row({ where: Home.Cloud }), [], [], null).where).toBe('Feega Cloud');
    expect(cardOfProject(row(), [], [], null).where).toBe('Your computer');
  });
});
