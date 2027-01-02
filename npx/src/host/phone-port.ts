import { PhoneState, type PhonePort, type PhoneRow, type PhoneView } from '../../../inspect/src/host/phone-port';
import { ownDoor, type Door } from '../../../inspect/src/host/share/door';
import type { PhoneGate } from '../../../inspect/src/host/share/phone-gate';
import { phoneLinkOf } from '../../../packages/share-protocol/src/phone-link';
import type { HostConfig } from './files';
import { hostKeyPrint } from './key-print';
import type { LinkLease } from './link-lease';
import { LinkEnd } from './link';

export enum LinkedBy {
  Person = 'person',
  Itself = 'itself'
}

export type PhonePortDeps = {
  register: () => Promise<HostConfig | null>;
  rejoin: () => Promise<HostConfig | null>;
  kept: () => Promise<HostConfig | null>;
  retire: (hostId: string) => Promise<void>;
  keys: () => Promise<{ publicKey: string; privateKey: string }>;
  gate: (hostId: string) => Promise<PhoneGate>;
  link: (opening: { config: HostConfig; privateKey: string; publicKey: string; phones: PhoneGate; signal: AbortSignal; door: Door; beat: () => void }) => Promise<LinkEnd>;
  account: () => Promise<string | null>;
  access: (hostId: string, remote: boolean) => Promise<boolean>;
  lease: Pick<LinkLease, 'claim'>;
  now: () => number;
};

export type AutoPhonePort = PhonePort & {
  join: () => Promise<boolean>;
  watch: () => Promise<void>;
  unlink: (only?: LinkedBy) => void;
  close: () => void;
  linked: () => boolean;
};

type Prepared = { config: HostConfig; gate: PhoneGate; publicKey: string; privateKey: string };

const STUCK_AFTER_MS = 45_000;

type Linked = { by: LinkedBy; abort: AbortController; beatAt: number };

export function phonePort(deps: PhonePortDeps): AutoPhonePort {
  let prepared: Prepared | null = null;
  let link: Linked | null = null;
  let joined: PhoneRow | null = null;
  let ended = false;
  let generation = 0;
  let queue: Promise<unknown> = Promise.resolve();
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((handle) => handle());

  const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
    const next = queue.then(run, run);
    queue = next;

    return next;
  };

  const stuck = (held: Linked) => deps.now() - held.beatAt > STUCK_AFTER_MS;

  const phonesOf = (gate: PhoneGate) => gate.devices().map(({ id, name, lastUsedAt }) => ({ id, name, lastUsedAt }));

  const prepare = async (config: HostConfig): Promise<Prepared> => {
    if (prepared?.config.id === config.id) {
      return prepared;
    }

    const { publicKey, privateKey } = await deps.keys();
    const gate = await deps.gate(config.id);
    gate.onEnrolled(tell);
    gate.onRemoved((id) => {
      joined = joined?.id === id ? null : joined;
      tell();
    });
    gate.onJoined(({ id, name, lastUsedAt }) => {
      joined = { id, name, lastUsedAt };
      tell();
    });
    prepared = { config, gate, publicKey, privateKey };

    return prepared;
  };

  const linkUp = async ({ config, gate, publicKey, privateKey }: Prepared, by: LinkedBy, since: number): Promise<boolean> => {
    const held = link && !stuck(link) ? link : null;
    if (held) {
      held.by = by === LinkedBy.Person ? by : held.by;

      return true;
    }
    link?.abort.abort();
    link = null;

    const owner = (await deps.account()) ?? '';
    if (since !== generation) {
      return false;
    }

    const opened = { by, abort: new AbortController(), beatAt: deps.now() };
    link = opened;
    const over = (end?: LinkEnd) => {
      const retired = end === LinkEnd.Closed;
      ended = !opened.abort.signal.aborted && !retired;
      link = link === opened ? null : link;
      retired && void inTurn(() => deps.retire(config.id)).catch(() => undefined);
    };
    void deps.link({ config, privateKey, publicKey, phones: gate, signal: opened.abort.signal, door: ownDoor(owner, () => opened.by === LinkedBy.Person), beat: () => void (opened.beatAt = deps.now()) }).then(over, () => over());

    return true;
  };

  const show = () =>
    inTurn(async (): Promise<PhoneView> => {
      const since = generation;
      const config = await deps.register();
      if (!config) {
        return { state: PhoneState.SignIn, phones: [] };
      }

      deps.lease.claim();
      ended = false;
      const ready = await prepare(config);
      if (!(await linkUp(ready, LinkedBy.Person, since))) {
        return { state: PhoneState.Unavailable, phones: [] };
      }

      return { state: PhoneState.Ready, link: phoneLinkOf(config.web, { hostId: config.id, keyPrint: hostKeyPrint(ready.publicKey), token: ready.gate.open() }), phones: phonesOf(ready.gate) };
    });

  const join = () =>
    inTurn(async () => {
      if (link && !stuck(link)) {
        return true;
      }

      if (ended) {
        return false;
      }

      const since = generation;
      const config = await deps.rejoin();
      if (!config) {
        return false;
      }

      return linkUp(await prepare(config), LinkedBy.Itself, since);
    });

  const watch = () =>
    inTurn(async () => {
      const config = prepared ? null : await deps.kept();
      config && (await prepare(config));
    });

  const unlink = (only?: LinkedBy) => {
    if (!link || (only && link.by !== only)) {
      return;
    }

    link.abort.abort();
    link = null;
  };

  const close = () => {
    generation += 1;
    unlink();
    joined = null;
    ended = false;
  };

  const list = async (): Promise<PhoneView> => ({ state: PhoneState.Ready, phones: prepared ? phonesOf(prepared.gate) : [], ...(joined && { joined }) });

  const remove = async (id: string): Promise<PhoneView> => {
    prepared?.gate.remove(id);

    return list();
  };

  const browsersOff = async (): Promise<PhoneView> => {
    const off = prepared ? await deps.access(prepared.config.id, false) : true;

    return { state: off ? PhoneState.Off : PhoneState.Unavailable, phones: prepared ? phonesOf(prepared.gate) : [] };
  };

  const changed = (handle: () => void) => (listeners.add(handle), () => void listeners.delete(handle));

  return { show, list, remove, browsersOff, changed, join, watch, unlink, close, linked: () => link !== null };
}
