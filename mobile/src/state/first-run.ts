import { PlanState } from './plan-state';

export enum Next {
  Waiting = 'waiting',
  Chats = 'chats',
  Connect = 'connect',
  Plans = 'plans'
}

type Facts = { projects: number | null | undefined; machines: number; plan: PlanState };

export const nextOf = ({ projects, machines, plan }: Facts): Next => {
  if (machines > 0) {
    return Next.Chats;
  }

  if (plan === PlanState.Off) {
    return Next.Plans;
  }

  if (plan === PlanState.Loading || projects === undefined) {
    return Next.Waiting;
  }

  return projects === 0 ? Next.Connect : Next.Chats;
};
