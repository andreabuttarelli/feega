export enum TurnstileOutcome {
  Skipped = 'skipped',
  Passed = 'passed',
  Failed = 'failed'
}

export type TurnstileConfig = { secret: string };

export const TURNSTILE_FIELD = 'cf-turnstile-response';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

type Send = (url: string, init: RequestInit) => Promise<Response>;

export enum TurnstileSetup {
  Off = 'off',
  On = 'on',
  SecretOnly = 'secret_only',
  SiteKeyOnly = 'site_key_only'
}

type KeyEnv = Record<string, string | undefined>;

export function turnstileSetup(env: KeyEnv): TurnstileSetup {
  const secret = Boolean(env.TURNSTILE_SECRET_KEY);
  const siteKey = Boolean(env.PUBLIC_TURNSTILE_SITE_KEY);
  if (secret && siteKey) {
    return TurnstileSetup.On;
  }
  if (secret) {
    return TurnstileSetup.SecretOnly;
  }

  return siteKey ? TurnstileSetup.SiteKeyOnly : TurnstileSetup.Off;
}

const FAULT: Record<TurnstileSetup, string | null> = {
  [TurnstileSetup.Off]: null,
  [TurnstileSetup.On]: null,
  [TurnstileSetup.SecretOnly]: 'Turnstile: the site key is missing (PUBLIC_TURNSTILE_SITE_KEY), so the widget cannot show. Sign-up runs without the check until it is set',
  [TurnstileSetup.SiteKeyOnly]: 'Turnstile: TURNSTILE_SECRET_KEY is missing, so the widget shows but the protection is off'
};

export const turnstileFault = (env: KeyEnv): string | null => FAULT[turnstileSetup(env)];

export function turnstileConfig(env: KeyEnv): TurnstileConfig | null {
  return turnstileSetup(env) === TurnstileSetup.On ? { secret: env.TURNSTILE_SECRET_KEY as string } : null;
}

export async function verifyTurnstile(token: string, config: TurnstileConfig | null, send: Send = fetch): Promise<TurnstileOutcome> {
  if (!config) {
    return TurnstileOutcome.Skipped;
  }

  if (!token) {
    return TurnstileOutcome.Failed;
  }

  try {
    const response = await send(SITEVERIFY_URL, {
      method: 'POST',
      body: new URLSearchParams({ secret: config.secret, response: token })
    });
    if (!response.ok) {
      return TurnstileOutcome.Failed;
    }

    const { success } = (await response.json()) as { success?: boolean };
    return success ? TurnstileOutcome.Passed : TurnstileOutcome.Failed;
  } catch {
    return TurnstileOutcome.Failed;
  }
}
