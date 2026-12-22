import type { Keeper } from './keeper';
import type { Turning } from './turn-counter';

export enum TurnSource {
  Chats = 'chats',
  Runs = 'runs',
  Routines = 'routines'
}

export type TurnSources = (source: TurnSource, turning: Turning[]) => void;

export const turnSources = (keeper: Pick<Keeper, 'turns'>): TurnSources => {
  const slots = new Map<TurnSource, Turning[]>();

  return (source, turning) => {
    slots.set(source, turning);
    keeper.turns([...slots.entries()].flatMap(([from, each]) => each.map((turn) => ({ ...turn, id: `${from}:${turn.id}` }))));
  };
};
