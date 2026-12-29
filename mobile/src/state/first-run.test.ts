import { describe, expect, it } from 'vitest';
import { Next, nextOf } from './first-run';

describe('nextOf', () => {
  it('leads to the chats when the account has projects', () => {
    expect(nextOf({ projects: 2, machines: 0 })).toBe(Next.Chats);
    expect(nextOf({ projects: 0, machines: 1 })).toBe(Next.Chats);
  });

  it('leads to connecting a project when there is none', () => {
    expect(nextOf({ projects: 0, machines: 0 })).toBe(Next.Connect);
  });

  it('waits for the answer, and trusts the chats when there is none', () => {
    expect(nextOf({ projects: undefined, machines: 0 })).toBe(Next.Waiting);
    expect(nextOf({ projects: null, machines: 0 })).toBe(Next.Chats);
  });
});
