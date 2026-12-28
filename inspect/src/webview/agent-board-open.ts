export enum BoardOpening {
  Nothing,
  Switch,
  TabOnly
}

type Facts = { force: boolean; following: boolean; seen: boolean; busy: boolean };

export function boardOpeningOf({ force, following, seen, busy }: Facts): BoardOpening {
  if (seen || !(force || following)) {
    return BoardOpening.Nothing;
  }

  return force && !following && busy ? BoardOpening.TabOnly : BoardOpening.Switch;
}
