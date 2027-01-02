import { readFileSync } from 'node:fs';
import { env } from '$env/dynamic/private';
import { envOf } from '../cloud-env/store';
import { closeOnRelay } from '$lib/server/cloud/relay-close';
import { sandboxStore } from './ledger-db';
import { providerKindOf } from './config';
import { ProviderKind } from './provider';
import { routedProvider } from './routed-provider';
import { providersOf } from './runtime';
import { deployedVersion, hostPackageOf, isImageTarball } from './host-package';
import { githubWrite } from './github-write';
import { isOwnRepo, ownRepoOf } from './own-files';
import { supabaseSaved } from './saved-db';
import { teamInstallationUrl } from '$lib/server/github-account/team-live';
import { sendMail, type Mailer } from './alert-mail';
import { saveOrCopy } from './backstop';
import { cleaningOf } from './clean-live';
import { supabaseCopies } from './copy';
import { sendEmail } from '$lib/server/email';
import { hubForOrg } from '$lib/server/site-edit/live-hub';
import type { Deps } from './service';
import { afterReply } from '$lib/server/after-reply';
import { grantProTry } from '../subscription/pro-credits';
import { sandboxDb } from './service-db';
import { sparesDb } from './spares-db';
import { machineProjectsDb } from './machine-projects';
import { openPersonal } from '$lib/server/projects/personal';
import { sharesDb } from './shares-db';
import { ticketStore } from './tarball-live';
import { issueTicket } from './tarball-ticket';
import { CREDENTIAL_TTL_MS, mintCredential } from './machine-credential';
import { globalGate, ownerAlertPort } from '../spend/global-gate-db';
import { alertOwner } from '../spend/owner-alert';

const DEFAULT_REGION = 'fra1';
const SAVE_OUT_ON = '1';
const NO_HOST_PACKAGE = 'Agent37 machines refused: SANDBOX_HOST_PACKAGE must be the host tarball on the template image (/vercel/<name>.tgz), not a version from npm';
const ARCHIVE_ORIGIN = 'https://oh.feega.app';
const ARCHIVE_PATH = '/api/v1/cloud/sandbox/tarball';
const DELTA_PATH = '/api/v1/cloud/sandbox/delta';
const ALONE = 1;

async function isAlone(db: ReturnType<typeof sandboxDb>, orgId: string): Promise<boolean> {
  const { count, error } = await db.from('orgs_members').select('user_id', { count: 'exact', head: true }).eq('org_id', orgId);

  return !error && count === ALONE;
}

export function sandboxDeps(): Deps | null {
  const providers = providersOf();
  const kind = providerKindOf(env);
  if (kind === ProviderKind.Agent37 && !isImageTarball(env.SANDBOX_HOST_PACKAGE)) {
    console.error(NO_HOST_PACKAGE);
  }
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
    machineProjects: machineProjectsDb(db),
    repoOf: async (projectId) => {
      const { data, error } = await db.from('team_projects').select('repo').eq('id', projectId).maybeSingle();
      if (error || !data) {
        throw new Error(error ? `repo read failed: ${error.message}` : `project missing: ${projectId}`);
      }

      return (data as { repo: string | null }).repo;
    },
    alone: (orgId) => isAlone(db, orgId),
    personalSpace: (orgId, userId) => openPersonal(db, { orgId, userId }, new Date()),
    personalIds: async (projectIds) => {
      if (projectIds.length === 0) {
        return new Set();
      }
      const { data, error } = await db.from('team_projects').select('id').in('id', projectIds).not('personal_of', 'is', null);
      if (error) {
        return new Set();
      }

      return new Set(((data ?? []) as { id: string }[]).map((row) => String(row.id)));
    },
    spares: sparesDb(db),
    shares: sharesDb(db, secret, closeOnRelay, machineProjectsDb(db).sharesOf),
    env,
    projectEnv: async (projectId) => envOf(db, projectId),
    nowMs: Date.now,
    later: afterReply,
    host: { spec: hostPackageOf(env.SANDBOX_HOST_PACKAGE, deployedVersion()), ...(env.SANDBOX_HOST_TARBALL && { bytes: readFileSync(env.SANDBOX_HOST_TARBALL) }) },
    region: env.SANDBOX_REGION || DEFAULT_REGION,
    baseSnapshotId: env.SANDBOX_BASE_SNAPSHOT_ID || null,
    spend: globalGate(),
    proTry: (orgId) => grantProTry(db, orgId, Date.now()),
    credential: async (row, projectId) => ({
      token: await mintCredential({ sbx: row.id, org: row.orgId, sub: row.createdBy, ...(projectId && projectId !== row.projectId && { prj: projectId }) }, secret, Date.now()),
      expiresAtMs: Date.now() + CREDENTIAL_TTL_MS
    }),
    ownerAlert: (kind, text) => alertOwner(ownerAlertPort(), kind, text, Date.now()),
    webOrigin: env.SANDBOX_ARCHIVE_ORIGIN || ARCHIVE_ORIGIN,
    ...(kind === ProviderKind.Agent37 && { archive: { url: `${env.SANDBOX_ARCHIVE_ORIGIN || ARCHIVE_ORIGIN}${ARCHIVE_PATH}`, deltaUrl: `${env.SANDBOX_ARCHIVE_ORIGIN || ARCHIVE_ORIGIN}${DELTA_PATH}`, issue: (ask) => issueTicket({ store: ticketStore(), nowMs: Date.now(), ...ask }) } })
  };

  if (env.SANDBOX_SAVE_OUT === SAVE_OUT_ON) {
    deps.saved = supabaseSaved(db);
    deps.github = async (orgId) => {
      const hub = await hubForOrg(orgId);

      return hub ? githubWrite({ token: hub.token }) : null;
    };
    deps.copies = supabaseCopies(db);
    const mailer: Mailer = {
      origin: env.SANDBOX_ARCHIVE_ORIGIN || ARCHIVE_ORIGIN,
      emailOf: async (userId) => ((await db.from('profiles').select('email').eq('id', userId).maybeSingle()).data as { email: string | null } | null)?.email ?? null,
      send: (mail) => sendEmail(mail)
    };
    deps.alert = async (row, kind, deleteOnMs) => void (await sendMail(mailer, { userId: row.createdBy, projectId: row.projectId, repo: row.repo }, kind, deleteOnMs));
    deps.installUrl = async (orgId, repo) => (isOwnRepo(repo) ? null : teamInstallationUrl(orgId, repo));
    deps.cleaning = cleaningOf({
      saved: deps.saved,
      copies: deps.copies,
      github: deps.github,
      mailer,
      creatorOf: async (projectId) => ((await db.from('team_projects').select('created_by').eq('id', projectId).maybeSingle()).data as { created_by: string } | null)?.created_by ?? null,
      nowMs: Date.now
    });
    deps.saveOut = async (row) => (await saveOrCopy(deps, row)).stop;
    deps.savePlace = async (row, projectId, place) => {
      const proj = await deps.machineProjects?.find(row.id, projectId);
      if (!proj?.baseSha) {
        return false;
      }

      const repo = (await deps.repoOf!(projectId)) ?? ownRepoOf(projectId);

      return (await saveOrCopy(deps, { row, projectId, repo, baseSha: proj.baseSha, place })).stop;
    };
  }

  return deps;
}
