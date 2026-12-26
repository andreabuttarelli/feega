export enum StateKind {
  Loading = 'loading',
  Error = 'error',
  NotFound = 'not-found',
  Empty = 'empty',
  SignedIn = 'signed-in',
  SignedOut = 'signed-out'
}

export enum StateWay {
  Force = 'force',
  Visit = 'visit',
  Data = 'data',
  None = 'none'
}

export type PageState = { kind: StateKind; way: StateWay };
