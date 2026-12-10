import { env } from '$env/dynamic/private';
import { credentialsOf } from './config';
import type { SandboxProvider } from './provider';
import { realSdk } from './sdk';
import { vercelProvider } from './vercel-provider';

const DEFAULT_REGION = 'fra1';

let held: SandboxProvider | null = null;

export function sandboxProvider(): SandboxProvider | null {
  const credentials = credentialsOf(env);
  if (!credentials) {
    return null;
  }

  held ??= vercelProvider({ sdk: realSdk(credentials), credentials, region: env.SANDBOX_REGION || DEFAULT_REGION });

  return held;
}
