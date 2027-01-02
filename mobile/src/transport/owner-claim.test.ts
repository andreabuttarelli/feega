import { describe, expect, it } from 'vitest';
import { OwnerRefused, claimOwner, type OwnerDevice } from './owner-claim';
import { proofText } from './phone-auth';

const wire = () => {
  const said: any[] = [];
  let hear: (message: any) => void = () => undefined;

  return { said, io: { say: (message: any) => void said.push(message), listen: (handle: (message: any) => void) => ((hear = handle), () => undefined) }, hear: (message: any) => hear(message) };
};

const ENROLL: OwnerDevice = { kind: 'enroll', token: 'tok', name: 'iPhone', publicKey: 'pub' };
const PROVE: OwnerDevice = { kind: 'prove', deviceId: 'dev', hostId: 'host', sign: (text) => `signed(${text})`, name: 'iPhone', publicKey: 'pub' };

describe('claiming the owner seat from a phone with a device key', () => {
  it('enrolls with the code and learns its device id', async () => {
    const w = wire();
    const done = claimOwner('grant', w.io, { device: ENROLL });
    w.hear({ kind: 'owner-enrolled', deviceId: 'dev-1' });
    w.hear({ kind: 'owner-ready' });

    expect(w.said).toEqual([{ kind: 'owner-enroll', grant: 'grant', token: 'tok', name: 'iPhone', publicKey: 'pub' }]);
    expect(await done).toEqual({ deviceId: 'dev-1' });
  });

  it('proves the key on a reconnect, bound to this computer and this device', async () => {
    const w = wire();
    const done = claimOwner('grant', w.io, { device: PROVE });
    w.hear({ kind: 'owner-challenge', challenge: 'c1' });
    w.hear({ kind: 'owner-ready' });

    expect(w.said).toEqual([{ kind: 'owner-hello', grant: 'grant', device: 'dev' }, { kind: 'owner-proof', signature: `signed(${proofText('host', 'dev', 'c1')})` }]);
    expect(await done).toEqual({ deviceId: 'dev' });
  });

  it('says in plain words that the computer removed the phone', async () => {
    const w = wire();
    const done = claimOwner('grant', w.io, { device: PROVE });
    w.hear({ kind: 'owner-refused', reason: 'unknown-device' });
    w.hear({ kind: 'owner-refused', reason: 'device-required' });

    await expect(done).rejects.toThrow('This computer removed this phone. Scan its code again.');
  });

  it.each(['device-required', 'bad-token', 'bad-proof'])('asks for a new scan when the computer refuses with %s', async (reason) => {
    const w = wire();
    const done = claimOwner('grant', w.io, { device: ENROLL });
    w.hear({ kind: 'owner-refused', reason });

    const error = await done.catch((caught) => caught);

    expect(error).toBeInstanceOf(OwnerRefused);
    expect(error.message).toMatch(/scan/i);
  });

  it('still sends the plain hello without a device', async () => {
    const w = wire();
    const done = claimOwner('grant', w.io);
    w.hear({ kind: 'owner-ready' });

    expect(w.said).toEqual([{ kind: 'owner-hello', grant: 'grant' }]);
    expect(await done).toEqual({ deviceId: null });
  });
});

const JOIN: OwnerDevice = { kind: 'join', name: 'iPhone', publicKey: 'pub' };

describe('joining a computer of the same account without a code', () => {
  it('sends its key and no token', async () => {
    const w = wire();
    const done = claimOwner('grant', w.io, { device: JOIN });
    w.hear({ kind: 'owner-enrolled', deviceId: 'dev-1' });
    w.hear({ kind: 'owner-ready' });

    expect(w.said).toEqual([{ kind: 'owner-enroll', grant: 'grant', name: 'iPhone', publicKey: 'pub' }]);
    expect(await done).toEqual({ deviceId: 'dev-1' });
  });

  it.each(['bad-token', 'device-required'])('asks for one scan in a plain sentence when the computer answers %s', async (reason) => {
    const w = wire();
    const done = claimOwner('grant', w.io, { device: JOIN });
    w.hear({ kind: 'owner-refused', reason });

    const error = await done.catch((caught) => caught);

    expect(error.message).toBe('Scan the code on your computer to connect it.');
    expect(error.needsNewScan).toBe(true);
  });

  it('greets plainly a computer that keeps no list of phones', async () => {
    const w = wire();
    const done = claimOwner('grant', w.io, { device: JOIN });
    w.hear({ kind: 'owner-refused', reason: 'not-configured' });
    w.hear({ kind: 'owner-ready' });

    expect(w.said.at(-1)).toEqual({ kind: 'owner-hello', grant: 'grant' });
    expect(await done).toEqual({ deviceId: null });
  });
});

describe('a computer that no longer knows this phone', () => {
  const proving = () => {
    const said: any[] = [];
    let hear: (message: any) => void = () => undefined;
    const claiming = claimOwner('grant', { say: (message) => void said.push(message), listen: (handle) => ((hear = handle), () => undefined) }, { device: { kind: 'prove', deviceId: 'old', hostId: 'h', sign: () => 's', name: 'iPhone', publicKey: 'key' } });

    return { said, claiming, hear: (message: any) => hear(message) };
  };

  it('takes it back by the account, with no scan', async () => {
    const { said, claiming, hear } = proving();

    hear({ kind: 'owner-refused', reason: 'unknown-device' });
    expect(said.at(-1)).toEqual({ kind: 'owner-enroll', grant: 'grant', name: 'iPhone', publicKey: 'key' });
    hear({ kind: 'owner-enrolled', deviceId: 'new' });
    hear({ kind: 'owner-ready' });

    await expect(claiming).resolves.toEqual({ deviceId: 'new' });
  });

  it('asks for a scan when it was removed on the computer', async () => {
    const { claiming, hear } = proving();

    hear({ kind: 'owner-refused', reason: 'unknown-device' });
    hear({ kind: 'owner-refused', reason: 'device-required' });

    await expect(claiming).rejects.toMatchObject({ needsNewScan: true });
  });

  it('never joins again after any other refusal', async () => {
    for (const reason of ['bad-proof', 'not-the-owner', 'guest']) {
      const { said, claiming, hear } = proving();
      hear({ kind: 'owner-refused', reason });

      await expect(claiming).rejects.toMatchObject({ reason });
      expect(said).toHaveLength(1);
    }
  });
});
