export enum SeatsCase {
  Free = 'free',
  AllUsed = 'all-used',
  SomeFree = 'some-free',
  Short = 'short'
}

type Seats = { paid: number; editors: number };

export type SeatsLine = { kind: SeatsCase.Free } | { kind: SeatsCase.AllUsed; paid: number } | { kind: SeatsCase.SomeFree; paid: number; used: number } | { kind: SeatsCase.Short; paid: number; readOnly: number };

export function seatsCaseOf({ paid, editors }: Seats): SeatsLine {
  if (paid <= 0) {
    return { kind: SeatsCase.Free };
  }

  if (paid === editors) {
    return { kind: SeatsCase.AllUsed, paid };
  }

  return paid > editors ? { kind: SeatsCase.SomeFree, paid, used: editors } : { kind: SeatsCase.Short, paid, readOnly: editors - paid };
}
