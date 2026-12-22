import { describe, expect, it } from 'vitest';
import type { Thread } from '../transport/types';
import { listed } from './chat-list';

const thread = (id: string, over: Partial<Thread> = {}): Thread => ({ id, agent: 'claude', title: id, last: '', updatedAt: 1, running: false, project: 'site', ...over });

describe('listed', () => {
  it('hides a chat started by another agent while its parent is in the list', () => {
    const rows = listed([thread('parent'), thread('child', { parent: 'parent' })], 'site', '');

    expect(rows.map((row) => row.id)).toEqual(['parent']);
  });

  it('keeps a chat whose parent is gone', () => {
    const rows = listed([thread('child', { parent: 'deleted' })], 'site', '');

    expect(rows.map((row) => row.id)).toEqual(['child']);
  });

  it('keeps only the chats of the chosen project', () => {
    const rows = listed([thread('a'), thread('b', { project: 'other' })], 'site', '');

    expect(rows.map((row) => row.id)).toEqual(['a']);
  });

  it('finds a chat by title or last line, ignoring case', () => {
    const rows = listed([thread('a', { title: 'Pricing page' }), thread('b', { last: 'fixed the PRICING bug' }), thread('c', { title: 'Footer' })], null, 'pricing');

    expect(rows.map((row) => row.id)).toEqual(['a', 'b']);
  });

  it('shows everything for a blank search', () => {
    expect(listed([thread('a'), thread('b')], null, '   ')).toHaveLength(2);
  });

  it('finds a delegated chat by search even though the list hides it', () => {
    const rows = listed([thread('parent'), thread('child', { parent: 'parent', title: 'Pricing helper' })], null, 'pricing');

    expect(rows.map((row) => row.id)).toEqual(['child']);
  });
});
