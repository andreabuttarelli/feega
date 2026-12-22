export const PROVEN_MARK = 'email_proven_at';

const PASSWORD_PROVIDER = 'email';

export type AccountFacts = {
  confirmation_sent_at?: string | null;
  app_metadata?: Record<string, unknown> | null;
  identities?: { provider: string }[] | null;
};

const providersOf = (user: AccountFacts) => (user.identities ?? []).map((identity) => identity.provider);

export function emailUnproven(user: AccountFacts): boolean {
  if (user.confirmation_sent_at || user.app_metadata?.[PROVEN_MARK]) {
    return false;
  }

  return providersOf(user).includes(PASSWORD_PROVIDER);
}

export function linkedToProvider(user: AccountFacts): boolean {
  return providersOf(user).some((provider) => provider !== PASSWORD_PROVIDER);
}
