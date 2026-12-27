export enum Column {
  Loading = 'loading',
  Empty = 'empty',
  Error = 'error',
  SignedOut = 'signed-out'
}

export enum Verdict {
  Present = 'present',
  Missing = 'missing',
  NotNeeded = 'not-needed',
  Unknown = 'unknown'
}

export enum Drawn {
  Force = 'force',
  Data = 'data',
  SignedOut = 'signed-out'
}

export enum Why {
  ServerOnly = 'server-only',
  OwnFlag = 'own-flag',
  OwnCheck = 'own-check',
  NotFollowed = 'not-followed',
  HandledElsewhere = 'handled-elsewhere',
  MayWait = 'may-wait'
}

export type Check = { verdict: Verdict; way: Drawn | null; why: Why | null; file: string | null; line: number | null };

export type Checks = Record<Column, Check>;

export type Spot = { file: string; line: number };

export type PageAsk = { file: string; server: string[]; next: boolean; guard: Spot | null };
