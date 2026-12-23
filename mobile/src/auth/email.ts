import { PASSWORD_NOTE, PasswordResult, passwordResultOf } from './password';
import { redirectHere } from './redirect-here';
import { supabase } from './supabase';

export enum EmailMode {
  SignIn = 'sign-in',
  Create = 'create',
  Forgot = 'forgot',
  Link = 'link'
}

export enum EmailStep {
  Done = 'done',
  CheckInbox = 'check-inbox',
  Refused = 'refused'
}

type Sent = EmailStep.Done | EmailStep.CheckInbox;

export type EmailReply = { step: Sent } | { step: EmailStep.Refused; note: string };

type Login = { email: string; password: string };

type Failure = { code?: string; message?: string } | null;

const replyOf = (error: Failure, onSuccess: Sent): EmailReply => {
  const result = passwordResultOf(error);

  return result === PasswordResult.SignedIn ? { step: onSuccess } : { step: EmailStep.Refused, note: PASSWORD_NOTE[result] };
};

const RUN: Record<EmailMode, (login: Login) => Promise<EmailReply>> = {
  [EmailMode.SignIn]: async (login) => replyOf((await supabase.auth.signInWithPassword(login)).error, EmailStep.Done),
  [EmailMode.Create]: async (login) => {
    const { data, error } = await supabase.auth.signUp({ ...login, options: { emailRedirectTo: redirectHere() } });

    return replyOf(error, data.session ? EmailStep.Done : EmailStep.CheckInbox);
  },
  [EmailMode.Forgot]: async ({ email }) => replyOf((await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectHere() })).error, EmailStep.CheckInbox),
  [EmailMode.Link]: async ({ email }) => replyOf((await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectHere() } })).error, EmailStep.CheckInbox)
};

export const submitEmail = (mode: EmailMode, { email, password }: Login): Promise<EmailReply> => RUN[mode]({ email: email.trim().toLowerCase(), password });

export const needsPassword = (mode: EmailMode): boolean => mode === EmailMode.SignIn || mode === EmailMode.Create;

export const canSubmit = (mode: EmailMode, { email, password }: Login): boolean => email.includes('@') && (!needsPassword(mode) || password !== '');

export async function setNewPassword(password: string): Promise<string | null> {
  const result = passwordResultOf((await supabase.auth.updateUser({ password })).error);

  return result === PasswordResult.SignedIn ? null : PASSWORD_NOTE[result];
}
