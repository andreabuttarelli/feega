import type { Session } from '@supabase/supabase-js';
import Constants from 'expo-constants';
import { cloudTarget } from './cloud/enter';
import { projectLinkId } from './cloud/chat-id';
import { clearWake } from './cloud/use-wake';
import { phonePush } from './notify/phone-push';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState as Foreground } from 'react-native';
import { fetchAccount, Reach, type AccountReach } from './account';
import { savedSession, supabase } from './auth/supabase';
import { isLive, sessionAfter } from './auth/opening';
import { restoreSaved } from './transport/restore';
import { chunkedStorage } from './auth/secure-chunks';
import { persisted } from './persisted';
import { AWAY_MS, Reachable, Search, reachableOf } from './cloud/away';
import { listProjects, projectOfHost } from './projects';
import { ConnectionKind, connect, connectionLabel, type Connection, type ConnectPorts } from './transport/connect';
import { Computer as ComputerState, connectOwnComputer, leftComputers, seekComputer, sought, type Sought } from './transport/auto-connect';
import { EmptyTransport } from './transport/empty';
import { apartLabels, plainName } from './transport/computer-names';
import { Hub, type Source } from './transport/hub';
import { ONE_CHAT } from './state/one-chat';
import { book, loadBook } from './transport/trail-book';
import { TrailTransport } from './transport/trail-transport';
import { sameHost } from './transport/same-computer';
import type { HostTransport } from './transport/host';
import { forgetDeviceKey, loadDeviceKey } from './transport/device-key';
import { mergeAddresses, socketUrls, type Computer, type PairingOffer } from './transport/host-pair';
import { OfflineTransport, remembering, Snapshots } from './transport/offline';
import { sealedShelf } from './transport/vault';
import { clearDeviceFiles, deviceFiles, FilesRoot } from './transport/device-files';
import type { Mirrors } from './transport/host';
import { Outbox } from './transport/outbox';
import { pairComputer } from './transport/pair-computer';
import { WRONG_COMPUTER, pairFlow, sealedPrint, type Enrolling } from './transport/pair-flow';
import { phoneOwner } from './transport/phone-owner';
import { phoneLink } from './transport/link-log';
import { LinkState, Recovery, recoveryOf } from './transport/reconnect';
import { Attaching, type AttachingPorts } from './transport/attaching';
import { attachHost, listHosts, relayLinkOf, webFetch, type Api } from './transport/relay';
import { openSocket } from './transport/socket-link';
import type { Where } from './transport/phone-auth';
import type { Proposal, Transport } from './transport/types';

import { API_BASE, PHONE_QR } from './config';

export { API_BASE };
const PASSWORD_RECOVERY = 'PASSWORD_RECOVERY';
const ONBOARDED_KEY = 'feega.onboarded';
const CONNECTIONS_KEY = 'feega.connections';

export enum Phase {
  Loading = 'loading',
  Ready = 'ready'
}

type Linked = { id: string; label: string; connection: Connection; host: HostTransport | null; source: Source };

type Status = { state: LinkState; note: string };

type Kept = { outbox: Outbox; snapshots: Snapshots };

const NEW_ID_CHARS = 8;
const NOT_OWNER = 'Chat from outside needs this computer to belong to this account and to run the latest Feega.';

