import type { Holder } from './keeper';

export const AWAKE_HOST_ENV = 'FEEGA_AWAKE_HOST';

export enum AwakeLine {
  Hold = 'hold',
  Release = 'release'
}

const PREFIX = 'feega-awake ';

export const awakeLineOf = (line: string): AwakeLine | null => {
  if (!line.startsWith(PREFIX)) {
    return null;
  }

  const word = line.slice(PREFIX.length).trim();

  return Object.values(AwakeLine).find((each) => each === word) ?? null;
};

export const lineHolder = (print: (line: string) => void): Holder => ({
  hold: () => {
    print(`${PREFIX}${AwakeLine.Hold}`);

    return () => print(`${PREFIX}${AwakeLine.Release}`);
  }
});
