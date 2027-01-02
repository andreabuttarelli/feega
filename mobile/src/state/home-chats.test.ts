import { describe, expect, it } from 'vitest';
import { CardKind, ProposalState, type Proposal, type Thread } from '../transport/types';
import { homeOf, whereOf } from './home-chats';

const thread = (id: string, over: Partial<Thread> = {}): Thread => ({ id, agent: 'claude', title: id, last: 'last', updatedAt: 1, running: false, project: 'site', ...over });

const proposal = (id: string, chat: string | null, state = ProposalState.Ready): Proposal => ({ id, kind: CardKind.Proposal, chat, files: 1, added: 1, removed: 0, agent: 'claude', title: id, route: '/', summary: '', paths: [], pr: null, note: null, state, beforeUrl: '', afterUrl: '', project: 'site' });

const ids = (rows: { thread: Thread }[]) => rows.map((row) => row.thread.id);

describe('homeOf', () => {
  it('gives every chat its own row, the ones that need you first', () => {
    const rows = homeOf([thread('a', { waiting: true, updatedAt: 1 }), thread('b', { updatedAt: 9 }), thread('c', { updatedAt: 2 })], [proposal('p', 'c')], null, '');

    expect(ids(rows)).toEqual(['c', 'a', 'b']);
  });

  it('ignores a proposal already decided', () => {
    expect(ids(homeOf([thread('a'), thread('b', { updatedAt: 9 })], [proposal('p', 'a', ProposalState.Accepted)], null, ''))).toEqual(['b', 'a']);
  });

  it('lists working and quiet chats together, newest first', () => {
    const rows = homeOf([thread('old', { updatedAt: 1 }), thread('busy', { running: true, updatedAt: 5 }), thread('new', { updatedAt: 9 })], [], null, '');

    expect(ids(rows)).toEqual(['new', 'busy', 'old']);
  });

  it('says the question of a chat that waits for an answer', () => {
    expect(homeOf([thread('a', { waiting: true, last: 'Which colour?' })], [], null, '')[0].line).toBe('Which colour?');
  });

  it('says how many changes wait for review', () => {
    expect(homeOf([thread('a')], [proposal('p', 'a')], null, '')[0].line).toBe('1 change to review');
    expect(homeOf([thread('a')], [proposal('p', 'a'), proposal('q', 'a')], null, '')[0].line).toBe('2 changes to review');
  });

  it('says what a working chat is doing and what a quiet one answered', () => {
    const rows = homeOf([thread('a', { running: true, last: 'Editing the hero' }), thread('b', { last: 'Done.', updatedAt: 0 })], [], null, '');

    expect(rows.map((row) => row.line)).toEqual(['Editing the hero', 'Done.']);
  });

  it('keeps only the chats of the chosen project', () => {
    const rows = homeOf([thread('a'), thread('b', { project: 'other' })], [], 'site', '');

    expect(ids(rows)).toEqual(['a']);
  });
});

describe('whereOf', () => {
  it('says the project and the computer, as the sidebar of the computer does', () => {
    expect(whereOf({ project: 'site', place: 'Ada Mac' })).toBe('site, Ada Mac');
    expect(whereOf({ project: 'site' })).toBe('site');
    expect(whereOf({ project: '', place: 'Ada Mac' })).toBe('no project');
  });
});
