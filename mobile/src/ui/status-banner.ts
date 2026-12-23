import { LinkState } from '../transport/reconnect';

export function troubleOf<T extends { state: LinkState }>(linked: T[]): T | undefined {
  const anyWorks = linked.some((link) => link.state === LinkState.Connected);

  return linked.find((link) => link.state === LinkState.Repair || (link.state !== LinkState.Connected && !anyWorks));
}

export enum Banner {
  Computer = 'computer',
  None = 'none'
}

type Linked = { label: string; online: boolean };

export type Status = { banner: Banner; label: string; online: boolean };

export function statusOf(input: { connected: boolean; linked: Linked[] }): Status {
  const first = input.linked.find((link) => link.online) ?? input.linked[0];
  if (input.connected && first) {
    return { banner: Banner.Computer, label: first.label, online: first.online };
  }

  return { banner: Banner.None, label: '', online: false };
}
