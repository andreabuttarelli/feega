export enum CloseCode {
  Normal = 1000,
  GoingAway = 1001,
  HostGone = 1012,
  Idle = 4000,
  Replaced = 4001,
  Expired = 4002,
  Kicked = 4003,
  Closed = 4004
}

export enum Retry {
  Yes = 'yes',
  No = 'no'
}

const RETRY: Partial<Record<CloseCode, Retry>> = {
  [CloseCode.Closed]: Retry.No
};

export const retryOf = (code: number | undefined): Retry => RETRY[code as CloseCode] ?? Retry.Yes;
