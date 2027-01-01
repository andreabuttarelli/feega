import { describe, expect, it } from 'vitest';
import { Next, nextOf } from './first-run';
import { PlanState } from './plan-state';

describe('nextOf', () => {
  it('leads to the chats when the account has projects', () => {
    expect(nextOf({ projects: 2, machines: 0, plan: PlanState.On })).toBe(Next.Chats);
    expect(nextOf({ projects: 0, machines: 1, plan: PlanState.Off })).toBe(Next.Chats);
  });

  it('leads to connecting a project when there is none', () => {
    expect(nextOf({ projects: 0, machines: 0, plan: PlanState.On })).toBe(Next.Connect);
  });

  it('waits for the answer, and trusts the chats when there is none', () => {
    expect(nextOf({ projects: undefined, machines: 0, plan: PlanState.On })).toBe(Next.Waiting);
    expect(nextOf({ projects: null, machines: 0, plan: PlanState.On })).toBe(Next.Chats);
  });

  it('offers the plans right after sign in to someone with no plan and no computer', () => {
    expect(nextOf({ projects: 0, machines: 0, plan: PlanState.Off })).toBe(Next.Plans);
    expect(nextOf({ projects: 2, machines: 0, plan: PlanState.Off })).toBe(Next.Plans);
    expect(nextOf({ projects: undefined, machines: 0, plan: PlanState.Off })).toBe(Next.Plans);
  });

  it('waits for the plan before choosing, and never sells when the plan cannot be read', () => {
    expect(nextOf({ projects: 0, machines: 0, plan: PlanState.Loading })).toBe(Next.Waiting);
    expect(nextOf({ projects: 0, machines: 0, plan: PlanState.Failed })).toBe(Next.Connect);
  });
});
