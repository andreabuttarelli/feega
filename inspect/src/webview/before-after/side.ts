export enum SideState {
  Live = 'live',
  Picture = 'picture',
  Waiting = 'waiting',
  Missing = 'missing'
}

export enum Load {
  Loading = 'loading',
  Ready = 'ready',
  Failed = 'failed'
}

export type Side = { state: SideState.Live; url: string } | { state: SideState.Picture; src: string } | { state: SideState.Waiting; line: string } | { state: SideState.Missing; line: string };

export const live = (url: string): Side => ({ state: SideState.Live, url });
export const picture = (src: string): Side => ({ state: SideState.Picture, src });
export const waiting = (line: string): Side => ({ state: SideState.Waiting, line });
export const missing = (line: string): Side => ({ state: SideState.Missing, line });
