const HTTP_OK = 200;

const REFUSAL_TEXT: Record<string, string> = {
  invalid_email: 'That email does not look right.',
  invalid_role: 'That role is not available to you.',
  already_invited: 'This email already has a pending invite.',
  already_member: 'This person is already in the team.',
  forbidden: 'You do not have permission to do that.',
  not_member: 'You are not in this team.',
  seat_limit: 'No free seat left. Add a seat in billing first.',
  billing_only: 'Only the team owner can add an editor.',
  past_due: 'Payment is past due. Editors can be added again once it is paid.'
};

const UNKNOWN_FAILURE = 'Could not send the invite. Try again.';

const EMAIL_OPS = ['invite', 'resend_invite'];

export function sendsInviteEmail(op: string): boolean {
  return EMAIL_OPS.includes(op);
}

export type InviteOutcome = { note: string; link: string | null };

type InviteBody = { error?: string; email_sent?: boolean; accept_url?: string };

export function inviteOutcome(status: number, body: InviteBody, email: string): InviteOutcome {
  if (status !== HTTP_OK) {
    return { note: REFUSAL_TEXT[body.error ?? ''] ?? UNKNOWN_FAILURE, link: null };
  }

  if (body.email_sent === true) {
    return { note: `Invite sent to ${email}`, link: null };
  }

  return { note: `The invite was created but the email did not go out. Copy the link and send it to ${email}.`, link: body.accept_url ?? null };
}
