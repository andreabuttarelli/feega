import { HostAction, proofHeader } from '../../../packages/share-protocol/src/host-proof';
import { Reply, type HostApi, type HostProject } from './api';

export enum LinkEnd {
  Stopped = 'stopped',
  Revoked = 'revoked',
  Refused = 'refused',
  Closed = 'closed'
}

export type Connection = { close: () => void };

export type Opening = { token: string; origin: string; ticket: () => Promise<string | null>; onEnded: (refusedWith?: number) => void };

export type KeepLinked = {
  id: string;
  privateKey: string;
  version: string;
  platform: string;
  heartbeatMs: number;
  signal: AbortSignal;
  api: HostApi;
  say: (line: string) => void;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  connect: (opening: Opening) => Connection;
  projects?: () => HostProject[];
};

const LINE = {
  waiting: 'feega host: waiting for you to confirm the pairing code on the Hosts page.',
  remoteOff: 'feega host: paired, remote access is off. Turn it on at the Hosts page to let your team in.',
  revoked: 'feega host: this host was revoked. Run npx feega host revoke to clear its key, then pair again.',
  refused: 'feega host: the account does not recognise this key. Run npx feega host revoke, then pair again.',
  linked: 'feega host: connected, your team can open this host.',
  offline: 'feega host: cannot reach Feega, retrying.',
  closed: 'feega host: this computer was closed for good to phones, it needs a new address.'
} as const;

const HTTP_GONE = 410;

const turnedAway = (status: number) => `feega host: phones cannot reach this computer yet (the connection was refused with ${status}), retrying.`;

export async function keepLinked({ id, privateKey, version, platform, heartbeatMs, signal, api, say, now, sleep, connect, projects }: KeepLinked): Promise<LinkEnd> {
  let connection: Connection | null = null;
  let latest = '';
  let told: string | null = null;

  const tell = (key: keyof typeof LINE) => {
    if (told !== key) {
      say(LINE[key]);
      told = key;
    }
  };

  const drop = () => {
    connection?.close();
    connection = null;
  };

  let gone = false;
  let refusedWith: number | undefined;
  let wake: () => void = () => undefined;
  const closed = new Promise<void>((resolve) => (wake = resolve));

  const ended = (status?: number) => {
    connection = null;
    if (status === HTTP_GONE) {
      gone = true;
      wake();

      return;
    }

    if (status !== undefined && status !== refusedWith) {
      say(turnedAway(status));
      refusedWith = status;
    }
  };

  signal.addEventListener('abort', drop);

  while (!signal.aborted) {
    if (gone) {
      tell('closed');

      return LinkEnd.Closed;
    }

    const proof = await proofHeader(privateKey, id, HostAction.Token, now());
    const listed = projects?.();
    const answer = await api.token(id, proof, { version, platform, ...(listed !== undefined && { projects: listed }) });
    if (signal.aborted) {
      break;
    }

    if (answer.reply === Reply.Revoked || answer.reply === Reply.Refused) {
      drop();
      tell(answer.reply === Reply.Revoked ? 'revoked' : 'refused');

      return answer.reply === Reply.Revoked ? LinkEnd.Revoked : LinkEnd.Refused;
    }

    if (answer.reply === Reply.Token) {
      latest = answer.token;
      connection ??= connect({ token: answer.token, origin: answer.origin, ticket: async () => latest, onEnded: ended });
      tell('linked');
    }
    if (answer.reply === Reply.Waiting) {
      tell('waiting');
    }
    if (answer.reply === Reply.RemoteOff) {
      drop();
      tell('remoteOff');
    }
    if (answer.reply === Reply.Unreachable) {
      tell('offline');
    }

    await Promise.race([sleep(heartbeatMs), closed]);
  }

  drop();

  return LinkEnd.Stopped;
}
