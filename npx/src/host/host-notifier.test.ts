import { describe, expect, it, vi } from 'vitest';
import { HostAction, hostKeyPair, PROOF_HEADER, verifyProof } from '../../../packages/share-protocol/src/host-proof';
import { NotifyOutcome } from '../../../inspect/src/host/notify/notify-host';
import { hostNotifier } from './host-notifier';

const NOW = 1_800_000_000_000;
const MESSAGE = { text: 'done', agent: 'Growth', project: 'my-app', chat: 'c1' };

const answer = (status: number, body: unknown) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

async function rig(send: typeof fetch) {
  const keys = await hostKeyPair();

  return { keys, notify: hostNotifier({ id: 'abcdefghij', privateKey: keys.privateKey, web: 'https://oh.feega.app/', send, now: () => NOW }) };
}

describe('hostNotifier', () => {
  it('posts the message to the host notify route, signed with the host key', async () => {
    const send = answer(200, { outcome: 'sent' });
    const { keys, notify } = await rig(send);

    expect(await notify(MESSAGE)).toBe(NotifyOutcome.Sent);

    const [url, init] = send.mock.calls[0];
    expect(url).toBe('https://oh.feega.app/api/v1/hosts/abcdefghij/notify');
    expect(JSON.parse(init.body)).toEqual(MESSAGE);
    expect(await verifyProof(keys.publicKey, init.headers[PROOF_HEADER], 'abcdefghij', HostAction.Notify, NOW)).toBe(true);
    expect(JSON.stringify(init)).not.toContain(keys.privateKey);
  });

  it('passes on not connected', async () => {
    const { notify } = await rig(answer(200, { outcome: 'not_connected' }));

    expect(await notify(MESSAGE)).toBe(NotifyOutcome.NotConnected);
  });

  it('passes on the server rate limit', async () => {
    const { notify } = await rig(answer(429, { outcome: 'limited' }));

    expect(await notify(MESSAGE)).toBe(NotifyOutcome.Limited);
  });

  it('is unreachable on any other failure or a network error', async () => {
    expect(await (await rig(answer(503, { error: 'telegram_not_configured' }))).notify(MESSAGE)).toBe(NotifyOutcome.Unreachable);
    expect(await (await rig(vi.fn().mockRejectedValue(new Error('offline')))).notify(MESSAGE)).toBe(NotifyOutcome.Unreachable);
  });
});
