const LIMIT = 3;
const WINDOW_MS = 60_000;

export enum Retry {
  Again = 'again',
  GiveUp = 'give-up'
}

export function retries(now: () => number = Date.now) {
  let recent: number[] = [];

  return (): Retry => {
    const at = now();
    recent = [...recent.filter((one) => at - one < WINDOW_MS), at];

    return recent.length > LIMIT ? Retry.GiveUp : Retry.Again;
  };
}
