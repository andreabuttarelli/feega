import { describe, expect, it } from 'vitest';
import { CardKind, ProposalState, type Proposal, type Thread } from '../transport/types';
import { MAX_TOP, homeOf } from './home-chats';

const thread = (id: string, over: Partial<Thread> = {}): Thread => ({ id, agent: 'claude', title: id, last: 'last', updatedAt: 1, running: false, project: 'site', ...over });

const proposal = (id: string, chat: string | null, state = ProposalState.Ready): Proposal => ({ id, kind: CardKind.Proposal, chat, files: 1, added: 1, removed: 0, agent: 'claude', title: id, route: '/', summary: '', paths: [], pr: null, note: null, state, beforeUrl: '', afterUrl: '', project: 'site' });

const ids = (rows: { thread: Thread }[]) => rows.map((row) => row.thread.id);

const waiting = (count: number): Thread[] => Array.from({ length: count }, (_, at) => thread(`w${at}`, { waiting: true, updatedAt: 100 - at }));

describe('homeOf', () => {
  it('puts chats waiting for an answer in the top row', () => {
    const { top, rows } = homeOf([thread('a', { waiting: true, running: true }), thread('b', { waiting: true })], [], null, '');

    expect(ids(top).sort()).toEqual(['a', 'b']);
    expect(rows).toEqual([]);
  });

  it('puts chats with a proposal ready for review in the top row', () => {
    expect(ids(homeOf([thread('a'), thread('b')], [proposal('p', 'a'), proposal('q', 'b')], null, '').top).sort()).toEqual(['a', 'b']);
  });

  it('ignores a proposal already decided', () => {
    const { top, rows } = homeOf([thread('a')], [proposal('p', 'a', ProposalState.Accepted)], null, '');

    expect(top).toEqual([]);
    expect(ids(rows)).toEqual(['a']);
  });

  it('keeps a lone waiting chat first in the list, not in the top row', () => {
    const { top, rows } = homeOf([thread('a', { waiting: true, updatedAt: 1 }), thread('b', { updatedAt: 9 })], [], null, '');

    expect(top).toEqual([]);
    expect(ids(rows)).toEqual(['a', 'b']);
  });

  it('shows the top row from two waiting chats', () => {
    expect(ids(homeOf(waiting(2), [], null, '').top)).toEqual(['w0', 'w1']);
  });

  it('holds at most three in the top row and keeps the rest first in the list', () => {
    const { top, rows } = homeOf([...waiting(5), thread('quiet', { updatedAt: 500 })], [], null, '');

    expect(ids(top)).toEqual(['w0', 'w1', 'w2']);
    expect(ids(rows)).toEqual(['w3', 'w4', 'quiet']);
    expect(MAX_TOP).toBe(3);
  });

  it('lists working and quiet chats together, newest first', () => {
    const { rows } = homeOf([thread('old', { updatedAt: 1 }), thread('busy', { running: true, updatedAt: 5 }), thread('new', { updatedAt: 9 })], [], null, '');

    expect(ids(rows)).toEqual(['new', 'busy', 'old']);
  });

  it('says the question of a chat that waits for an answer', () => {
    expect(homeOf([thread('a', { waiting: true, last: 'Which colour?' })], [], null, '').rows[0].line).toBe('Which colour?');
  });

  it('says how many changes wait for review', () => {
    expect(homeOf([thread('a')], [proposal('p', 'a')], null, '').rows[0].line).toBe('1 change to review');
    expect(homeOf([thread('a')], [proposal('p', 'a'), proposal('q', 'a')], null, '').rows[0].line).toBe('2 changes to review');
  });

  it('says what a working chat is doing and what a quiet one answered', () => {
    const { rows } = homeOf([thread('a', { running: true, last: 'Editing the hero' }), thread('b', { last: 'Done.', updatedAt: 0 })], [], null, '');

    expect(rows.map((row) => row.line)).toEqual(['Editing the hero', 'Done.']);
  });

  it('shows one flat list with no top row while searching', () => {
    const { top, rows } = homeOf([thread('a', { title: 'hero', running: true }), thread('b', { title: 'hero two', waiting: true })], [], null, 'hero');

    expect(top).toEqual([]);
    expect(ids(rows)).toEqual(['a', 'b']);
  });

  it('keeps only the chats of the chosen project', () => {
    const { rows } = homeOf([thread('a'), thread('b', { project: 'other' })], [], 'site', '');

    expect(ids(rows)).toEqual(['a']);
  });
});
