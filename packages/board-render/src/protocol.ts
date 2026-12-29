import type { Rendered } from './render-frame';

export enum Say {
  Render = 'render',
  Read = 'read',
  File = 'file',
  Done = 'done'
}

export type ToWorker = { say: Say.Render; file: string } | { say: Say.File; ask: number; text: string | null };

export type FromWorker = { say: Say.Read; ask: number; path: string } | { say: Say.Done; result: Rendered };
