import { describe, expect, it } from 'vitest';
import { Home, type ProjectRow } from '../projects';
import { unstartedRows, withUnstarted } from './project-rows';
import { ChatStatus } from './status';

const project = (name: string, usedAt: number, where = Home.Computer): ProjectRow => ({ id: name, name, framework: null, activity: '1m', usedAt, by: null, where, live: false });

const chat = (name: string, updatedAt: number, status = ChatStatus.Idle) => ({ thread: { id: `h|${updatedAt}`, project: name, updatedAt, title: 't', agent: 'claude', last: 'l', running: false }, status, line: 'l' });

const rows = (input: Partial<Parameters<typeof unstartedRows>[0]>) => unstartedRows({ projects: [], chats: [], held: {}, cloud: false, ...input });

describe('projects with no chats', () => {
  it('get one row each, saying to start there', () => {
    const made = rows({ projects: [project('shop', 5), project('blog', 3)], chats: [{ project: 'blog' }] });

    expect(made.map((row) => [row.thread.project, row.line, row.unstarted])).toEqual([['shop', 'Start here', true]]);
  });

  it('leaves Cloud projects out while their chats cannot be opened here', () => {
    expect(rows({ projects: [project('shop', 5, Home.Cloud)] })).toEqual([]);
    expect(rows({ projects: [project('shop', 5, Home.Cloud)], cloud: true })).toHaveLength(1);
  });

  it('shows a message still waiting, even for a project that has chats', () => {
    const made = rows({ projects: [project('blog', 3)], chats: [{ project: 'blog' }], held: { blog: { text: 'bigger title', at: 9 } } });

    expect(made.map((row) => [row.line, row.thread.updatedAt])).toEqual([['bigger title', 9]]);
  });

  it('sorts among the chats by last use, after what needs you', () => {
    const merged = withUnstarted([chat('a', 1, ChatStatus.NeedsYou), chat('b', 10), chat('c', 2)], rows({ projects: [project('shop', 5)] }));

    expect(merged.map((row) => row.thread.project)).toEqual(['a', 'b', 'shop', 'c']);
  });
});
