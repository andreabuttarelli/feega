import { describe, expect, it } from 'vitest';
import { Channel as PhoneChannel, Refusal, clientFinish, clientStart, type ClientStart, type Welcome } from '../../../mobile/src/seal/seal';
import { sealedSocket, type SealableSocket } from '../../../mobile/src/seal/sealed-socket';
import { b64url, hostKeyPair, signText, type HostKeyPair } from './host-proof';
import { hostAccept, isSealed, type SealedChannel } from './seal';
import { sealedWire } from '../../../inspect/src/host/share/sealed-wire';

const HOST = 'abcdefghij';
const SECRET_TEXT = 'rename the hero to SECRET-MARKER-42';
const OPEN = 1;

type Accepted = { welcome: Welcome; channel: SealedChannel };

async function handshake(identity: HostKeyPair, start: ClientStart = clientStart(), change: (hello: ClientStart['hello']) => object = (hello) => hello) {
  const accepted = (await hostAccept(identity, HOST, change(start.hello) as ClientStart['hello'])) as Accepted | null;
  const phone = accepted && clientFinish(identity.publicKey, HOST, start, accepted.welcome);

  return { start, accepted, phone };
}

async function pair(): Promise<{ phone: PhoneChannel; host: SealedChannel; identity: HostKeyPair }> {
  const identity = await hostKeyPair();
  const { accepted, phone } = await handshake(identity);
  if (!accepted || !(phone instanceof PhoneChannel)) {
    throw new Error('handshake failed');
  }

  return { phone, host: accepted.channel, identity };
}

