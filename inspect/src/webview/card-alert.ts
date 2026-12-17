import { Reach, Why, type Failure, type Reached } from './card-replay';

export enum NoticeKind {
  Broken = 'broken',
  SignIn = 'sign-in'
}

const TEXTS: Record<Why, (step: string) => string> = {
  [Why.NotFound]: (step) => `${step} not found`,
  [Why.NoOpen]: (step) => `${step} no longer opens`,
  [Why.Silent]: (step) => `${step} did not answer`
};

export const alertText = ({ reason, step }: Failure): string => TEXTS[reason](step);

export const brokenKeys = (reached: Record<string, Reached>, removed: string[]): string[] => Object.keys(reached).filter((key) => reached[key].reach === Reach.Broken && !removed.includes(key));

export const brokenLabel = (count: number): string | null => (count === 0 ? null : `${count} broken ${count === 1 ? 'flow' : 'flows'}`);

export const visibleReach = (reached: Reached | undefined): Reach => reached?.reach ?? Reach.Pending;
