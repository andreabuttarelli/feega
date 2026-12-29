import { describe, expect, it } from 'vitest';
import { ConnectionKind, connect, connectionLabel, type ConnectPorts, type Connection } from './connect';
import { Route } from './types';

const ports = (): ConnectPorts & { opened: string[] } => {
  const opened: string[] = [];

  return {
    opened,
    lan: async (computer) => (opened.push(`lan:${computer.id}`), { url: `ws://${computer.addresses[0]}/phone?device=${computer.deviceId}` }),
    link: async (address) => (opened.push(`link:${address}`), { url: `wss://${address}/feega-host`, headers: { cookie: 'c=1' } }),
    project: async (id) => (opened.push(`project:${id}`), { url: `wss://${id}/feega-host` }),
    relay: async (id) => (opened.push(`relay:${id}`), { url: `wss://${id}/feega-host`, headers: { cookie: 'c=1' } }),
    open: async (link) => (opened.push(`open:${link.url}`), { send: () => undefined, listen: () => () => undefined, closed: () => () => undefined })
  };
};

const COMPUTER = { id: 'h1', label: 'Ada Mac', deviceId: 'dev1', hostId: 'h1', hostKey: 'k', port: 47633, addresses: ['10.0.0.2'] };

describe('connect', () => {
  it('a paired computer on the local network is reached with its device key', async () => {
    const p = ports();
    const transport = await connect({ kind: ConnectionKind.Lan, computer: COMPUTER }, p);

    expect(transport.route).toBe(Route.Host);
    expect(p.opened).toEqual(['lan:h1', 'open:ws://10.0.0.2/phone?device=dev1']);
  });

  it('a remote computer goes through the relay', async () => {
    const p = ports();
    const transport = await connect({ kind: ConnectionKind.Remote, hostId: 'h1', name: 'Mac' }, p);

    expect(transport.route).toBe(Route.Host);
    expect(p.opened).toEqual(['relay:h1', 'open:wss://h1/feega-host']);
  });

  it('a relay you run is reached with the link feega relay token prints, no account', async () => {
    const p = ports();
    const transport = await connect({ kind: ConnectionKind.Link, link: 'my.relay', name: 'My relay' }, p);

    expect(transport.route).toBe(Route.Host);
    expect(p.opened).toEqual(['link:my.relay', 'open:wss://my.relay/feega-host']);
    expect(connectionLabel({ kind: ConnectionKind.Link, link: 'my.relay', name: 'My relay' })).toBe('My relay');
  });

  it('a Feega Cloud machine goes through the relay and is the cloud route', async () => {
    const p = ports();
    const transport = await connect({ kind: ConnectionKind.Cloud, hostId: 'c1', name: 'Cloud 1' }, p);

    expect(transport.route).toBe(Route.Cloud);
  });
});

describe('connectionLabel', () => {
  it.each<[Connection, string]>([
    [{ kind: ConnectionKind.Lan, computer: COMPUTER }, 'Ada Mac'],
    [{ kind: ConnectionKind.Remote, hostId: 'h1', name: 'Studio Mac' }, 'Studio Mac'],
    [{ kind: ConnectionKind.Cloud, hostId: 'c1', name: 'Cloud 1' }, 'Feega Cloud · Cloud 1']
  ])('names %j', (connection, label) => {
    expect(connectionLabel(connection)).toBe(label);
  });
});
