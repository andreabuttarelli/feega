import { randomBytes } from 'node:crypto';
import { chmodSync, writeFileSync } from 'node:fs';
import type { OwnRoute } from '../../inspect/src/host/editor-server';
import { rejoinRoute, type Rejoined } from '../../inspect/src/host/rejoin-route';

const TOKEN_FILE_ENV = 'FEEGA_REJOIN_KEY_FILE';
const TOKEN_BYTES = 32;
const OWNER_ONLY = 0o600;

export function rejoinWiring(env: NodeJS.ProcessEnv, swap: (share: Rejoined) => Promise<boolean>): OwnRoute | null {
  const file = env[TOKEN_FILE_ENV];
  if (!file) {
    return null;
  }

  const token = randomBytes(TOKEN_BYTES).toString('hex');
  writeFileSync(file, `${token}\n`, { mode: OWNER_ONLY });
  chmodSync(file, OWNER_ONLY);

  return rejoinRoute({ token, swap });
}
