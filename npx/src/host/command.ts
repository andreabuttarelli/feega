import { HostAction, proofHeader } from '../../../packages/share-protocol/src/host-proof';
import { baseOf, relayHostUrl } from '../../../packages/share-protocol/src/operator';
import { phoneLinkOf, PHONE_LINK_TTL_MS } from '../../../packages/share-protocol/src/phone-link';
import { newSid } from '../../../packages/share-protocol/src/sid';
import type { PhoneGate } from '../../../inspect/src/host/share/phone-gate';
import { HostCommand } from '../args';
import { hostKeyPrint } from './key-print';
import { Reply, type HostApi } from './api';
import type { HostConfig, HostFiles } from './files';
import { LinkEnd } from './link';
import { serviceOf, type ServiceJob } from './service';

export enum HostAuth {
  Account = 'account',
  Operator = 'operator'
}

export type HostOptions = { roots: string[]; name?: string; relay?: string; web?: string; allowUnsealed?: true };

export type Opening = { config: HostConfig; privateKey: string; publicKey: string; phones?: PhoneGate };

export type HostCommandDeps = {
  command: HostCommand;
  mode: HostAuth;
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
  phoneQr: boolean;
  phones: (hostId: string) => Promise<PhoneGate>;
  showCode: (link: string) => void;
  sleep: (ms: number) => Promise<void>;
  service: { install: (job: ServiceJob) => Promise<void>; uninstall: (job: ServiceJob) => Promise<void> };
};

const OK = 0;
const FAILED = 1;
const LINK_EXIT: Record<LinkEnd, number> = { [LinkEnd.Stopped]: OK, [LinkEnd.Revoked]: FAILED, [LinkEnd.Refused]: FAILED, [LinkEnd.Closed]: FAILED };
const DEFAULT_CAPS = { agents: true, terminal: false };
const HOSTS_PATH = '/app/hosts';

const unsealedOf = (allow: true | undefined) => (allow ? { allowUnsealed: true as const } : {});

const hostsPage = (web: string) => `${web.replace(/\/+$/, '')}${HOSTS_PATH}`;

async function signedIn(deps: Pick<HostCommandDeps, 'bearer' | 'signIn'>): Promise<string | null> {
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
  if (deps.mode === HostAuth.Operator) {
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

const SIGN_IN_FIRST = 'feega pair: sign in first, then run npx feega pair again.';

export type PhoneHostDeps = Pick<HostCommandDeps, 'mode' | 'options' | 'files' | 'api' | 'web' | 'relay' | 'hostname' | 'version' | 'platform' | 'bearer' | 'signIn' | 'say'>;

export async function phoneHost(deps: PhoneHostDeps): Promise<HostConfig | null> {
  const { files, say } = deps;
  if (deps.mode === HostAuth.Operator) {
    say('feega pair: a phone connects through your Feega account. Sign in, without your own relay key.');

    return null;
  }

  const bearer = await signedIn(deps);
  if (!bearer) {
    say(SIGN_IN_FIRST);

    return null;
  }

  const kept = await files.read();
  if (kept) {
    const on = await deps.api.access(bearer, kept.id, { remote: true });
    on || say('feega pair: could not turn on phone access in your account. Try again.');

    return on ? servingOf(deps, kept) : null;
  }

  return registered(deps, bearer);
}

const servingOf = ({ options }: PhoneHostDeps, kept: HostConfig): HostConfig => ({ ...kept, roots: options.roots.length ? options.roots : kept.roots });

async function registered(deps: PhoneHostDeps, bearer: string): Promise<HostConfig | null> {
  const { files, options, say } = deps;
  const keys = await files.key();
  const name = options.name ?? deps.hostname;
  const pair = await deps.api.pair(bearer, { name, publicKey: keys.publicKey, platform: deps.platform, version: deps.version });
  if ('refused' in pair) {
    say(`feega pair: pairing refused (${pair.refused}).`);

    return null;
  }

  const confirmed = (await deps.api.confirm(bearer, pair.code)) && (await deps.api.access(bearer, pair.id, { shared: false, remote: true }));
  if (!confirmed) {
    say('feega pair: your account did not accept this computer. Try again.');

    return null;
  }

  const config: HostConfig = { id: pair.id, name, web: options.web ?? deps.web, relay: options.relay ?? deps.relay, roots: options.roots, caps: DEFAULT_CAPS, ...unsealedOf(options.allowUnsealed) };
  await files.write(config);

  return config;
}

export async function rejoinedHost(deps: PhoneHostDeps): Promise<HostConfig | null> {
  const bearer = (await deps.files.forbidden()) ? null : await deps.bearer();
  if (!bearer) {
    return null;
  }

  const kept = await deps.files.read();
  if (!kept) {
    return registered(deps, bearer);
  }

  return !kept.selfHosted && (await deps.api.owns(bearer, kept.id)) ? servingOf(deps, kept) : null;
}

export async function retiredHost({ bearer, api, files }: Pick<PhoneHostDeps, 'bearer' | 'api' | 'files'>, hostId: string): Promise<void> {
  const token = await bearer();
  token && (await api.revoke(token, hostId));
  await files.forget();
}

function offerCodes(deps: HostCommandDeps, gate: PhoneGate, config: HostConfig, publicKey: string): () => void {
  const abort = new AbortController();
  const show = () => deps.showCode(phoneLinkOf(config.web, { hostId: config.id, keyPrint: hostKeyPrint(publicKey), token: gate.open() }));
  gate.onEnrolled((device) => {
    deps.say(`feega pair: ${device.name} connected. It reconnects by itself while this stays running.`);
    abort.abort();
  });

  void (async () => {
    while (!abort.signal.aborted) {
      show();
      await deps.sleep(PHONE_LINK_TTL_MS);
    }
  })();

  return () => abort.abort();
}

async function exitOf(deps: HostCommandDeps, config: HostConfig, end: LinkEnd): Promise<number> {
  if (end === LinkEnd.Closed) {
    await retiredHost(deps, config.id);
    deps.say('feega host: run the same command again to set this computer up anew.');
  }

  return LINK_EXIT[end];
}

async function pair(deps: HostCommandDeps): Promise<number> {
  if (!deps.phoneQr) {
    deps.say('feega pair: not available yet.');

    return FAILED;
  }

  const config = await phoneHost(deps);
  if (!config) {
    return FAILED;
  }

  const keys = await deps.files.key();
  const gate = await deps.phones(config.id);
  const stop = offerCodes(deps, gate, config, keys.publicKey);
  const end = await deps.link({ config, privateKey: keys.privateKey, publicKey: keys.publicKey, phones: gate });
  stop();

  return exitOf(deps, config, end);
}

async function run(deps: HostCommandDeps): Promise<number> {
  const config = await paired(deps);
  if (!config) {
    return FAILED;
  }

  const keys = await deps.files.key();

  return exitOf(deps, config, await deps.link({ config, privateKey: keys.privateKey, publicKey: keys.publicKey }));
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

  if (deps.mode === HostAuth.Operator) {
    await deps.service.uninstall(serviceOf({ roots: config.roots }, process.env)).catch(() => undefined);
    await deps.files.forget();
    await deps.files.forbid();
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
  await deps.files.forbid();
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

  if (deps.mode === HostAuth.Operator) {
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
  [HostCommand.Status]: status,
  [HostCommand.Pair]: pair
};

export const runHostCommand = (deps: HostCommandDeps): Promise<number> => COMMANDS[deps.command](deps);
