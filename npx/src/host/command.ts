import { HostAction, proofHeader } from '../../../packages/share-protocol/src/host-proof';
import { baseOf, relayHostUrl } from '../../../packages/share-protocol/src/operator';
import { newSid } from '../../../packages/share-protocol/src/sid';
import { HostCommand } from '../args';
import { Reply, type HostApi } from './api';
import type { HostConfig, HostFiles } from './files';
import { LinkEnd } from './link';
import { serviceOf, type ServiceJob } from './service';

export enum HostMode {
  Account = 'account',
  Operator = 'operator'
}

export type HostOptions = { roots: string[]; name?: string; relay?: string; web?: string; allowUnsealed?: true };

export type Opening = { config: HostConfig; privateKey: string; publicKey: string };

export type HostCommandDeps = {
  command: HostCommand;
  mode: HostMode;
  options: HostOptions;
  files: HostFiles;
  api: HostApi;
  web: string;
  relay: string;
  hostname: string;
  version: string;
  platform: string;
  bearer: () => Promise<string | null>;
  signIn: () => Promise<number>;
  say: (line: string) => void;
  link: (opening: Opening) => Promise<LinkEnd>;
  service: { install: (job: ServiceJob) => Promise<void>; uninstall: (job: ServiceJob) => Promise<void> };
};

const OK = 0;
const FAILED = 1;
const LINK_EXIT: Record<LinkEnd, number> = { [LinkEnd.Stopped]: OK, [LinkEnd.Revoked]: FAILED, [LinkEnd.Refused]: FAILED };
const DEFAULT_CAPS = { agents: true, terminal: false };
const HOSTS_PATH = '/app/hosts';

const unsealedOf = (allow: true | undefined) => (allow ? { allowUnsealed: true as const } : {});

const hostsPage = (web: string) => `${web.replace(/\/+$/, '')}${HOSTS_PATH}`;

async function signedIn(deps: HostCommandDeps): Promise<string | null> {
  const known = await deps.bearer();
  if (known) {
    return known;
  }
  if ((await deps.signIn()) !== OK) {
    return null;
  }

  return deps.bearer();
}

async function operated(deps: HostCommandDeps): Promise<HostConfig | null> {
  const { files, options } = deps;
  const kept = await files.read();
  const relay = relayHostUrl(options.relay ?? kept?.relay ?? deps.relay);
  const config: HostConfig = { id: kept?.id ?? newSid(), name: options.name ?? kept?.name ?? deps.hostname, web: baseOf(relay), relay, roots: options.roots.length ? options.roots : (kept?.roots ?? []), caps: kept?.caps ?? DEFAULT_CAPS, selfHosted: true, ...unsealedOf(options.allowUnsealed ?? kept?.allowUnsealed) };
  await files.write(config);

  return config;
}

async function paired(deps: HostCommandDeps): Promise<HostConfig | null> {
  if (deps.mode === HostMode.Operator) {
    return operated(deps);
  }

  const { files, options, say } = deps;
  const kept = await files.read();
  if (kept) {
    const next = { ...kept, relay: options.relay ?? kept.relay, roots: options.roots.length ? options.roots : kept.roots, ...unsealedOf(options.allowUnsealed ?? kept.allowUnsealed) };
    await files.write(next);

    return next;
  }

  const bearer = await signedIn(deps);
  if (!bearer) {
    say('feega host: sign in first, then run npx feega host again.');

    return null;
  }

  const keys = await files.key();
  const name = options.name ?? deps.hostname;
  const pair = await deps.api.pair(bearer, { name, publicKey: keys.publicKey, platform: deps.platform, version: deps.version });
  if ('refused' in pair) {
    say(`feega host: pairing refused (${pair.refused}).`);

    return null;
  }

  const config: HostConfig = { id: pair.id, name, web: options.web ?? deps.web, relay: options.relay ?? deps.relay, roots: options.roots, caps: DEFAULT_CAPS, ...unsealedOf(options.allowUnsealed) };
  await files.write(config);
  say(`feega host: pairing code ${pair.code}`);
  say(`feega host: open ${hostsPage(config.web)} and enter it to pair this computer.`);
  say('feega host: Remote access stays off until you tick it there.');

  return config;
}

async function run(deps: HostCommandDeps): Promise<number> {
  const config = await paired(deps);
  if (!config) {
    return FAILED;
  }

  const keys = await deps.files.key();

  return LINK_EXIT[await deps.link({ config, privateKey: keys.privateKey, publicKey: keys.publicKey })];
}

async function install(deps: HostCommandDeps): Promise<number> {
  const config = await deps.files.read();
  if (!config) {
    deps.say('feega host: run npx feega host once first and confirm the pairing code, then install.');

    return FAILED;
  }

  await deps.service.install(serviceOf({ roots: config.roots, relay: config.relay, web: config.web }, process.env));
  deps.say('feega host: installed. It starts at login and restarts if it stops.');

  return OK;
}

async function revoke(deps: HostCommandDeps): Promise<number> {
  const config = await deps.files.read();
  if (!config) {
    deps.say('feega host: this computer is not a host.');

    return OK;
  }

  if (deps.mode === HostMode.Operator) {
    await deps.service.uninstall(serviceOf({ roots: config.roots }, process.env)).catch(() => undefined);
    await deps.files.forget();
    deps.say('feega host: removed from this computer. To close it on the relay for good, change the relay signing key.');

    return OK;
  }

  const bearer = await signedIn(deps);
  if (!bearer || !(await deps.api.revoke(bearer, config.id))) {
    deps.say('feega host: could not revoke it in your account. Nothing was deleted here. Revoke it on the Hosts page, or sign in and try again.');

    return FAILED;
  }

  await deps.service.uninstall(serviceOf({ roots: config.roots }, process.env)).catch(() => undefined);
  await deps.files.forget();
  deps.say('feega host: revoked. The key on this computer is deleted.');

  return OK;
}

const STATUS_LINE: Record<Reply, string> = {
  [Reply.Token]: 'paired, remote access on',
  [Reply.Waiting]: 'waiting for the pairing code to be confirmed',
  [Reply.RemoteOff]: 'paired, remote access is off',
  [Reply.Revoked]: 'revoked',
  [Reply.Refused]: 'not recognised by the account',
  [Reply.Unreachable]: 'cannot reach Feega'
};

async function status(deps: HostCommandDeps): Promise<number> {
  const config = await deps.files.read();
  if (!config) {
    deps.say('feega host: this computer is not a host.');

    return FAILED;
  }

  if (deps.mode === HostMode.Operator) {
    deps.say(`feega host: ${config.name} (${config.id}) on ${config.relay}, signed with your own relay key`);

    return OK;
  }

  const keys = await deps.files.key();
  const answer = await deps.api.token(config.id, await proofHeader(keys.privateKey, config.id, HostAction.Token, Date.now()), { version: deps.version, platform: deps.platform });
  deps.say(`feega host: ${config.name} (${config.id}) on ${config.relay}`);
  deps.say(`feega host: ${STATUS_LINE[answer.reply]}`);

  return OK;
}

const COMMANDS: Record<HostCommand, (deps: HostCommandDeps) => Promise<number>> = {
  [HostCommand.Run]: run,
  [HostCommand.Install]: install,
  [HostCommand.Uninstall]: async (deps) => {
    await deps.service.uninstall(serviceOf({ roots: [] }, process.env));
    deps.say('feega host: service removed.');

    return OK;
  },
  [HostCommand.Revoke]: revoke,
  [HostCommand.Status]: status
};

export const runHostCommand = (deps: HostCommandDeps): Promise<number> => COMMANDS[deps.command](deps);
