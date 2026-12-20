import { HostTransport, type HostLink } from './host';
import type { PairingOffer } from './host-pair';
import type { SocketTarget } from './relay';
import { Route } from './types';

export enum ConnectionKind {
  Lan = 'lan',
  Remote = 'remote',
  Cloud = 'cloud',
  Link = 'link'
}

export type Connection =
  | { kind: ConnectionKind.Lan; offer: PairingOffer }
  | { kind: ConnectionKind.Remote; hostId: string; name: string }
  | { kind: ConnectionKind.Cloud; hostId: string; name: string }
  | { kind: ConnectionKind.Link; link: string; name: string };

export type ConnectPorts = {
  pair: (offer: PairingOffer) => Promise<SocketTarget>;
  relay: (hostId: string) => Promise<SocketTarget>;
  link: (link: string) => Promise<SocketTarget>;
  open: (target: SocketTarget) => Promise<HostLink>;
};

type Adapter = { target: (connection: any, ports: ConnectPorts) => Promise<SocketTarget>; route: Route; label: (connection: any) => string };

const ADAPTERS: Record<ConnectionKind, Adapter> = {
  [ConnectionKind.Lan]: {
    target: (connection: Extract<Connection, { kind: ConnectionKind.Lan }>, ports) => ports.pair(connection.offer),
    route: Route.Host,
    label: (connection: Extract<Connection, { kind: ConnectionKind.Lan }>) => `This network · ${connection.offer.host}`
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
  [ConnectionKind.Cloud]: {
    target: (connection: Extract<Connection, { kind: ConnectionKind.Cloud }>, ports) => ports.relay(connection.hostId),
    route: Route.Cloud,
    label: (connection: Extract<Connection, { kind: ConnectionKind.Cloud }>) => `Feega Cloud · ${connection.name}`
  }
};

export async function connect(connection: Connection, ports: ConnectPorts): Promise<HostTransport> {
  const adapter = ADAPTERS[connection.kind];
  const link = await ports.open(await adapter.target(connection, ports));

  return new HostTransport(link, adapter.route);
}

export const connectionLabel = (connection: Connection): string => ADAPTERS[connection.kind].label(connection);
