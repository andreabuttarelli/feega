import { describe, expect, it } from 'vitest';
import { inviteOutcome, sendsInviteEmail } from './invite-outcome';

const OK = 200;
const REFUSED = 409;
const SERVER_ERROR = 500;
const LINK = 'https://oh.feega.app/invite/abc';

describe('which team actions send an email', () => {
  it.each(['invite', 'resend_invite'])('%s reports whether the email went out', (op) => {
    expect(sendsInviteEmail(op)).toBe(true);
  });

  it.each(['revoke_invite', 'rename', 'invite_link'])('%s sends no email', (op) => {
    expect(sendsInviteEmail(op)).toBe(false);
  });
});

describe('invite outcome', () => {
  it('says the invite was sent only when the email went out', () => {
    const outcome = inviteOutcome(OK, { email_sent: true, accept_url: LINK }, 'a@b.co');

    expect(outcome.note).toBe('Invite sent to a@b.co');
    expect(outcome.link).toBeNull();
  });

  it('says the email did not go out and hands over the link', () => {
    const outcome = inviteOutcome(OK, { email_sent: false, accept_url: LINK }, 'a@b.co');

    expect(outcome.note).toMatch(/email did not go out/i);
    expect(outcome.link).toBe(LINK);
  });

  it('treats a missing email_sent as not sent', () => {
    expect(inviteOutcome(OK, { accept_url: LINK }, 'a@b.co').link).toBe(LINK);
  });

  it.each([
    ['already_member', /already in the team/i],
    ['already_invited', /pending invite/i],
    ['invalid_email', /does not look right/i],
    ['seat_limit', /seat/i]
  ])('explains %s in words', (code, words) => {
    const outcome = inviteOutcome(REFUSED, { error: code }, 'a@b.co');

    expect(outcome.note).toMatch(words);
    expect(outcome.note).not.toContain('_');
    expect(outcome.link).toBeNull();
  });

  it('never shows an unknown error code', () => {
    const outcome = inviteOutcome(SERVER_ERROR, { error: 'pg_xyz_failed' }, 'a@b.co');

    expect(outcome.note).toBe('Could not send the invite. Try again.');
  });
});
