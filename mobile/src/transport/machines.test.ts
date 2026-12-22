import { describe, expect, it } from 'vitest';
import { lastUsedFirst, MachineRole, ofCloud, ofRole, roleOf, stateLine } from './machines';
import { HostKind, type Host } from './relay';

const host = (over: Partial<Host>): Host => ({ id: 'h', name: 'Mac', kind: HostKind.Own, online: true, projectId: null, lastSeenAt: null, platform: 'darwin', ...over });

describe('roleOf', () => {
  it('calls a Linux machine a server and the rest computers, until the registry says it', () => {
    expect(roleOf(host({ platform: 'linux' }))).toBe(MachineRole.Server);
    expect(roleOf(host({ platform: 'darwin' }))).toBe(MachineRole.Computer);
    expect(roleOf(host({ platform: null }))).toBe(MachineRole.Computer);
  });

  it('keeps Feega Cloud machines out of both', () => {
    const cloud = host({ kind: HostKind.Cloud, platform: 'linux' });

    expect(roleOf(cloud)).toBeNull();
    expect(ofRole([cloud], MachineRole.Server)).toEqual([]);
    expect(ofCloud([cloud])).toEqual([cloud]);
  });
});

describe('lastUsedFirst', () => {
  it('puts the last used machine first, then the ones that are on', () => {
    const hosts = [host({ id: 'a', name: 'A', online: false }), host({ id: 'b', name: 'B' }), host({ id: 'c', name: 'C', online: false })];

    expect(lastUsedFirst(hosts, 'c').map((item) => item.id)).toEqual(['c', 'b', 'a']);
    expect(lastUsedFirst(hosts, null).map((item) => item.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('stateLine', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');

  it('says on, or off with when it was last seen', () => {
    expect(stateLine(host({ online: true }), now)).toBe('On');
    expect(stateLine(host({ online: false, lastSeenAt: '2026-12-22T10:00:00Z' }), now)).toBe('Off, last seen 2h ago');
    expect(stateLine(host({ online: false }), now)).toBe('Off, never seen');
  });
});
