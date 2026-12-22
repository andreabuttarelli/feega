import { describe, expect, it } from 'vitest';
import { PairingLost, handshake, isExpiredCode, proofText, type PhoneAuth } from './phone-auth';

const wire = () => {
  const said: any[] = [];
  let hear: (message: any) => void = () => undefined;

  return { said, io: { say: (message: any) => void said.push(message), listen: (handle: (message: any) => void) => ((hear = handle), () => undefined) }, hear: (message: any) => hear(message) };
};

const prove: PhoneAuth = { kind: 'prove', deviceId: 'dev', hostId: 'host', sign: (text) => `signed(${text})` };
const WHERE = { addresses: ['10.0.0.2'], port: 47633, label: 'Ada Mac', local: 'ada-mac.local' };

describe('proving the device key', () => {
  it('signs the challenge, bound to this computer and this device, and is ready when the host says so', async () => {
    const w = wire();
    const done = handshake(prove, w.io);
    w.hear({ kind: 'phone-challenge', challenge: 'c1' });
    w.hear({ kind: 'phone-ready', ...WHERE });

    expect(w.said).toEqual([{ kind: 'phone-proof', signature: `signed(${proofText('host', 'dev', 'c1')})` }]);
    expect(await done).toEqual({ deviceId: 'dev', where: WHERE });
  });

  it('is told when the computer no longer knows this phone', async () => {
    const w = wire();
    const done = handshake(prove, w.io);
    w.hear({ kind: 'phone-refused', reason: 'unknown-device' });

    await expect(done).rejects.toBeInstanceOf(PairingLost);
    await expect(done).rejects.toThrow(/removed this phone/i);
  });

  it('says it was removed when removed while connected', async () => {
    const w = wire();
    const done = handshake(prove, w.io);
    w.hear({ kind: 'phone-refused', reason: 'removed' });

    await expect(done).rejects.toThrow(/removed this phone/i);
  });

  it('gives up when the computer stays silent', async () => {
    await expect(handshake(prove, wire().io, 10)).rejects.toThrow(/did not answer/i);
  });
});

describe('the first pairing', () => {
  it('sends the one-time token with the public key and the device name, never a private key', async () => {
    const w = wire();
    const done = handshake({ kind: 'enroll', token: 'tok', name: 'Ada iPhone', publicKey: 'PUB' }, w.io);
    w.hear({ kind: 'phone-enrolled', deviceId: 'dev9', hostId: 'host', ...WHERE });

    expect(w.said).toEqual([{ kind: 'phone-enroll', token: 'tok', name: 'Ada iPhone', publicKey: 'PUB' }]);
    expect(await done).toEqual({ deviceId: 'dev9', where: WHERE });
  });

  it('says the code was refused', async () => {
    const w = wire();
    const done = handshake({ kind: 'enroll', token: 'tok', name: 'x', publicKey: 'PUB' }, w.io);
    w.hear({ kind: 'phone-refused', reason: 'bad-token' });

    await expect(done).rejects.toThrow(/code/i);
  });

  it('tells where to find a new code when the old one expired', async () => {
    const w = wire();
    const done = handshake({ kind: 'enroll', token: 'tok', name: 'x', publicKey: 'PUB' }, w.io);
    w.hear({ kind: 'phone-refused', reason: 'bad-token' });

    const error = await done.catch((caught) => caught);

    expect(error.message).toMatch(/expired/i);
    expect(error.message).toMatch(/Phone/);
    expect(error.message).not.toMatch(/switch it off/i);
    expect(isExpiredCode(error)).toBe(true);
    expect(isExpiredCode(new Error('x'))).toBe(false);
  });
});
