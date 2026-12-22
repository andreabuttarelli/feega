import { INTERRUPTED_LINE } from '../host/ai/agent-session';

export enum LineTone {
  Info = 'info',
  Failure = 'failure'
}

const INFO_LINES = new Set([INTERRUPTED_LINE]);

export const toneOf = (text: string): LineTone => (INFO_LINES.has(text) ? LineTone.Info : LineTone.Failure);
