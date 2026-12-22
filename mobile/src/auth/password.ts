export enum PasswordResult {
  SignedIn = 'signed-in',
  ConfirmEmail = 'confirm-email',
  WrongLogin = 'wrong-login',
  Failed = 'failed'
}

type AuthFailure = { code?: string; message?: string };

const CODE_RESULT: Record<string, PasswordResult> = {
  email_not_confirmed: PasswordResult.ConfirmEmail,
  invalid_credentials: PasswordResult.WrongLogin
};

export const passwordResultOf = (error: AuthFailure | null): PasswordResult => {
  if (!error) {
    return PasswordResult.SignedIn;
  }

  return CODE_RESULT[error.code ?? ''] ?? PasswordResult.Failed;
};

export const PASSWORD_NOTE: Record<Exclude<PasswordResult, PasswordResult.SignedIn>, string> = {
  [PasswordResult.ConfirmEmail]: 'Confirm your email first. We sent you a link.',
  [PasswordResult.WrongLogin]: 'Wrong email or password.',
  [PasswordResult.Failed]: 'Could not sign in. Try again.'
};
