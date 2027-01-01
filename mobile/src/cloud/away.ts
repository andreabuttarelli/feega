type Computer = { online: boolean };

export enum Reachable {
  Computer = 'computer',
  Unsure = 'unsure',
  Nothing = 'nothing'
}

export const AWAY_MS = 5_000;

export enum Search {
  Running = 'running',
  Done = 'done'
}

export const reachableOf = (linked: Computer[], search: Search, offlineForMs: number): Reachable => {
  if (linked.some((computer) => computer.online)) {
    return Reachable.Computer;
  }

  return (linked.length === 0 && search === Search.Done) || offlineForMs >= AWAY_MS ? Reachable.Nothing : Reachable.Unsure;
};
