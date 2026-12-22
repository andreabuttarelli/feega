import { describe, expect, it } from 'vitest';
import type { HostLink } from './host';
import { parsePairing } from './host-pair';
import { pairComputer, type PairPorts } from './pair-computer';
import type { SocketTarget } from './relay';

const OFFER = parsePairing('feega://pair?host=192.168.1.4&port=47633&token=tok&hk=KEY&hid=HID&local=ada-mac.local&label=Ada+Mac')!;

const ports = (): PairPorts & { targets: SocketTarget[]; closed: number } => {
  const made = {
    targets: [] as SocketTarget[],
    closed: 0,
    key: async () => ({ publicKey: 'PUB', sign: () => 'sig' }),
    deviceName: () => 'Ada iPhone',
    open: async (target: SocketTarget): Promise<HostLink> => {
      made.targets.push(target);
      target.phone?.done({ deviceId: 'dev1', where: { addresses: ['192.168.1.4'], port: 47633, label: 'Ada Mac', local: 'ada-mac.local' } }, target.url);

      return { send: () => undefined, listen: () => () => undefined, closed: () => () => undefined, close: () => void made.closed++ };
    }
  };

  return made;
};

describe('pairing a computer', () => {
  it('enrolls with the one-time token, the public key and the device name, pinned to the host key from the code', async () => {
    const p = ports();
    await pairComputer(OFFER, p);

    expect(p.targets[0].url).toBe('ws://192.168.1.4:47633/phone?enroll=1');
    expect(p.targets[0].alternates).toEqual(['ws://ada-mac.local:47633/phone?enroll=1']);
    expect(p.targets[0].seal).toEqual({ hostKey: 'KEY', hostId: 'HID' });
    expect(p.targets[0].phone?.auth).toEqual({ kind: 'enroll', token: 'tok', name: 'Ada iPhone', publicKey: 'PUB' });
  });

  it('returns the computer to remember, with the id the host gave this phone', async () => {
    const p = ports();

    expect(await pairComputer(OFFER, p)).toEqual({ id: 'HID', label: 'Ada Mac', deviceId: 'dev1', hostId: 'HID', hostKey: 'KEY', port: 47633, addresses: ['192.168.1.4', 'ada-mac.local'] });
  });

  it('closes the pairing connection, the real one is opened with the key', async () => {
    const p = ports();
    await pairComputer(OFFER, p);

    expect(p.closed).toBe(1);
  });

  it('fails when the computer never confirms', async () => {
    const p = ports();
    p.open = async () => ({ send: () => undefined, listen: () => () => undefined, closed: () => () => undefined });

    await expect(pairComputer(OFFER, p)).rejects.toThrow(/did not confirm/i);
  });
});
