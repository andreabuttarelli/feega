import { readFileSync } from 'node:fs';
import { env } from '$env/dynamic/private';
import { envOf } from '../cloud-env/store';
import { closeOnRelay } from '$lib/server/cloud/relay-close';
import { sandboxStore } from './ledger-db';
import { providerKindOf } from './config';
import { ProviderKind } from './provider';
import { routedProvider } from './routed-provider';
import { providersOf } from './runtime';
import { githubWrite } from './github-write';
import { supabaseSaved } from './saved-db';
import { Alert, saveOrCopy } from './backstop';
import { supabaseCopies } from './copy';
import { sendEmail } from '$lib/server/email';
import { hubForOrg } from '$lib/server/site-edit/live-hub';
import type { Deps } from './service';
import { sandboxDb } from './service-db';
import { sharesDb } from './shares-db';
import { ticketStore } from './tarball-live';
import { issueTicket } from './tarball-ticket';

const DEFAULT_HOST_PACKAGE = 'feega@latest';
const DEFAULT_REGION = 'fra1';
const SAVE_OUT_ON = '1';
const ALERT_MAIL: Record<Alert, (repo: string) => { subject: string; text: string; html: string }> = {
  [Alert.NotSaved]: (repo) => mail(`Your work on ${repo} is not saved`, `Feega could not save your work on ${repo} to GitHub or keep a private copy. Your machine is still running so nothing is lost yet. Open the project, connect GitHub or allow write access, and save.`),
  [Alert.Lost]: (repo) => mail(`Your machine for ${repo} was stopped`, `Feega could not save your work on ${repo} to GitHub or keep a private copy for six hours after the machine was due to stop, so it was stopped. Unsaved changes made in that machine may be lost.`)
};
const mail = (subject: string, text: string) => ({ subject, text, html: `<p>${text}</p>` });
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

  const deps: Deps = {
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

  if (env.SANDBOX_SAVE_OUT === SAVE_OUT_ON) {
    deps.saved = supabaseSaved(db);
    deps.github = async (orgId) => {
      const hub = await hubForOrg(orgId);

      return hub ? githubWrite({ token: hub.token }) : null;
    };
    deps.copies = supabaseCopies(db);
    deps.alert = async (row, kind) => {
      const { data } = await db.from('profiles').select('email').eq('id', row.createdBy).maybeSingle();
      const to = (data as { email: string | null } | null)?.email;
      if (to) {
        await sendEmail({ to, ...ALERT_MAIL[kind](row.repo) });
      }
    };
    deps.saveOut = async (row) => (await saveOrCopy(deps, row)).stop;
  }

  return deps;
}
