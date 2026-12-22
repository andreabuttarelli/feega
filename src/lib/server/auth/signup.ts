import { RETURN_PARAM, returnPathOf } from '$lib/return-path';
import { INVITE_PARAM } from '$lib/server/tenancy/landing';

export enum SignupResult {
  CheckEmail = 'check_email',
  MailFailed = 'mail_failed'
}

export type SignupRefused = { refused: string };

type Made = { userId: string | null; exists: boolean; error: string | null };

export type SignupAdmin = {
  createUser: (input: { email: string; password: string }) => Promise<Made>;
  generateLink: (input: { type: 'signup'; email: string; password: string } | { type: 'recovery'; email: string }) => Promise<{ hashedToken: string | null; error: string | null }>;
  deleteUser: (id: string) => Promise<void>;
};

export type SignupDeps = {
  admin: SignupAdmin;
  mail: { confirm: (to: string, url: string) => Promise<void>; existing: (to: string, url: string) => Promise<void> };
  base: string;
};

export type SignupInput = { email: string; password: string; next: string };

const CARRIED = ['cli_port', 'cli_state', INVITE_PARAM];
const LOGIN_PATH = '/login';

export function confirmNextPath(data: URLSearchParams): string {
  const query = new URLSearchParams();
  for (const name of CARRIED) {
    const value = data.get(name);
    value && query.set(name, value);
  }

  const back = returnPathOf(data.get(RETURN_PARAM));
  back && query.set(RETURN_PARAM, back);

  return query.size ? `${LOGIN_PATH}?${query}` : LOGIN_PATH;
}

function linkOf(base: string, hashedToken: string, type: 'signup' | 'recovery', next: string): string {
  return `${base}/auth/confirm?token_hash=${encodeURIComponent(hashedToken)}&type=${type}&next=${encodeURIComponent(next)}`;
}

async function sendExisting(deps: SignupDeps, input: SignupInput): Promise<SignupResult> {
  const { hashedToken } = await deps.admin.generateLink({ type: 'recovery', email: input.email });
  if (!hashedToken) {
    return SignupResult.CheckEmail;
  }

  try {
    await deps.mail.existing(input.email, linkOf(deps.base, hashedToken, 'recovery', '/auth/reset-password'));
  } catch {
    return SignupResult.MailFailed;
  }

  return SignupResult.CheckEmail;
}

async function sendConfirm(deps: SignupDeps, input: SignupInput, userId: string | null): Promise<SignupResult> {
  const { hashedToken, error } = await deps.admin.generateLink({ type: 'signup', email: input.email, password: input.password });
  try {
    if (error || !hashedToken) {
      throw new Error(error ?? 'no token');
    }
    await deps.mail.confirm(input.email, linkOf(deps.base, hashedToken, 'signup', input.next));
  } catch {
    userId && (await deps.admin.deleteUser(userId).catch(() => undefined));

    return SignupResult.MailFailed;
  }

  return SignupResult.CheckEmail;
}

export enum ResendResult {
  Sent = 'sent',
  Wait = 'wait',
  MailFailed = 'mail_failed'
}

export type ResendDeps = {
  admin: {
    recoveryLink: (email: string) => Promise<{ hashedToken: string; userId: string; lastSentAt: number | null } | null>;
    markSent: (userId: string, at: number) => Promise<void>;
  };
  mail: { existing: (to: string, url: string) => Promise<void> };
  base: string;
  now: () => number;
};

const RESEND_GAP_MS = 60_000;

export async function resendConfirm(deps: ResendDeps, email: string): Promise<ResendResult> {
  const link = await deps.admin.recoveryLink(email);
  if (!link) {
    return ResendResult.Sent;
  }
  if (link.lastSentAt !== null && deps.now() - link.lastSentAt < RESEND_GAP_MS) {
    return ResendResult.Wait;
  }

  try {
    await deps.mail.existing(email, linkOf(deps.base, link.hashedToken, 'recovery', '/auth/reset-password'));
  } catch {
    return ResendResult.MailFailed;
  }
  await deps.admin.markSent(link.userId, deps.now());

  return ResendResult.Sent;
}

export async function startSignup(deps: SignupDeps, input: SignupInput): Promise<SignupResult | SignupRefused> {
  const made = await deps.admin.createUser({ email: input.email, password: input.password });
  if (made.exists) {
    return sendExisting(deps, input);
  }
  if (made.error) {
    return { refused: made.error };
  }

  return sendConfirm(deps, input, made.userId);
}
