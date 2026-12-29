import { HostTransport, type Mirrors, type HostLink } from './host';
import type { Computer } from './host-pair';
import type { SocketTarget } from './relay';
import type { Outbox } from './outbox';
import { Route } from './types';

export enum ConnectionKind {
  Lan = 'lan',
  Remote = 'remote',
  Cloud = 'cloud',
  Link = 'link',
  Project = 'project'
}

export type Connection =
  | { kind: ConnectionKind.Lan; computer: Computer }
  | { kind: ConnectionKind.Remote; hostId: string; name: string }
  | { kind: ConnectionKind.Cloud; hostId: string; name: string }
  | { kind: ConnectionKind.Link; link: string; name: string }
  | { kind: ConnectionKind.Project; projectId: string; name: string };

export type ConnectPorts = {
  lan: (computer: Computer) => Promise<SocketTarget>;
  relay: (hostId: string) => Promise<SocketTarget>;
  link: (link: string) => Promise<SocketTarget>;
  project: (projectId: string) => Promise<SocketTarget>;
  open: (target: SocketTarget) => Promise<HostLink>;
};

type Adapter = { target: (connection: any, ports: ConnectPorts) => Promise<SocketTarget>; route: Route; label: (connection: any) => string };

const ADAPTERS: Record<ConnectionKind, Adapter> = {
  [ConnectionKind.Lan]: {
    target: (connection: Extract<Connection, { kind: ConnectionKind.Lan }>, ports) => ports.lan(connection.computer),
    route: Route.Host,
    label: (connection: Extract<Connection, { kind: ConnectionKind.Lan }>) => connection.computer.label
  },
  [ConnectionKind.Remote]: {
    target: (connection: Extract<Connection, { kind: ConnectionKind.Remote }>, ports) => ports.relay(connection.hostId),
    route: Route.Host,
    label: (connection: Extract<Connection, { kind: ConnectionKind.Remote }>) => connection.name
  },
  [ConnectionKind.Link]: {
    target: (connection: Extract<Connection, { kind: ConnectionKind.Link }>, ports) => ports.link(connection.link),
    route: Route.Host,
    label: (connection: Extract<Connection, { kind: ConnectionKind.Link }>) => connection.name
  },
  [ConnectionKind.Project]: {
    target: (connection: Extract<Connection, { kind: ConnectionKind.Project }>, ports) => ports.project(connection.projectId),
    route: Route.Cloud,
    label: (connection: Extract<Connection, { kind: ConnectionKind.Project }>) => connection.name
  },
  [ConnectionKind.Cloud]: {
    target: (connection: Extract<Connection, { kind: ConnectionKind.Cloud }>, ports) => ports.relay(connection.hostId),
    route: Route.Cloud,
    label: (connection: Extract<Connection, { kind: ConnectionKind.Cloud }>) => `Feega Cloud · ${connection.name}`
  }
};

export async function connect(connection: Connection, ports: ConnectPorts, outbox: Outbox | null = null, mirrors?: Mirrors): Promise<HostTransport> {
  const adapter = ADAPTERS[connection.kind];
  const link = await ports.open(await adapter.target(connection, ports));

  return new HostTransport(link, adapter.route, outbox, mirrors);
}

export const connectionLabel = (connection: Connection): string => ADAPTERS[connection.kind].label(connection);
