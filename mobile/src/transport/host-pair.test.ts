import { describe, expect, it } from 'vitest';
import { computerOf, mergeAddresses, parsePairing, socketUrls } from './host-pair';

const QR = 'feega://pair?host=192.168.1.4&port=47633&token=abc&hk=KEY&hid=HID&local=ada-mac.local&label=Ada+Mac';

describe('parsePairing', () => {
  it('reads the QR payload, with the host key that the phone pins', () => {
    expect(parsePairing(QR)).toEqual({ host: '192.168.1.4', port: 47633, token: 'abc', hostKey: 'KEY', hostId: 'HID', local: 'ada-mac.local', label: 'Ada Mac' });
  });

  it.each(['https://feega.app', 'feega://pair?host=h&port=x&token=t&hk=k&hid=i', 'feega://pair?host=h&port=1&hk=k&hid=i', 'feega://pair?host=h&port=1&token=t', 'feega://pair?host=h&port=1&token=t&hk=k', 'nonsense', 'feega://signin'])('refuses %s', (text) => {
    expect(parsePairing(text)).toBeNull();
  });
});

describe('a paired computer', () => {
  const offer = parsePairing(QR)!;

  it('remembers every way to reach it, the one that worked first', () => {
    const computer = computerOf(offer, 'dev1', { addresses: ['192.168.1.4', '10.0.0.9'], local: 'ada-mac.local', label: 'Ada Mac', port: 47633 });

    expect(computer.addresses).toEqual(['192.168.1.4', '10.0.0.9', 'ada-mac.local']);
    expect(socketUrls(computer, 'device=dev1')[0]).toBe('ws://192.168.1.4:47633/phone?device=dev1');
  });

  it('keeps a short, duplicate-free list', () => {
    expect(mergeAddresses(['a', 'b'], ['b', 'c', 'd', 'e'])).toEqual(['a', 'b', 'c', 'd']);
  });
});