describe('a host speaking protocol 2 to the phone', () => {
  it('has the phone say 2 and the host answer 2', async () => {
    const identity = await hostKeyPair();
    const { start, accepted } = await handshake(identity);

    expect(start.hello.v).toBe(2);
    expect(accepted!.welcome.v).toBe(2);
  });

  it('carries text both ways, a whole chat history, and nothing readable', async () => {
    const { phone, host } = await pair();
    const history = 'x'.repeat(400_000);
    const wire = phone.sealText(SECRET_TEXT)!;

    expect(isSealed(wire)).toBe(true);
    expect(wire).not.toContain('SECRET');
    expect(host.openText(wire)).toBe(SECRET_TEXT);
    expect(phone.openText(host.sealText('ok, done')!)).toBe('ok, done');
    expect(host.openText(phone.sealText(history)!)).toBe(history);
    expect(phone.openText(host.sealText(history)!)).toBe(history);
  });

  it('drops a tampered message', async () => {
    const { phone, host } = await pair();
    const wire = phone.sealText('one')!;

    expect(host.openText(wire.slice(0, -2) + (wire.endsWith('AA') ? 'BB' : 'AA'))).toBeNull();
    expect(host.openText(wire)).toBe('one');
  });

  it('drops a replayed message, both ways', async () => {
    const { phone, host } = await pair();
    const toHost = phone.sealText('one')!;
    const toPhone = host.sealText('two')!;

    expect(host.openText(toHost)).toBe('one');
    expect(host.openText(toHost)).toBeNull();
    expect(phone.openText(toPhone)).toBe('two');
    expect(phone.openText(toPhone)).toBeNull();
  });

  it('drops a message that arrives after a later one, both ways', async () => {
    const { phone, host } = await pair();
    const [a, b] = [phone.sealText('a')!, phone.sealText('b')!];
    const [c, d] = [host.sealText('c')!, host.sealText('d')!];

    expect(host.openText(b)).toBe('b');
    expect(host.openText(a)).toBeNull();
    expect(phone.openText(d)).toBe('d');
    expect(phone.openText(c)).toBeNull();
  });

  it('drops a message sent back to its sender', async () => {
    const { phone, host } = await pair();

    expect(phone.openText(phone.sealText('echo')!)).toBeNull();
    expect(host.openText(host.sealText('echo')!)).toBeNull();
  });

  it('drops a message of protocol 1 and has a protocol 1 host unable to read protocol 2', async () => {
    const { phone, host } = await pair();

    expect(host.openText(phone.sealText('one')!.replace('s2.', 's1.'))).toBeNull();
  });

  it('gives new keys on every connection', async () => {
    const identity = await hostKeyPair();
    const first = await handshake(identity);
    const second = await handshake(identity);

    expect(first.start.hello.eph).not.toBe(second.start.hello.eph);
    expect(first.accepted!.welcome.eph).not.toBe(second.accepted!.welcome.eph);
    expect(second.accepted!.channel.openText((first.phone as PhoneChannel).sealText('from the last connection')!)).toBeNull();
    expect(first.accepted!.channel.openText((second.phone as PhoneChannel).sealText('from the next connection')!)).toBeNull();
  });

  it('refuses a welcome signed by a key that is not the host key it expected', async () => {
    const real = await hostKeyPair();
    const relayInTheMiddle = await hostKeyPair();
    const start = clientStart();
    const forged = (await hostAccept(relayInTheMiddle, HOST, start.hello))!;

    expect(clientFinish(real.publicKey, HOST, start, forged.welcome)).toBe(Refusal.HostChanged);
  });

  it('refuses a welcome made for another host id or another hello', async () => {
    const identity = await hostKeyPair();
    const start = clientStart();
    const forOther = (await hostAccept(identity, HOST, clientStart().hello))!;
    const forHost = (await hostAccept(identity, 'bcdefghijk', start.hello))!;

    expect(clientFinish(identity.publicKey, HOST, start, forOther.welcome)).toBe(Refusal.HostChanged);
    expect(clientFinish(identity.publicKey, HOST, start, forHost.welcome)).toBe(Refusal.HostChanged);
  });

  it('refuses a host that signs a key of small order, and a hello with one', async () => {
    const identity = await hostKeyPair();
    const start = clientStart();
    const zero = b64url(new Uint8Array(32));
    const sig = await signText(identity.privateKey, `feega-e2ee-v2\n${HOST}\n${start.hello.eph}\n${zero}`);

    expect(clientFinish(identity.publicKey, HOST, start, { eph: zero, sig, v: 2 })).toBe(Refusal.HostChanged);
    expect(await hostAccept(identity, HOST, { eph: zero, v: 2 })).toBeNull();
  });

  it('refuses a hello that is not a key, or that asks for a version nobody speaks', async () => {
    const identity = await hostKeyPair();

    expect(await hostAccept(identity, HOST, { eph: 'short', v: 2 })).toBeNull();
    expect(await hostAccept(identity, HOST, { ...clientStart().hello, v: 3 })).toBeNull();
    expect(await hostAccept(identity, HOST, { ...clientStart().hello, v: 0 })).toBeNull();
  });
});

describe('an attempt to take the phone down to protocol 1', () => {
  it('ends with the phone asking for an update when the version is stripped from its hello', async () => {
    const identity = await hostKeyPair();
    const { accepted, phone } = await handshake(identity, clientStart(), ({ eph }) => ({ eph }));

    expect(accepted!.welcome.v).toBeUndefined();
    expect(phone).toBe(Refusal.HostTooOld);
  });

  it('ends with the phone refusing when its hello is changed to say 1', async () => {
    const identity = await hostKeyPair();
    const { phone } = await handshake(identity, clientStart(), ({ eph }) => ({ eph, v: 1 }));

    expect(phone).toBe(Refusal.HostTooOld);
  });

  it('ends with the phone refusing a protocol 1 welcome relabelled as 2', async () => {
    const identity = await hostKeyPair();
    const start = clientStart();
    const old = (await hostAccept(identity, HOST, { eph: start.hello.eph }))!;

    expect(clientFinish(identity.publicKey, HOST, start, { ...old.welcome, v: 2 })).toBe(Refusal.HostChanged);
  });

  it('ends with the phone refusing a welcome that is not from the host and has no version', async () => {
    const real = await hostKeyPair();
    const stranger = await hostKeyPair();
    const start = clientStart();
    const old = (await hostAccept(stranger, HOST, { eph: start.hello.eph }))!;

    expect(clientFinish(real.publicKey, HOST, start, old.welcome)).toBe(Refusal.HostChanged);
  });

  it('ends with the phone refusing a protocol 2 welcome whose version is removed', async () => {
    const identity = await hostKeyPair();
    const start = clientStart();
    const current = (await hostAccept(identity, HOST, start.hello))!;

    expect(clientFinish(identity.publicKey, HOST, start, { eph: current.welcome.eph, sig: current.welcome.sig })).toBe(Refusal.HostChanged);
  });

  it('keeps a host that asked for protocol 1 on protocol 1', async () => {
    const identity = await hostKeyPair();
    const accepted = (await hostAccept(identity, HOST, { eph: clientStart().hello.eph }))!;

    expect(accepted.channel.sealText('one')!.startsWith('s1.')).toBe(true);
  });
});

