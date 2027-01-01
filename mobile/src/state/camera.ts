import { CAMERA_DENIED, NO_CAMERA } from './photos';

export enum Stage {
  Checking = 'checking',
  Ask = 'ask',
  Settings = 'settings',
  Missing = 'missing',
  Live = 'live',
  Review = 'review'
}

export enum Facing {
  Back = 'back',
  Front = 'front'
}

export type Permission = { granted: boolean; canAskAgain: boolean };
export type Seen = { permission: Permission | null; shot: string | null; broken: boolean };

export const stageOf = ({ permission, shot, broken }: Seen): Stage => {
  if (broken) {
    return Stage.Missing;
  }

  if (permission === null) {
    return Stage.Checking;
  }

  if (!permission.granted) {
    return permission.canAskAgain ? Stage.Ask : Stage.Settings;
  }

  return shot === null ? Stage.Live : Stage.Review;
};

const WORDS: Partial<Record<Stage, string>> = {
  [Stage.Missing]: NO_CAMERA,
  [Stage.Settings]: CAMERA_DENIED,
  [Stage.Ask]: 'Feega needs the camera to take a picture for your agent.'
};

export const wordsOf = (stage: Stage): string | null => WORDS[stage] ?? null;

export const flipped = (facing: Facing): Facing => (facing === Facing.Back ? Facing.Front : Facing.Back);
