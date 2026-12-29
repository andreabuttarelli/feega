export type Composer = { busy: boolean; filled: boolean; sendable: boolean; mic: boolean };

export type ComposerEnd = { mic: boolean; stop: boolean; send: boolean };

export function composerEnd({ busy, filled, sendable, mic }: Composer): ComposerEnd {
  return { mic, stop: busy, send: busy ? sendable : filled || !mic };
}

export enum PillDraw {
  Mark = 'mark',
  Plus = 'plus'
}
