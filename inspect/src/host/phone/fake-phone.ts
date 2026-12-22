import { ed25519 } from '@noble/curves/ed25519.js';
import { WebSocket } from 'ws';
import { b64url } from '../../../../packages/share-protocol/src/host-proof';
import { clientFinish, clientStart, type Channel } from '../../../../packages/share-protocol/src/seal';
import { proofText } from './proof';

export type Offer = { host: string; port: number; token: string; hostKey: string; hostId: string };

export type Keys = { publicKey: string; sign: (text: string) => string };

export type Paired = { deviceId: string; hostId: string; hostKey: string; host: string; port: number; keys: Keys };

export type Live = { say: (message: object) => void; heard: any[]; until: (done: (heard: any[]) => boolean) => Promise<void>; close: () => void; closed: Promise<void>; refusal: () => string | null };

export const newKeys = (): Keys => {
  const { secretKey, publicKey } = ed25519.keygen();

  return { publicKey: b64url(publicKey), sign: (text) => b64url(ed25519.sign(new TextEncoder().encode(text), secretKey)) };
};

export async function wait(done: () => boolean, tries = 150): Promise<void> {
  for (let i = 0; i < tries && !done(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

export async function sealedLive(url: string, hostKey: string, hostId: string, headers: Record<string, string> = {}): Promise<Live> {
  const socket = new WebSocket(url, { headers });
  const heard: any[] = [];
  const start = clientStart();
  let channel: Channel | null = null;
  const closed = new Promise<void>((resolve) => socket.once('close', () => resolve()));

  socket.once('open', () => socket.send(JSON.stringify({ kind: 'e2ee', ...start.hello })));
  let queue: Promise<void> = Promise.resolve();
  socket.on('message', (data) => {
    queue = queue.then(async () => {
      const text = String(data);
      if (channel) {
        const plain = channel.openText(text);
        plain !== null && heard.push(JSON.parse(plain));

        return;
      }

      channel = await clientFinish(hostKey, hostId, start, JSON.parse(text));
    });
  });
  await new Promise<void>((resolve, reject) => (socket.once('open', () => resolve()), socket.once('error', reject), socket.once('unexpected-response', (_req, res) => reject(new Error(`status ${res.statusCode}`)))));

  return {
    say: (message) => void (async () => {
      await wait(() => channel !== null);
      socket.send(channel!.sealText(JSON.stringify(message)));
    })(),
    heard,
    until: (done) => wait(() => done(heard)),
    close: () => socket.close(),
    closed,
    refusal: () => heard.find((m) => m.kind === 'phone-refused')?.reason ?? null
  };
}

export async function enroll(offer: Offer, name = 'Test iPhone'): Promise<{ live: Live; paired: Paired }> {
  const keys = newKeys();
  const live = await sealedLive(`ws://${offer.host}:${offer.port}/phone?enroll=1`, offer.hostKey, offer.hostId);
  live.say({ kind: 'phone-enroll', token: offer.token, name, publicKey: keys.publicKey });
  await live.until((heard) => heard.some((m) => m.kind === 'phone-enrolled' || m.kind === 'phone-refused'));
  const enrolled = live.heard.find((m) => m.kind === 'phone-enrolled');

  return { live, paired: { deviceId: enrolled?.deviceId, hostId: offer.hostId, hostKey: offer.hostKey, host: offer.host, port: offer.port, keys } };
}

export async function reconnect(paired: Paired, answer: (challenge: string) => string = (challenge) => paired.keys.sign(proofText(paired.hostId, paired.deviceId, challenge))): Promise<Live> {
  const live = await sealedLive(`ws://${paired.host}:${paired.port}/phone?device=${paired.deviceId}`, paired.hostKey, paired.hostId);
  await live.until((heard) => heard.some((m) => m.kind === 'phone-challenge' || m.kind === 'phone-refused'));
  const challenge = live.heard.find((m) => m.kind === 'phone-challenge')?.challenge;
  challenge && live.say({ kind: 'phone-proof', signature: answer(challenge) });

  return live;
}
