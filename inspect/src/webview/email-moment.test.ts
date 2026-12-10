import { describe, expect, it } from 'vitest';
import { EMAIL_AFTER_EDITS, emailMoment } from './email-moment';

const calm = { asked: true, edits: EMAIL_AFTER_EDITS, busy: false };

describe('the email card', () => {
  it('stays hidden after the first edit', () => {
    expect(emailMoment({ ...calm, edits: 1 })).toBe(false);
  });

  it('shows after the fifth edit', () => {
    expect(emailMoment(calm)).toBe(true);
  });

  it('waits while an edit is in progress', () => {
    expect(emailMoment({ ...calm, busy: true })).toBe(false);
  });

  it('never shows once answered', () => {
    expect(emailMoment({ ...calm, asked: false })).toBe(false);
  });
});