type AppState = {
  phase: Phase;
  settled: boolean;
  onboarded: boolean;
  session: Session | null;
  recovering: boolean;
  recovered: () => void;
  account: AccountReach | null;
  transport: Transport;
  connected: boolean;
  openChat: string | null;
  setOpenChat: (id: string | null) => void;
  linked: { id: string; label: string; online: boolean; state: LinkState; note: string; recovery: Recovery; paired: boolean }[];
  computer: Sought;
  away: boolean;
  project: string | null;
  setProject: (project: string | null) => void;
  api: () => Api | null;
  finishOnboarding: () => Promise<void>;
  use: (connection: Connection) => Promise<unknown>;
  enterProject: (projectId: string, name: string) => Promise<Transport>;
  projectOpen: (projectId: string) => boolean;
  reconnect: () => void;
  pairWith: (offer: PairingOffer) => Promise<void>;
  pairWithCode: (text: string) => Promise<void>;
  joinOwnComputer: () => Promise<boolean>;
  drop: (id: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AppState | null>(null);

const emptyTransport = new EmptyTransport();
const chunked = chunkedStorage(persisted);
const left = leftComputers(persisted);
const DEFAULT_DEVICE_NAME = 'iPhone';
const outboxKey = (id: string) => `feega.outbox.${id}`;
const waitingPictures = (id: string) => sealedShelf(deviceFiles(id, FilesRoot.Outbox), persisted);
const snapshotKey = (id: string) => `feega.snapshot.${id}`;

const idOf = (connection: Connection): string => {
  if (connection.kind === ConnectionKind.Lan) {
    return connection.computer.id;
  }

  if (connection.kind === ConnectionKind.Project) {
    return projectLinkId(connection.projectId);
  }

  return connection.kind === ConnectionKind.Link ? `link-${connection.name}` : connection.hostId;
};

const nameOf = (connection: Connection): string => plainName(connection.kind === ConnectionKind.Lan ? connection.computer.label : connection.name);

const isTemporary = (connection: Connection): connection is Extract<Connection, { kind: ConnectionKind.Link }> => connection.kind === ConnectionKind.Link;

const OWN_KINDS: ReadonlySet<ConnectionKind> = new Set([ConnectionKind.Lan, ConnectionKind.Remote]);

const isProject = (connection: Connection): boolean => connection.kind === ConnectionKind.Project;

const isLan = (connection: Connection): connection is Extract<Connection, { kind: ConnectionKind.Lan }> => connection.kind === ConnectionKind.Lan;

const newId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 2 + NEW_ID_CHARS)}`;

const LINK_LOG_KEY = 'feega.linkLog';
const deviceName = (): string => Constants.deviceName ?? DEFAULT_DEVICE_NAME;

const pendingSleep = new Map<string, () => void>();

const sleeper = (id: string) => (ms: number) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      pendingSleep.delete(id);
      resolve();
    };
    const timer = setTimeout(done, ms);
    pendingSleep.set(id, done);
  });

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState(Phase.Loading);
  const [settled, setSettled] = useState(false);
  const [offlineLong, setOfflineLong] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [links, setLinks] = useState<Linked[]>([]);
  const [project, setProject] = useState<string | null>(null);
  const [account, setAccount] = useState<AccountReach | null>(null);
  const [openChat, setOpenChat] = useState<string | null>(null);
  const [inFront, setInFront] = useState(Foreground.currentState !== 'background');
  const [status, setStatus] = useState<Record<string, Status>>({});
  const enrolling = useRef<Enrolling | null>(null);
  const dropped = useRef(new Set<string>());
  const lastCards = useRef(new Map<string, Proposal[]>());
  const mirrors = useRef(new Map<string, Mirrors>());
  const kept = useRef(new Map<string, Promise<Kept>>());
  const linksNow = useRef<Linked[]>([]);
  linksNow.current = links;
  const attachPorts = useRef<AttachingPorts<Connection, HostTransport, Transport> | null>(null);
  const [attaching] = useState(() => new Attaching<Connection, HostTransport, Transport>(() => attachPorts.current!));
  const latestJoin = useRef<() => Promise<boolean>>(async () => false);
  const joining = useRef(false);
  const refused = useRef(new Map<string, string>());
  const [seeking, setSeeking] = useState(sought(ComputerState.Looking));
  const restoredFor = useRef<string | null>(null);
  const bootUser = useRef<string | null>(null);
  const signedOut = useRef(false);
  const live = isLive(session);
  const signedIn = useRef<string | null>(null);
  signedIn.current = session?.user.id ?? null;

  const api = useCallback((): Api | null => (session && isLive(session) ? { base: API_BASE, token: session.access_token, send: webFetch } : null), [session]);

  const keptFor = useCallback((id: string): Promise<Kept> => {
    const known = kept.current.get(id);
    if (known) {
      return known;
    }

    const opened = (async () => ({
      outbox: await Outbox.open({ load: () => chunked.getItem(outboxKey(id)), save: (text) => chunked.setItem(outboxKey(id), text), pictures: waitingPictures(id) }, newId),
      snapshots: await chunked.removeItem(snapshotKey(id)).then(() => Snapshots.open(sealedShelf(deviceFiles(id), persisted)))
    }))();
    kept.current.set(id, opened);

    return opened;
  }, []);

  const forgetKept = useCallback(
    async (id: string) => {
      await (await keptFor(id)).outbox.saved();
      await chunked.removeItem(outboxKey(id));
      await waitingPictures(id).clear();
      await (await keptFor(id)).snapshots.forget();
      kept.current.delete(id);
      mirrors.current.delete(id);
    },
    [keptFor]
  );

  const remember = useCallback(async (next: Linked[]) => {
    const keep = next.map((link) => link.connection).filter((connection) => !isTemporary(connection));
    await persisted.set(CONNECTIONS_KEY, JSON.stringify(keep));
  }, []);

  const learned = useCallback(
    (computerId: string, where: Where, url: string) => {
      const reached = new URL(url.replace(/^ws:/, 'http:')).hostname;
      setLinks((current) => {
        const next = current.map((link) => {
          if (!isLan(link.connection) || link.id !== computerId) {
            return link;
          }

          const { computer } = link.connection;
          const addresses = mergeAddresses([reached], mergeAddresses(where.addresses, mergeAddresses([where.local], computer.addresses)));

          return { ...link, connection: { ...link.connection, computer: { ...computer, port: where.port, label: where.label || computer.label, addresses } } };
        });
        void remember(next);

        return next;
      });
    },
    [remember]
  );

  const ports = useCallback(
    (): ConnectPorts => ({
      lan: async (computer) => {
        const key = await loadDeviceKey(persisted, computer.hostId);
        const [url, ...alternates] = socketUrls(computer, `device=${computer.deviceId}`);

        return {
          url,
          alternates,
          seal: { hostKey: computer.hostKey, hostId: computer.hostId },
          phone: {
            auth: { kind: 'prove', deviceId: computer.deviceId, hostId: computer.hostId, sign: key.sign },
            done: (authed, reached) => learned(computer.id, authed.where, reached)
          }
        };
      },
      relay: async (hostId) => {
        const current = api();
        if (!current) {
          throw new Error('Sign in first.');
        }

        const ticket = await attachHost(current, hostId);
        if (!ticket.ownerGrant) {
          throw new Error(NOT_OWNER);
        }

        const target = await relayLinkOf(ticket.url, webFetch, ticket.ownerGrant);
        const pending = enrolling.current?.hostId === hostId ? enrolling.current : null;
        if (pending && (!target.seal || sealedPrint(target.seal.hostKey) !== pending.keyPrint)) {
          throw new Error(WRONG_COMPUTER);
        }

        const { device, claimed } = await phoneOwner(persisted, hostId, pending, deviceName());

        return { ...target, owner: { ...target.owner!, device, claimed } };
      },
      link: (link) => relayLinkOf(link, webFetch),
      project: async (projectId) => {
        const current = api();
        if (!current) {
          throw new Error('Sign in first.');
        }

        return cloudTarget(current, projectId);
      },
      open: openSocket
    }),
    [api, learned]
  );

  const linkedProject = useCallback(
    async (connection: Connection): Promise<string | null> => {
      const current = api();
      if (!current || isTemporary(connection) || isLan(connection) || connection.kind === ConnectionKind.Project) {
        return null;
      }

      try {
        const [hosts, projects] = await Promise.all([listHosts(current), listProjects(current)]);
        const host = hosts.find((candidate) => candidate.id === connection.hostId);

        return host ? projectOfHost(host, projects) : null;
      } catch {
        return null;
      }
    },
    [api]
  );

  const mark = useCallback((id: string, state: LinkState, note: string) => {
    phoneLink.note(state, note);
    setStatus((current) => ({ ...current, [id]: { state, note } }));
  }, []);

  useEffect(() => void phoneLink.keepIn({ read: () => chunked.getItem(LINK_LOG_KEY), write: (text) => chunked.setItem(LINK_LOG_KEY, text) }), []);

  const hold = useCallback(
    async (connection: Connection) => {
      const id = idOf(connection);
      const { outbox, snapshots } = await keptFor(id);
      const source: Source = { id, label: nameOf(connection), project: isProject(connection) ? nameOf(connection) : null, scoped: isProject(connection), reachable: false, transport: new OfflineTransport(snapshots, outbox) };
      setLinks((current) => (current.some((link) => link.id === id) ? current : [...current, { id, label: nameOf(connection), connection, host: null, source }]));
    },
    [keptFor]
  );

  const keep = useCallback((connection: Connection) => attaching.keep(connection), [attaching]);

  const lost = useCallback(
    (connection: Connection, closing: HostTransport) => {
      const id = idOf(connection);
      mark(id, LinkState.Reconnecting, '');
      void (async () => {
        const { outbox, snapshots } = await keptFor(id);
        setLinks((current) => current.map((link) => (link.id === id && link.host === closing ? { ...link, host: null, source: { ...link.source, reachable: false, transport: new OfflineTransport(snapshots, outbox) } } : link)));
      })();
    },
    [keptFor, mark]
  );

  const open = useCallback(
    async (connection: Connection) => {
      const id = idOf(connection);
      const lan = isTemporary(connection) ? null : await keptFor(id);
      const held = mirrors.current.get(id) ?? new Map();
      mirrors.current.set(id, held);
      const host = await connect(connection, ports(), lan?.outbox ?? null, held);
      const project = connection.kind === ConnectionKind.Project ? connection.name : await linkedProject(connection);
      const transport: Transport = lan ? remembering(host, lan.snapshots) : host;
      const label = nameOf(connection);

      const show = (): Transport => {
        const replaced = linksNow.current.filter((existing) => existing.id !== id && isLan(existing.connection) && isLan(connection) && sameHost(existing.connection.computer, connection.computer));
        replaced.forEach((old) => (dropped.current.add(old.id), pendingSleep.get(old.id)?.(), old.host?.close()));
        dropped.current.delete(id);
        connection.kind === ConnectionKind.Remote && void left.remove(connection.hostId);
        mark(id, LinkState.Connected, '');
        setLinks((current) => {
          const known = current.find((existing) => existing.id === id);
          const latest = known && isLan(known.connection) && isLan(connection) ? { ...connection, computer: known.connection.computer } : connection;
          const next = [...current.filter((existing) => existing.id !== id && !replaced.some((old) => old.id === existing.id)),{ id, label, connection: latest, host, source: { id, label, project, scoped: isProject(connection), transport } }];
          void remember(next);

          return next;
        });

        return transport;
      };

      return { host, show };
    },
    [ports, remember, linkedProject, keptFor, mark]
  );

  attachPorts.current = {
    id: idOf,
    open,
    lost,
    retries: (connection) => recoveryOf(connection.kind) === Recovery.Retry,
    stopped: (id) => dropped.current.has(id),
    sleep: sleeper,
    wake: (id) => pendingSleep.get(id)?.(),
    onState: mark,
    now: Date.now
  };

  const use = useCallback((connection: Connection) => attaching.use(connection), [attaching]);

  const enterProject = useCallback(
    async (projectId: string, name: string): Promise<Transport> => {
      const open = linksNow.current.find((link) => link.id === projectLinkId(projectId) && link.host !== null);

      return open ? open.source.transport : use({ kind: ConnectionKind.Project, projectId, name });
    },
    [use]
  );

  const projectOpen = useCallback((projectId: string): boolean => linksNow.current.some((link) => link.id === projectLinkId(projectId) && link.host !== null), []);

  const joinOwnComputer = useCallback(async (): Promise<boolean> => {
    const hasComputer = (): boolean => linksNow.current.some((link) => link.host && OWN_KINDS.has(link.connection.kind));
    const seen = (next: Sought | null): void => void (next && setSeeking((known) => (known.state === next.state && known.name === next.name && known.why === next.why ? known : next)));
    const current = api();
    if (!current || joining.current || linksNow.current.some((link) => link.host && !isProject(link.connection))) {
      return hasComputer();
    }

    const owner = signedIn.current;
    joining.current = true;
    let joined = false;
    await connectOwnComputer({
      refused: refused.current,
      still: () => signedIn.current === owner,
      hosts: () => listHosts(current),
      store: persisted,
      use: async (host) => {
        await use({ kind: ConnectionKind.Remote, hostId: host.id, name: host.name });
        joined = true;
      },
      scanFirst: (why) => void (PHONE_QR && router.push({ pathname: '/pair', params: { why } }))
    })
      .then(seen)
      .finally(() => (joining.current = false));

    return joined || hasComputer();
  }, [api, use]);

  latestJoin.current = joinOwnComputer;

  const pairWith = useCallback(
    async (offer: PairingOffer) => {
      const computer = await pairComputer(offer, { key: (hostId) => loadDeviceKey(persisted, hostId), open: openSocket, deviceName });
      await use({ kind: ConnectionKind.Lan, computer });
    },
    [use]
  );

  const pairWithCode = useCallback(
    (text: string) =>
      pairFlow(text, {
        web: API_BASE,
        signedIn: () => api() !== null,
        hosts: () => listHosts(api()!),
        enroll: (code) => void (enrolling.current = code),
        use
      }),
    [api, use]
  );

  useEffect(() => {
    (async () => {
      ONE_CHAT && (await loadBook());
      setOnboarded((await persisted.get(ONBOARDED_KEY)) === '1');
      const saved: Connection[] = JSON.parse((await persisted.get(CONNECTIONS_KEY)) ?? '[]');
      const computers = saved.filter(isLan);
      await Promise.all(computers.map((connection) => hold(connection)));
      computers.forEach((connection) => (mark(idOf(connection), LinkState.Reconnecting, ''), keep(connection)));
      const onPhone = await savedSession();
      bootUser.current = onPhone?.user.id ?? null;
      setSession((!signedOut.current && onPhone) || (await supabase.auth.getSession()).data.session);
      setPhase(Phase.Ready);
    })();

    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      event === PASSWORD_RECOVERY && setRecovering(true);
      signedOut.current = event === 'SIGNED_OUT';
      setSession((current) => sessionAfter(event, next, current));
    });
    const foreground = Foreground.addEventListener('change', (next) => {
      const active = next === 'active';
      setInFront(active);
      linksNow.current.forEach((link) => link.host?.watching(active));
      active && [...pendingSleep.values()].forEach((wake) => wake());
      active && void latestJoin.current();
      !active && kept.current.forEach((opened) => void opened.then((one) => one.snapshots.flush()));
    });

    return () => {
      data.subscription.unsubscribe();
      foreground.remove();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      restoredFor.current = null;
      setSettled(false);
      return;
    }

    const restoring = `${session.user.id}:${live}`;
    if (restoredFor.current === restoring) {
      return;
    }
    restoredFor.current = restoring;

    const saved = async (): Promise<Connection[]> => JSON.parse((await persisted.get(CONNECTIONS_KEY)) ?? '[]');
    void restoreSaved<Connection>(session.user.id, {
      store: persisted,
      bootUser: bootUser.current,
      live,
      saved,
      discard: async (gone) => {
        await Promise.all(gone.map((connection) => forgetKept(idOf(connection))));
        await clearDeviceFiles();
        await book.forgetAll();
        await persisted.set(CONNECTIONS_KEY, JSON.stringify((await saved()).filter(isLan)));
      },
      isLan,
      isProject,
      hold: async (connection) => {
        const id = idOf(connection);
        dropped.current.delete(id);
        await hold(connection);
        isProject(connection) || mark(id, LinkState.Reconnecting, '');
      },
      reach: use,
      retry: keep
    })
      .then(async (reached) => void (reached || !live || (await latestJoin.current())))
      .finally(() => setSettled(true));
  }, [session, live]);

  useEffect(() => {
    if (!live || !settled || !inFront) {
      return;
    }

    let over = false;
    void seekComputer({ join: () => latestJoin.current(), sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)), stopped: () => over });

    return () => void (over = true);
  }, [session?.user.id, live, settled, inFront]);

  const leaveRemote = useCallback(() => {
    linksNow.current.filter((link) => !isLan(link.connection)).forEach((link) => (dropped.current.add(link.id), link.host?.close()));
    setLinks((current) => current.filter((link) => isLan(link.connection)));
  }, []);

  const drop = useCallback(
    async (id: string) => {
      const closing = linksNow.current.find((link) => link.id === id);
      dropped.current.add(id);
      pendingSleep.get(id)?.();
      if (closing && isLan(closing.connection)) {
        closing.host?.leave();
        await forgetDeviceKey(persisted, closing.connection.computer.hostId);
      }
      if (closing && closing.connection.kind === ConnectionKind.Remote) {
        const { hostId } = closing.connection;
        await (await phoneOwner(persisted, hostId, null, deviceName())).forget();
        await left.add(hostId);
      }
      if (closing && !isTemporary(closing.connection)) {
        closing.host?.close();
        await forgetKept(id);
      }

      setLinks((current) => {
        const next = current.filter((link) => link.id !== id);
        void remember(next);

        return next;
      });
    },
    [remember, forgetKept]
  );

  useEffect(() => {
    if (!session) {
      setAccount(null);
      return;
    }

    if (!isLive(session)) {
      return;
    }

    (async () => {
      const first = await fetchAccount({ base: API_BASE, token: session.access_token, send: webFetch });
      if (first.reach !== Reach.SignedOut) {
        setAccount(first);
        return;
      }

      const renewed = await supabase.auth.refreshSession();
      const token = renewed.data.session?.access_token;
      setAccount(token ? await fetchAccount({ base: API_BASE, token, send: webFetch }) : first);
    })();
  }, [session]);

  useEffect(() => {
    session || leaveRemote();
  }, [session]);

  useEffect(() => {
    refused.current.clear();
    setSeeking(sought(ComputerState.Looking));
  }, [session?.user.id]);

  const computers = links.filter((link) => !isProject(link.connection)).map((link) => ({ online: (status[link.id]?.state ?? LinkState.Connected) === LinkState.Connected }));
  const search = settled ? Search.Done : Search.Running;
  const soonAway = session !== null && reachableOf(computers, search, 0) === Reachable.Unsure;
  const away = session !== null && reachableOf(computers, search, offlineLong ? AWAY_MS : 0) === Reachable.Nothing;

  useEffect(() => {
    if (!soonAway) {
      setOfflineLong(false);
      return;
    }

    const timer = setTimeout(() => setOfflineLong(true), AWAY_MS);

    return () => clearTimeout(timer);
  }, [soonAway]);

  const hub = useMemo(() => (links.length ? new Hub(links.map((link) => link.source), undefined, lastCards.current) : null), [links]);
  const transport = useMemo<Transport>(() => (hub ? (ONE_CHAT ? new TrailTransport(hub, book) : hub) : emptyTransport), [hub]);

  const value = useMemo<AppState>(
    () => ({
      phase,
      settled,
      onboarded,
      session,
      recovering,
      recovered: () => setRecovering(false),
      account,
      transport,
      connected: hub !== null,
      openChat,
      setOpenChat,
      linked: links.filter((link) => !isProject(link.connection)).map((link) => {
        const now = status[link.id] ?? { state: LinkState.Connected, note: '' };
        const apart = apartLabels(links.map((other) => ({ id: other.id, label: connectionLabel(other.connection), port: isLan(other.connection) ? other.connection.computer.port : null })));

        return { id: link.id, label: apart[link.id], online: now.state === LinkState.Connected, state: now.state, note: now.note, recovery: recoveryOf(link.connection.kind), paired: isLan(link.connection) };
      }),
      away,
      project,
      setProject,
      api,
      finishOnboarding: async () => {
        await persisted.set(ONBOARDED_KEY, '1');
        setOnboarded(true);
      },
      use,
      enterProject,
      projectOpen,
      computer: session ? seeking : sought(ComputerState.None),
      reconnect: () => {
        refused.current.clear();
        setSeeking(sought(ComputerState.Looking));
        linksNow.current.filter((link) => !isProject(link.connection)).forEach((link) => keep(link.connection));
        void latestJoin.current();
      },
      pairWith,
      pairWithCode,
      joinOwnComputer,
      drop,
      signOut: async () => {
        await phonePush.unregister(api());
        const staying = linksNow.current.filter((link) => isLan(link.connection));
        leaveRemote();
        setProject(null);
        await remember(staying);
        await Promise.all([...kept.current.values()].map(async (opened) => (await opened).snapshots.forget()));
        await clearDeviceFiles();
        await book.forgetAll();
        await clearWake();
        await supabase.auth.signOut();
      }
    }),
    [seeking, phase, settled, away, onboarded, session, recovering, account, openChat, hub, transport, links, status, project, api, use, enterProject, pairWith, pairWithCode, joinOwnComputer, drop, leaveRemote]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useApp = (): AppState => {
  const state = useContext(Ctx);
  if (!state) {
    throw new Error('useApp needs AppStateProvider');
  }

  return state;
};
