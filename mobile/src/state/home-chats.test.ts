import { describe, expect, it } from 'vitest';
import { CardKind, ProposalState, type Proposal, type Thread } from '../transport/types';
import { Group, sectionsOf } from './home-chats';

const thread = (id: string, over: Partial<Thread> = {}): Thread => ({ id, agent: 'claude', title: id, last: 'last', updatedAt: 1, running: false, project: 'site', ...over });

const proposal = (id: string, chat: string | null, state = ProposalState.Ready): Proposal => ({ id, kind: CardKind.Proposal, chat, files: 1, added: 1, removed: 0, agent: 'claude', title: id, route: '/', summary: '', paths: [], pr: null, note: null, state, beforeUrl: '', afterUrl: '', project: 'site' });

const idsOf = (group: Group | null, sections: ReturnType<typeof sectionsOf>) => sections.find((section) => section.group === group)?.rows.map((row) => row.thread.id);

describe('sectionsOf', () => {
  it('puts a chat waiting for an answer under needs you', () => {
    const sections = sectionsOf([thread('a', { waiting: true, running: true })], [], null, '');

    expect(idsOf(Group.NeedsYou, sections)).toEqual(['a']);
    expect(idsOf(Group.Working, sections)).toBeUndefined();
  });

  it('puts a chat with a proposal ready for review under needs you', () => {
    const sections = sectionsOf([thread('a')], [proposal('p', 'a')], null, '');

    expect(idsOf(Group.NeedsYou, sections)).toEqual(['a']);
  });

  it('ignores a proposal already decided', () => {
    const sections = sectionsOf([thread('a')], [proposal('p', 'a', ProposalState.Accepted)], null, '');

    expect(idsOf(Group.Recent, sections)).toEqual(['a']);
  });

  it('puts a running chat under working and the rest under recent', () => {
    const sections = sectionsOf([thread('a', { running: true }), thread('b')], [], null, '');

    expect(idsOf(Group.Working, sections)).toEqual(['a']);
    expect(idsOf(Group.Recent, sections)).toEqual(['b']);
  });

  it('orders each group by the latest update', () => {
    const sections = sectionsOf([thread('old', { updatedAt: 1 }), thread('new', { updatedAt: 9 })], [], null, '');

    expect(idsOf(Group.Recent, sections)).toEqual(['new', 'old']);
  });

  it('leaves out a group with no rows', () => {
    const sections = sectionsOf([thread('a')], [], null, '');

    expect(sections.map((section) => section.group)).toEqual([Group.Recent]);
  });

  it('says the question of a chat that waits for an answer', () => {
    const [needs] = sectionsOf([thread('a', { waiting: true, last: 'Which colour?' })], [], null, '');

    expect(needs.rows[0].line).toBe('Which colour?');
  });

  it('says how many changes wait for review', () => {
    const one = sectionsOf([thread('a')], [proposal('p', 'a')], null, '');
    const two = sectionsOf([thread('a')], [proposal('p', 'a'), proposal('q', 'a')], null, '');

    expect(one[0].rows[0].line).toBe('1 change to review');
    expect(two[0].rows[0].line).toBe('2 changes to review');
  });

  it('keeps the last line of a chat that needs nothing', () => {
    const [recent] = sectionsOf([thread('a', { last: 'Done.' })], [], null, '');

    expect(recent.rows[0].line).toBe('Done.');
  });

  it('shows one flat list without titles while searching', () => {
    const sections = sectionsOf([thread('a', { title: 'hero', running: true }), thread('b', { title: 'hero two', waiting: true })], [], null, 'hero');

    expect(sections).toHaveLength(1);
    expect(sections[0].group).toBeNull();
    expect(sections[0].rows.map((row) => row.thread.id)).toEqual(['a', 'b']);
  });

  it('keeps only the chats of the chosen project', () => {
    const sections = sectionsOf([thread('a'), thread('b', { project: 'other' })], [], 'site', '');

    expect(idsOf(Group.Recent, sections)).toEqual(['a']);
  });
});
