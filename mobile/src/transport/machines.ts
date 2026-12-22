import { ageOf } from '../age';
import { HostKind, type Host } from './relay';

export enum MachineRole {
  Computer = 'computer',
  Server = 'server'
}

const SERVER_PLATFORMS: ReadonlySet<string> = new Set(['linux']);

export const roleOf = (host: Pick<Host, 'kind' | 'platform'>): MachineRole | null => {
  if (host.kind === HostKind.Cloud) {
    return null;
  }

  return SERVER_PLATFORMS.has(host.platform ?? '') ? MachineRole.Server : MachineRole.Computer;
};

export const OFF_HINT: Record<MachineRole, string> = {
  [MachineRole.Computer]: 'It is off or asleep. Wake it and open Feega, then pull to refresh.',
  [MachineRole.Server]: 'It is not reporting. Check the server is running npx feega host.'
};

export function stateLine(host: Pick<Host, 'online' | 'lastSeenAt'>, now: number): string {
  if (host.online) {
    return 'On';
  }

  return host.lastSeenAt ? `Off, last seen ${ageOf(Date.parse(host.lastSeenAt), now)} ago` : 'Off, never seen';
}

export const ofRole = (hosts: Host[], role: MachineRole): Host[] => hosts.filter((host) => roleOf(host) === role);

export const ofCloud = (hosts: Host[]): Host[] => hosts.filter((host) => host.kind === HostKind.Cloud);

export function lastUsedFirst(hosts: Host[], lastUsedId: string | null): Host[] {
  const rank = (host: Host) => (host.id === lastUsedId ? 0 : host.online ? 1 : 2);

  return [...hosts].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
