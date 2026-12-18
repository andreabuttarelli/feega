import { describe, expect, it } from 'vitest';
import { CHANNEL_LABEL, fingerprintOf } from '../../../../../packages/share-protocol/src/p2p';
import { CandidatePolicy } from './candidates';
import { loadRuntime } from './datachannel-runtime';
import type { PeerChannel } from './runtime';

const GATHER_WAIT_MS = 5000;
const OPEN_WAIT_MS = 8000;

const loaded = await loadRuntime(CandidatePolicy.All, { FEEGA_SHARE_P2P: '1' });

type Visitor = { offer: string; open: Promise<void>; received: Uint8Array[]; send: (bytes: Uint8Array) => void; accept: (answer: string) => void; close: () => void; fingerprint: () => string | null };

async function visitor(label = CHANNEL_LABEL): Promise<Visitor> {
  const lib = (await import('node-datachannel')).default;
  const pc = new lib.PeerConnection('visitor', { iceServers: [] });
  const received: Uint8Array[] = [];
  const gathered = new Promise<string>((resolve, reject) => {
    pc.onGatheringStateChange((state) => state === 'complete' && resolve(pc.localDescription()!.sdp));
    setTimeout(() => reject(new Error('no offer')), GATHER_WAIT_MS);
  });
  const channel = pc.createDataChannel(label);
  const open = new Promise<void>((resolve) => channel.onOpen(resolve));
  channel.onMessage((message) => received.push(new Uint8Array(message as Buffer)));
  const offer = await gathered;

  return { offer, open, received, send: (bytes) => void channel.sendMessageBinary(bytes), accept: (answer) => pc.setRemoteDescription(answer, 'Answer' as never), close: () => pc.close(), fingerprint: () => fingerprintOf(offer) };
}

const channelOf = async (accepted: { channel: Promise<PeerChannel> }) => Promise.race([accepted.channel, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('no channel')), OPEN_WAIT_MS))]);

describe.skipIf(!loaded)('the node-datachannel runtime', () => {
  it('answers a visitor offer and carries bytes both ways over the channel', async () => {
    const peer = await visitor();
    const accepted = await loaded!.accept(peer.offer, []);

    peer.accept(accepted.answer);
    const channel = await channelOf(accepted);
    const heard: Uint8Array[] = [];
    channel.onMessage((part) => heard.push(part));
    await peer.open;
    peer.send(Uint8Array.of(1, 2, 3));
    channel.send(Uint8Array.of(9, 8));

    await expect.poll(() => heard.length).toBe(1);
    expect([...heard[0]]).toEqual([1, 2, 3]);
    await expect.poll(() => peer.received.length).toBe(1);
    expect([...peer.received[0]]).toEqual([9, 8]);
    expect(accepted.remoteFingerprint()).toBe(peer.fingerprint());
    accepted.close();
    peer.close();
  }, 20_000);

  it('tells the host when the visitor goes away', async () => {
    const peer = await visitor();
    const accepted = await loaded!.accept(peer.offer, []);
    let lost = false;
    accepted.onClose(() => (lost = true));
    peer.accept(accepted.answer);
    const channel = await channelOf(accepted);
    channel.onClose(() => (lost = true));
    await peer.open;

    peer.close();

    await expect.poll(() => lost, { timeout: 15_000 }).toBe(true);
    accepted.close();
  }, 30_000);

  it('never writes a local network address into its answer when the policy is public only', async () => {
    const strict = await loadRuntime(CandidatePolicy.PublicOnly, { FEEGA_SHARE_P2P: '1' });
    const peer = await visitor();

    const accepted = await strict!.accept(peer.offer, []);

    expect(accepted.answer).not.toMatch(/a=candidate:.* typ host/);
    expect(fingerprintOf(accepted.answer)).not.toBeNull();
    accepted.close();
    peer.close();
  }, 20_000);

  it('ignores a channel with a label other than feega', async () => {
    const peer = await visitor('something-else');
    const accepted = await loaded!.accept(peer.offer, []);
    peer.accept(accepted.answer);

    await expect(channelOf(accepted)).rejects.toThrow('no channel');
    accepted.close();
    peer.close();
  }, 30_000);
});

describe('loading the runtime', () => {
  it('stays off when the owner turned p2p off', async () => {
    expect(await loadRuntime(CandidatePolicy.PublicOnly, { FEEGA_SHARE_P2P: '0' })).toBeNull();
  });

  it('is simply not there when the addon cannot load', async () => {
    expect(await loadRuntime(CandidatePolicy.PublicOnly, { FEEGA_SHARE_P2P: '1' }, async () => Promise.reject(new Error('no prebuilt binary')))).toBeNull();
  });
});
