import { describe, expect, it } from 'vitest';
import { hostKeyPair, signText } from '../../../../packages/share-protocol/src/host-proof';
import { DeviceBook, openBook, type BookStorage } from '../phone/device-book';
import { Pairing, PAIRING_TTL_MS, type PairingPorts } from '../phone/pairing';
import { Challenges, proofText } from '../phone/proof';
import { PhoneGate, PhoneRefusal } from './phone-gate';

const HOST = 'abcdefghij';

const memory = (): BookStorage => {
  let text: string | null = null;

  return { read: () => text, write: (next) => void (text = next) };
};

async function rig() {
  let now = 1_000;
  let count = 0;
  const ports: PairingPorts = { now: () => now, random: () => `token-${(count += 1)}`.padEnd(48, 'x') };
  const book: DeviceBook = await openBook(memory());
  const gate = new PhoneGate({ hostId: HOST, book, pairing: new Pairing(ports), challenges: new Challenges({ now: () => now, random: () => `challenge-${(count += 1)}` }) });

  return { gate, book, wait: (ms: number) => void (now += ms) };
}

const phone = async () => hostKeyPair();

async function enrolled(gate: PhoneGate, token: string) {
  const keys = await phone();
  const result = gate.enroll({ token, name: 'iPhone', publicKey: keys.publicKey });

  return { keys, result };
}

const proof = (keys: { privateKey: string }, deviceId: string, challenge: string) => signText(keys.privateKey, proofText(HOST, deviceId, challenge));

describe('the phone gate', () => {
  it('lets a phone in with the token on screen, once', async () => {
    const { gate } = await rig();
    const token = gate.open();

    const first = await enrolled(gate, token);
    const second = await enrolled(gate, token);

    expect(first.result).toMatchObject({ device: { name: 'iPhone' } });
    expect(second.result).toEqual({ refusal: PhoneRefusal.BadToken });
  });

  it('refuses a token after two minutes', async () => {
    const { gate, wait } = await rig();
    const token = gate.open();
    wait(PAIRING_TTL_MS + 1);

    expect((await enrolled(gate, token)).result).toEqual({ refusal: PhoneRefusal.BadToken });
  });

  it('refuses every token while no code is on screen', async () => {
    const { gate } = await rig();

    expect((await enrolled(gate, 'x'.repeat(48))).result).toEqual({ refusal: PhoneRefusal.BadToken });
  });

  it('closes the code after five wrong tries, even for the right token', async () => {
    const { gate } = await rig();
    const token = gate.open();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await enrolled(gate, `wrong-${attempt}`);
    }

    expect((await enrolled(gate, token)).result).toEqual({ refusal: PhoneRefusal.BadToken });
  });

  it('refuses a key that is not a key', async () => {
    const { gate } = await rig();

    expect(gate.enroll({ token: gate.open(), name: 'iPhone', publicKey: 'AAAA' })).toEqual({ refusal: PhoneRefusal.BadKey });
  });

  it('accepts a signed challenge from an enrolled phone', async () => {
    const { gate } = await rig();
    const { keys, result } = await enrolled(gate, gate.open());
    const device = (result as { device: { id: string } }).device;
    const challenge = gate.challengeFor(device.id)!;

    expect(await gate.verify(device.id, challenge, await proof(keys, device.id, challenge))).toBe(true);
  });

  it('refuses a recorded answer on a later connection', async () => {
    const { gate } = await rig();
    const { keys, result } = await enrolled(gate, gate.open());
    const device = (result as { device: { id: string } }).device;
    const challenge = gate.challengeFor(device.id)!;
    const signature = await proof(keys, device.id, challenge);

    await gate.verify(device.id, challenge, signature);

    expect(await gate.verify(device.id, challenge, signature)).toBe(false);
    expect(await gate.verify(device.id, gate.challengeFor(device.id)!, signature)).toBe(false);
  });

  it('refuses an answer from another key', async () => {
    const { gate } = await rig();
    const { result } = await enrolled(gate, gate.open());
    const device = (result as { device: { id: string } }).device;
    const challenge = gate.challengeFor(device.id)!;

    expect(await gate.verify(device.id, challenge, await proof(await phone(), device.id, challenge))).toBe(false);
  });

  it('refuses an answer to a challenge it did not issue for that phone', async () => {
    const { gate } = await rig();
    const first = await enrolled(gate, gate.open());
    const second = await enrolled(gate, gate.open());
    const firstId = (first.result as { device: { id: string } }).device.id;
    const secondId = (second.result as { device: { id: string } }).device.id;
    const challenge = gate.challengeFor(firstId)!;

    expect(await gate.verify(secondId, challenge, await proof(second.keys, secondId, challenge))).toBe(false);
  });

  it('gives no challenge to a phone that was removed, and tells the live ones', async () => {
    const { gate } = await rig();
    const { result } = await enrolled(gate, gate.open());
    const device = (result as { device: { id: string } }).device;
    const removed: string[] = [];
    gate.onRemoved((id) => removed.push(id));

    gate.remove(device.id);

    expect(removed).toEqual([device.id]);
    expect(gate.knows(device.id)).toBe(false);
    expect(gate.challengeFor(device.id)).toBeNull();
  });

  it('stops telling a listener that left', async () => {
    const { gate } = await rig();
    const { result } = await enrolled(gate, gate.open());
    const device = (result as { device: { id: string } }).device;
    const removed: string[] = [];

    gate.onRemoved((id) => removed.push(id))();
    gate.remove(device.id);

    expect(removed).toEqual([]);
  });

  it('refuses a challenge answered after it expired', async () => {
    const { gate, wait } = await rig();
    const { keys, result } = await enrolled(gate, gate.open());
    const device = (result as { device: { id: string } }).device;
    const challenge = gate.challengeFor(device.id)!;
    wait(31_000);

    expect(await gate.verify(device.id, challenge, await proof(keys, device.id, challenge))).toBe(false);
  });
});
