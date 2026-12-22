import { describe, expect, it } from 'vitest';
import { INTERRUPTED_LINE } from '../host/ai/agent-session';
import { LineTone, toneOf } from './error-line';

describe('toneOf', () => {
  it('treats an interrupted answer as information', () => {
    expect(toneOf(INTERRUPTED_LINE)).toBe(LineTone.Info);
  });

  it('treats any other error line as a failure', () => {
    expect(toneOf('Request failed with status 500')).toBe(LineTone.Failure);
  });
});
