import { AwakeLine, awakeLineOf } from '../../../inspect/src/host/awake/line-holder';

export type PowerBlocker = { start: (type: 'prevent-app-suspension') => number; stop: (id: number) => void };

export type AwakeBlocker = { heard: (line: string) => boolean; end: () => void };

export const awakeBlocker = (blocker: PowerBlocker): AwakeBlocker => {
  let id: number | null = null;

  const end = () => {
    id === null || blocker.stop(id);
    id = null;
  };

  return {
    heard: (line) => {
      const heard = awakeLineOf(line);
      if (heard === null) {
        return false;
      }

      if (heard === AwakeLine.Hold && id === null) {
        id = blocker.start('prevent-app-suspension');
      }

      heard === AwakeLine.Release && end();

      return true;
    },
    end
  };
};
