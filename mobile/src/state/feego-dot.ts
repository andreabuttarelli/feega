import { UpgradePhase } from '../transport/types';
import { POLICY_DEFAULT, type Policy } from './policy';
import { Tone, toneOf } from './usage';

export enum Dot {
  None = 'none',
  Shown = 'shown'
}

type Facts = { percent: number; policy: Policy; upgrade: UpgradePhase };

export const dotOf = ({ percent, policy, upgrade }: Facts): Dot => {
  const notices = [toneOf(percent) !== Tone.Ok, policy !== POLICY_DEFAULT, upgrade === UpgradePhase.Offered];

  return notices.some(Boolean) ? Dot.Shown : Dot.None;
};
