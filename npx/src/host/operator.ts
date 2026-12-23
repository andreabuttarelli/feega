import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RelayCommand, type Args, type Run } from '../args';
import { Mint, OPERATOR_KEY_ENV, clientLink, mintToken, originOf } from '../../../packages/share-protocol/src/operator';
import { newSid } from '../../../packages/share-protocol/src/sid';
import { OwnerReply } from '../../../inspect/src/host/share/owner-device';
import { Reply, type HostApi } from './api';

const DIR = '.feega';
const KEY_FILE = 'relay-key';
const PRIVATE_FILE = 0o600;
const PRIVATE_DIR = 0o700;
const KEY_BYTES = 32;
const OK = 0;
const FAILED = 1;
const SELF_HOSTED = 'self_hosted';
const NEEDS_KEY = `feega relay: no signing key. Run npx feega relay key, or set ${OPERATOR_KEY_ENV}.`;

export type KeyStore = { read: () => Promise<string | null>; write: (key: string) => Promise<void> };

export function keyStore(home: string): KeyStore {
  const dir = join(home, DIR);
  const path = join(dir, KEY_FILE);

  return {
    read: async () => {
      const text = await readFile(path, 'utf8').catch(() => '');

      return text.trim() || null;
    },
    write: async (key) => {
      await mkdir(dir, { recursive: true, mode: PRIVATE_DIR });
      await writeFile(path, `${key}\n`, { mode: PRIVATE_FILE });
    }
  };
}

export async function operatorKeyOf(env: NodeJS.ProcessEnv, store: KeyStore): Promise<string | null> {
  return env[OPERATOR_KEY_ENV] || (await store.read());
}

export function operatorApi({ key, relay }: { key: string; relay: string }): HostApi {
  return {
    pair: async () => ({ refused: SELF_HOSTED }),
    confirm: async () => false,
    access: async () => false,
    token: async (id) => ({ reply: Reply.Token, token: await mintToken({ key, kind: Mint.Host, sid: id }), origin: originOf(relay, id) }),
    revoke: async () => false,
    owner: async () => ({ reply: OwnerReply.Refused })
  };
}

type RelayArgs = Extract<Args, { run: Run.Relay }>;

export type RelayDeps = { args: RelayArgs; env: NodeJS.ProcessEnv; store: KeyStore; say: (line: string) => void; localHostKey: (sid: string) => Promise<string | null> };

async function makeKey({ env, store, say }: RelayDeps): Promise<number> {
  const known = await operatorKeyOf(env, store);
  const key = known ?? randomBytes(KEY_BYTES).toString('base64url');
  if (!known) {
    await store.write(key);
  }

  say(`feega relay: key in ~/${DIR}/${KEY_FILE}. Give it to your relay:`);
  say(`${OPERATOR_KEY_ENV}=${key}`);

  return OK;
}

async function mint({ args, env, store, say, localHostKey }: RelayDeps): Promise<number> {
  if (args.command !== RelayCommand.Token) {
    return FAILED;
  }

  const key = await operatorKeyOf(env, store);
  if (!key) {
    say(NEEDS_KEY);

    return FAILED;
  }

  if (args.kind === Mint.Host) {
    const sid = args.sid ?? newSid();
    say(`host id ${sid}`);
    say(await mintToken({ key, kind: Mint.Host, sid, ttlS: args.ttlS }));

    return OK;
  }

  if (!args.sid || !args.relay) {
    say('feega relay: a client link needs --sid <host id> and --relay <wss://address>.');

    return FAILED;
  }

  const token = await mintToken({ key, kind: Mint.Client, sid: args.sid, role: args.role, name: args.name, ttlS: args.ttlS });
  say(clientLink(args.relay, args.sid, token, args.hostKey ?? (await localHostKey(args.sid)) ?? undefined));

  return OK;
}

export const runRelayCommand = (deps: RelayDeps): Promise<number> => (deps.args.command === RelayCommand.Key ? makeKey(deps) : mint(deps));