function link(host: (text: string, send: (reply: string) => void, deliver: (plain: string) => void) => Promise<void>) {
  const phoneSide: Record<string, ((event: { data?: string }) => void)[]> = {};
  const delivered: string[] = [];
  const wireToHost: string[] = [];
  let closed = false;

  const reply = (text: string) => (phoneSide.message ?? []).forEach((handle) => handle({ data: text }));
  const raw: SealableSocket = {
    readyState: OPEN,
    send: (text) => {
      wireToHost.push(text);
      void host(text, reply, (plain) => void delivered.push(plain));
    },
    close: () => void (closed = true),
    addEventListener: (type, handle) => void (phoneSide[type] ??= []).push(handle)
  };

  return { raw, reply, delivered, wireToHost, opened: () => (phoneSide.open ?? []).forEach((handle) => handle({})), isClosed: () => closed };
}

describe('the phone socket against the real host wire', () => {
  it('opens, sends sealed text the host reads, and reads what the host sends sealed', async () => {
    const identity = await hostKeyPair();
    const wire = sealedWire({ identity, hostId: HOST });
    const toPhone: string[] = [];
    const rig = link((text, send, deliver) => wire.fromVisitor(text, send, deliver));
    const socket = sealedSocket(rig.raw, { hostKey: identity.publicKey, hostId: HOST });
    socket.addEventListener('message', (event) => void toPhone.push(event.data!));

    rig.opened();
    await new Promise((resolve) => setTimeout(resolve, 20));
    socket.send('{"kind":"phone-ping"}');
    await new Promise((resolve) => setTimeout(resolve, 20));
    wire.toVisitor('{"kind":"phone-pong"}', rig.reply);

    expect(wire.sealed()).toBe(true);
    expect(toPhone).toEqual(['{"kind":"phone-pong"}']);
    expect(rig.delivered).toEqual(['{"kind":"phone-ping"}']);
    expect(rig.wireToHost.at(-1)!.startsWith('s2.')).toBe(true);
    expect(rig.wireToHost.at(-1)).not.toContain('phone-ping');
    expect(socket.readyState).toBe(OPEN);
  });

  it('is refused with a request to update by a host that only speaks protocol 1', async () => {
    const identity = await hostKeyPair();
    const oldHost = async (text: string, send: (reply: string) => void) => {
      const hello = JSON.parse(text) as { eph: string };
      const accepted = (await hostAccept(identity, HOST, { eph: hello.eph }))!;
      send(JSON.stringify({ kind: 'e2ee', ...accepted.welcome }));
    };
    const rig = link(oldHost);
    const socket = sealedSocket(rig.raw, { hostKey: identity.publicKey, hostId: HOST });

    rig.opened();
    await new Promise((resolve) => setTimeout(resolve, 20));
    socket.send('never sent');

    expect(socket.refusal?.()).toBe(Refusal.HostTooOld);
    expect(rig.isClosed()).toBe(true);
    expect(rig.wireToHost).toHaveLength(1);
  });
});
