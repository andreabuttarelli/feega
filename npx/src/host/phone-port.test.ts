import { describe, expect, it, vi } from 'vitest';
import { PhoneState } from '../../../inspect/src/host/phone-port';
import { openBook, type BookStorage } from '../../../inspect/src/host/phone/device-book';
import { Pairing } from '../../../inspect/src/host/phone/pairing';
import { Challenges } from '../../../inspect/src/host/phone/proof';
import { PhoneGate } from '../../../inspect/src/host/share/phone-gate';
import { parsePhoneLink } from '../../../packages/share-protocol/src/phone-link';
import { phonePort, type PhonePortDeps } from './phone-port';
import { LinkEnd } from './link';
import { Entry, type Door } from '../../../inspect/src/host/share/door';
import { hostKeyPrint } from './key-print';
import type { HostConfig } from './files';

const CONFIG: HostConfig = { id: 'abcdefghij', name: 'Mac', web: 'https://oh.feega.app', relay: 'wss://relay.test/host', roots: ['/p'], caps: { agents: true, terminal: false } };
const KEYS = { publicKey: 'A'.repeat(43), privateKey: 'priv' };
const PUBLIC_KEY_OF_PHONE = 'B'.repeat(43);

const memory = (): BookStorage => {
  let text: string | null = null;

  return { read: () => text, write: (next) => void (text = next) };
};

async function rig(over: Partial<PhonePortDeps> = {}) {
  const gate = new PhoneGate({ hostId: CONFIG.id, book: await openBook(memory()), pairing: new Pairing(), challenges: new Challenges() });
  const calls = { link: 0, access: [] as boolean[], registered: 0 };
  const deps: PhonePortDeps = {
    register: async () => (calls.registered++, CONFIG),
    rejoin: async () => CONFIG,
    kept: async () => CONFIG,
    retire: async () => undefined,
    lease: { claim: () => undefined },
    now: () => 0,
    account: async () => 'ada',
    keys: async () => KEYS,
    gate: async () => gate,
    link: async () => (calls.link++, new Promise<LinkEnd>(() => undefined)),
    access: async (_id, remote) => (calls.access.push(remote), true),
    ...over
  };

  return { port: phonePort(deps), gate, calls };
}

describe('the phone button in the editor', () => {
  it('shows a one-use code that names this computer, and connects it once', async () => {
    const { port, calls } = await rig();

    const first = await port.show();
    await port.show();

    expect(first.state).toBe(PhoneState.Ready);
    expect(parsePhoneLink(first.link!)).toMatchObject({ hostId: CONFIG.id, keyPrint: hostKeyPrint(KEYS.publicKey) });
    expect(calls.link).toBe(1);
  });

  it('links by itself without opening a code or turning access on', async () => {
    const { port, gate, calls } = await rig();

    await port.join();

    expect(calls).toMatchObject({ link: 1, registered: 0, access: [] });
    expect(gate.isOpen()).toBe(false);
  });

  it('aborts the link when it is closed', async () => {
    let signal: AbortSignal | undefined;
    const { port } = await rig({ link: async (opening) => ((signal = opening.signal), new Promise<LinkEnd>(() => undefined)) });
    await port.join();

    port.close();

    expect(signal?.aborted).toBe(true);
    expect(port.linked()).toBe(false);
  });

  it('drops a closed address and links again with a new one', async () => {
    const retired: string[] = [];
    let links = 0;
    const { port } = await rig({ retire: async (id) => void retired.push(id), link: async () => (++links === 1 ? LinkEnd.Closed : new Promise<LinkEnd>(() => undefined)) });
    await port.join();
    await vi.waitFor(() => expect(port.linked()).toBe(false));

    expect(await port.join()).toBe(true);
    expect(retired).toEqual([CONFIG.id]);
    expect(links).toBe(2);
  });

  it('starts a stuck link again when the phone panel is opened', async () => {
    let now = 0;
    const signals: AbortSignal[] = [];
    const { port } = await rig({ now: () => now, link: async (opening) => (signals.push(opening.signal), new Promise<LinkEnd>(() => undefined)) });
    await port.join();
    now = 5 * 60_000;

    await port.show();

    expect(signals.map((signal) => signal.aborted)).toEqual([true, false]);
  });

  it('leaves a link that still beats alone', async () => {
    let now = 0;
    const openings: { signal: AbortSignal; beat: () => void }[] = [];
    const { port } = await rig({ now: () => now, link: async (opening) => (openings.push(opening), new Promise<LinkEnd>(() => undefined)) });
    await port.join();
    now = 5 * 60_000;
    openings[0].beat();

    await port.show();

    expect(openings).toHaveLength(1);
  });

  it('asks to sign in when the account is not known', async () => {
    const { port, calls } = await rig({ register: async () => null });

    expect(await port.show()).toEqual({ state: PhoneState.SignIn, phones: [] });
    expect(calls.link).toBe(0);
  });

  it('lists the phones the computer knows, and removing one drops only that one', async () => {
    const { port, gate } = await rig();
    await port.show();
    const keep = gate.enroll({ token: gate.open(), name: 'Ada iPhone', publicKey: PUBLIC_KEY_OF_PHONE });
    const gone = gate.enroll({ token: gate.open(), name: 'Old iPhone', publicKey: 'C'.repeat(43) });
    const removed = 'device' in gone ? gone.device.id : '';

    const after = await port.remove(removed);

    expect(after.phones.map((row) => row.name)).toEqual([('device' in keep && keep.device.name) as string]);
  });

  it('tells the view when a phone connects', async () => {
    const { port, gate } = await rig();
    await port.show();
    let told = 0;
    port.changed(() => void told++);

    gate.enroll({ token: gate.open(), name: 'Ada iPhone', publicKey: PUBLIC_KEY_OF_PHONE });

    expect(told).toBe(1);
  });

  it('signs out phone browsers by turning phone access off for the computer', async () => {
    const { port, calls } = await rig();
    await port.show();

    const after = await port.browsersOff();

    expect(calls.access).toEqual([false]);
    expect(after.state).toBe(PhoneState.Off);
  });

  it('turns access on again the next time the button is pressed', async () => {
    const { port, calls } = await rig();
    await port.show();
    await port.browsersOff();

    const again = await port.show();

    expect(again.state).toBe(PhoneState.Ready);
    expect(calls.registered).toBe(2);
  });
});

