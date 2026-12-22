import { describe, expect, it, vi } from 'vitest';
import { HostAction, hostKeyPair, PROOF_HEADER, verifyProof } from '../../../packages/share-protocol/src/host-proof';
import { PushKind } from '../../../packages/share-protocol/src/push';
import { PhoneOutcome } from '../../../inspect/src/host/push/phone-push';
import { hostPusher } from './host-pusher';

const NOW = 1_800_000_000_000;
const EVENTS = [{ kind: PushKind.Answer, agent: 'Claude', chat: 'c1', title: 'Fix the header' }];

const answer = (status: number, body: unknown) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

async function rig(send: typeof fetch) {
  const keys = await hostKeyPair();

  return { keys, push: hostPusher({ id: 'abcdefghij', privateKey: keys.privateKey, web: 'https://oh.feega.app/', send, now: () => NOW }) };
}

describe('hostPusher', () => {
  it('posts the events to the host push route, signed with the host key', async () => {
    const send = answer(200, { outcome: 'sent', devices: 1 });
    const { keys, push } = await rig(send);

    expect(await push(EVENTS)).toBe(PhoneOutcome.Sent);

    const [url, init] = send.mock.calls[0];
    expect(url).toBe('https://oh.feega.app/api/v1/hosts/abcdefghij/push');
    expect(JSON.parse(init.body)).toEqual({ events: EVENTS });
    expect(await verifyProof(keys.publicKey, init.headers[PROOF_HEADER], 'abcdefghij', HostAction.Push, NOW)).toBe(true);
    expect(JSON.stringify(init)).not.toContain(keys.privateKey);
  });

  it.each([
    [200, { outcome: 'no_devices' }, PhoneOutcome.NoDevices],
    [429, { outcome: 'limited' }, PhoneOutcome.Limited],
    [503, { error: 'push_unavailable' }, PhoneOutcome.Unavailable],
    [401, { error: 'invalid_proof' }, PhoneOutcome.Unavailable]
  ])('maps %i to %s', async (status, body, expected) => {
    const { push } = await rig(answer(status, body));

    expect(await push(EVENTS)).toBe(expected);
  });

  it('reports unavailable when the network fails', async () => {
    const { push } = await rig(vi.fn().mockRejectedValue(new Error('offline')));

    expect(await push(EVENTS)).toBe(PhoneOutcome.Unavailable);
  });
});
