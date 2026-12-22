import { readFileSync } from 'node:fs';
import { env } from '$env/dynamic/private';
import { envOf } from '../cloud-env/store';
import { closeOnRelay } from '$lib/server/cloud/relay-close';
import { sandboxStore } from './ledger-db';
import { providerKindOf } from './config';
import { ProviderKind } from './provider';
import { routedProvider } from './routed-provider';
import { providersOf } from './runtime';
import type { Deps } from './service';
import { sandboxDb } from './service-db';
import { sharesDb } from './shares-db';
import { ticketStore } from './tarball-live';
import { issueTicket } from './tarball-ticket';

const DEFAULT_HOST_PACKAGE = 'feega@latest';
const DEFAULT_REGION = 'fra1';
const ARCHIVE_ORIGIN = 'https://oh.feega.app';
const ARCHIVE_PATH = '/api/v1/cloud/sandbox/tarball';

export function sandboxDeps(): Deps | null {
  const providers = providersOf();
  const kind = providerKindOf(env);
  const secret = env.RELAY_SIGNING_SECRET;
  if (!providers[kind] || !secret) {
    return null;
  }

  const db = sandboxDb();
  const store = sandboxStore(db);

  return {
    provider: routedProvider({ providers, current: kind, kindOf: async (name) => (await store.byName(name))?.provider ?? null }),
    kind,
    store,
    shares: sharesDb(db, secret, closeOnRelay),
    env,
    projectEnv: async (projectId) => envOf(db, projectId),
    nowMs: Date.now,
    host: { spec: env.SANDBOX_HOST_PACKAGE || DEFAULT_HOST_PACKAGE, ...(env.SANDBOX_HOST_TARBALL && { bytes: readFileSync(env.SANDBOX_HOST_TARBALL) }) },
    region: env.SANDBOX_REGION || DEFAULT_REGION,
    baseSnapshotId: env.SANDBOX_BASE_SNAPSHOT_ID || null,
    ...(kind === ProviderKind.Agent37 && { archive: { url: `${env.SANDBOX_ARCHIVE_ORIGIN || ARCHIVE_ORIGIN}${ARCHIVE_PATH}`, issue: (ask) => issueTicket({ store: ticketStore(), nowMs: Date.now(), ...ask }) } })
  };
}
