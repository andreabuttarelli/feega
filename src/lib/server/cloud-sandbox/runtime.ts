import { env } from '$env/dynamic/private';
import { timed } from './timed-http';
import { PROVIDER_CALL_TIMEOUT_MS } from './limits';
import { agent37Provider, type Http } from './agent37-provider';
import { agent37KeyOf, agent37RegionOf, agent37TemplateOf, credentialsOf, providerKindOf } from './config';
import { ProviderKind, type SandboxProvider } from './provider';
import type { Providers } from './routed-provider';
import { realSdk } from './sdk';
import { vercelProvider } from './vercel-provider';

const DEFAULT_REGION = 'fra1';

const fetched: Http = timed((url, init) => fetch(url, init), PROVIDER_CALL_TIMEOUT_MS);

let held: Providers | null = null;

export function providersOf(): Providers {
  const credentials = credentialsOf(env);
  const key = agent37KeyOf(env);

  held ??= {
    [ProviderKind.Vercel]: credentials ? vercelProvider({ sdk: realSdk(credentials), credentials, region: env.SANDBOX_REGION || DEFAULT_REGION }) : null,
    [ProviderKind.Agent37]: key ? agent37Provider({ http: fetched, key, region: agent37RegionOf(env), nowMs: Date.now, template: agent37TemplateOf(env) }) : null
  };

  return held;
}

export const sandboxProvider = (): SandboxProvider | null => providersOf()[providerKindOf(env)];
