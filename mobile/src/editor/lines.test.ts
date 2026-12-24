import { describe, expect, it } from 'vitest';
import { failureLine } from './lines';
import { SessionFailure } from './session';

describe('failureLine', () => {
  it('says access only for a real refusal', () => {
    expect(failureLine(SessionFailure.Refused)).toBe('You cannot open this project. Ask its team for access.');
  });

  it('says it did not open, without blaming access, for a server failure', () => {
    expect(failureLine(SessionFailure.Server)).toBe('This project did not open. Try again in a moment.');
  });

  it('says the session ended, with the next step', () => {
    expect(failureLine(SessionFailure.Ended)).toBe('This session ended. Try again.');
  });

  it('says there is no connection when offline', () => {
    expect(failureLine(SessionFailure.Offline)).toBe('No connection. Check your internet, then try again.');
  });
});
