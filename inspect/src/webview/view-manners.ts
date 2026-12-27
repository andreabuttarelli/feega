import { ShowSource } from '../agents/show-steps';

export enum Say {
  Move = 'move',
  Offer = 'offer'
}

export enum MoveSetting {
  Always = 'always',
  Asked = 'asked',
  Never = 'never'
}

export type Moment = {
  typingAgoMs: number | null;
  movedAgoMs: number | null;
  askedAgoMs: number | null;
  dragging: boolean;
  playing: boolean;
  handEditing: boolean;
};

export const QUIET_MS = 2000;
export const ANSWER_MS = 20000;
export const JOB_MS = 600000;
export const NEW_TABS_PER_TURN = 2;

const within = (ago: number | null, limit: number) => ago !== null && ago < limit;

export function decide(input: { source: ShowSource; setting: MoveSetting; moment: Moment }): Say {
  const { source, setting, moment } = input;
  if (source === ShowSource.Outside || setting === MoveSetting.Never) {
    return Say.Offer;
  }
  if (moment.dragging || moment.playing || moment.handEditing || within(moment.typingAgoMs, QUIET_MS)) {
    return Say.Offer;
  }
  const answering = within(moment.askedAgoMs, ANSWER_MS);
  if (within(moment.movedAgoMs, QUIET_MS) && !answering) {
    return Say.Offer;
  }
  if (setting === MoveSetting.Asked && !within(moment.askedAgoMs, JOB_MS)) {
    return Say.Offer;
  }

  return Say.Move;
}

export enum TabRoom {
  New = 'new',
  Reuse = 'reuse'
}

export const tabRoom = (openedThisTurn: number): TabRoom => (openedThisTurn >= NEW_TABS_PER_TURN ? TabRoom.Reuse : TabRoom.New);