describe('who the phone link lets in', () => {
  const opened = async (over: Partial<PhonePortDeps> = {}) => {
    let door: Door | null = null;
    const made = await rig({ ...over, link: async (opening) => ((door = opening.door), new Promise<LinkEnd>(() => undefined)) });

    return { ...made, door: (userId: string) => door!(userId) };
  };

  it('asks a proof of the owner and nobody else when it opened by itself', async () => {
    const { port, door } = await opened();

    await port.join();

    expect([door('ada'), door('eve')]).toEqual([Entry.Proof, Entry.Closed]);
  });

  it('opens to the owner alone once the code was shown', async () => {
    const { port, door } = await opened();

    await port.join();
    await port.show();

    expect([door('ada'), door('eve')]).toEqual([Entry.Open, Entry.Closed]);
  });

  it('opens nothing when the owner is not known', async () => {
    const { port, door } = await opened({ account: async () => null });

    await port.join();

    expect(door('')).toBe(Entry.Closed);
  });

  it('still gives a code with a phone already connected', async () => {
    const { port, gate } = await opened();
    await port.join();
    gate.enroll({ token: gate.open(), name: 'iPhone', publicKey: PUBLIC_KEY_OF_PHONE });

    const view = await port.show();

    expect(parsePhoneLink(view.link!)).not.toBeNull();
    expect(view.phones).toHaveLength(1);
  });
});

describe('the account changing while the computer registers', () => {
  const slow = () => {
    let done = (_config: HostConfig) => undefined as void;
    const config = new Promise<HostConfig>((resolve) => void (done = resolve));

    return { wait: () => config, done: () => done(CONFIG) };
  };

  it('opens no link for the old account after the code was asked for', async () => {
    const register = slow();
    const { port, calls } = await rig({ register: register.wait });
    const shown = port.show();
    await Promise.resolve();

    port.close();
    register.done();

    expect((await shown).link).toBeUndefined();
    expect(calls.link).toBe(0);
  });

  it('opens no link for the old account while connecting by itself', async () => {
    const rejoin = slow();
    const { port, calls } = await rig({ rejoin: rejoin.wait });
    const joined = port.join();
    await Promise.resolve();

    port.close();
    rejoin.done();

    expect(await joined).toBe(false);
    expect(calls.link).toBe(0);
  });
});
