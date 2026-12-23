import { parseDotenv, type Var } from './vars';

export enum Kind {
  Public = 'public',
  Test = 'test',
  Secret = 'secret'
}

export type Pasted = { name: string; value: string; kind: Kind; include: boolean };

const PUBLIC_PREFIXES = ['PUBLIC_', 'NEXT_PUBLIC_', 'VITE_', 'EXPO_PUBLIC_', 'NUXT_PUBLIC_', 'REACT_APP_'];
const TEST_VALUES = [/^sk_test_/, /^rk_test_/, /^pk_test_/];
const LIVE_VALUES = [/^sk_live_/, /^rk_live_/, /^whsec_/, /^sk-ant-/, /^sk-proj-/, /^sk-[A-Za-z0-9]{20,}/, /^ghp_/, /^gho_/, /^github_pat_/, /^AKIA[0-9A-Z]{16}$/, /^xox[abp]-/, /^SG\./];
const SERVICE_ROLES: ReadonlySet<string> = new Set(['service_role', 'supabase_admin']);

function roleOf(value: string): string | null {
  const payload = value.split('.')[1];
  if (!payload) {
    return null;
  }

  try {
    const padded = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '=');

    return (JSON.parse(atob(padded)) as { role?: unknown }).role as string | null;
  } catch {
    return null;
  }
}

const isPublicName = (name: string): boolean => PUBLIC_PREFIXES.some((prefix) => name.startsWith(prefix));

export function kindOf(name: string, value: string): Kind {
  if (TEST_VALUES.some((format) => format.test(value))) {
    return Kind.Test;
  }
  if (LIVE_VALUES.some((format) => format.test(value)) || SERVICE_ROLES.has(roleOf(value) ?? '')) {
    return Kind.Secret;
  }

  return isPublicName(name) ? Kind.Public : Kind.Secret;
}

const HINTS: [RegExp, string][] = [
  [/SUPABASE_URL$/, 'The address of your Supabase project. In Supabase, open Project Settings, then API, and copy the Project URL.'],
  [/SUPABASE_ANON_KEY$|SUPABASE_PUBLISHABLE_KEY$/, 'The public key of your Supabase project. In Supabase, open Project Settings, then API, and copy the anon public key.'],
  [/SUPABASE_SERVICE_ROLE_KEY$/, 'The private admin key of your Supabase project. In Supabase, open Project Settings, then API, and copy the service role key. Anyone holding it can read and change all your data. You can leave this empty unless the site needs admin access.'],
  [/STRIPE_SECRET_KEY$/, 'Your Stripe private key. In Stripe, open Developers, then API keys. Use the test key while you build.'],
  [/STRIPE_PUBLISHABLE_KEY$|STRIPE_PUBLIC_KEY$/, 'Your Stripe public key. In Stripe, open Developers, then API keys.'],
  [/STRIPE_WEBHOOK_SECRET$/, 'The signing secret of your Stripe webhook. In Stripe, open Developers, then Webhooks.'],
  [/^DATABASE_URL$/, 'The address of your database, with its password. Your database provider shows it as the connection string.'],
  [/^OPENAI_API_KEY$/, 'Your OpenAI key. In OpenAI, open API keys.'],
  [/^RESEND_API_KEY$/, 'Your Resend key. In Resend, open API Keys.']
];

export function hintOf(name: string): string | null {
  return HINTS.find(([format]) => format.test(name))?.[1] ?? null;
}

export function pastedKeys(text: string, wanted: string[]): Pasted[] {
  const names = new Set(wanted);

  return parseDotenv(text)
    .filter(({ key, value }) => names.has(key) && value !== '')
    .map(({ key, value }) => {
      const kind = kindOf(key, value);

      return { name: key, value, kind, include: kind !== Kind.Secret };
    });
}

export function keysToSave(typed: Record<string, string>, pasted: Pasted[]): Var[] {
  const given = Object.entries(typed)
    .map(([key, value]) => ({ key, value: value.trim() }))
    .filter(({ value }) => value !== '');
  const typedNames = new Set(given.map(({ key }) => key));
  const ticked = pasted.filter(({ include, name }) => include && !typedNames.has(name)).map(({ name, value }) => ({ key: name, value }));

  return [...given, ...ticked];
}
