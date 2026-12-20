import { describe, expect, it } from 'vitest';
import { FrameType, bytesFrame, emptyFrame } from '../../packages/share-protocol/src/frame';
import { connectHost, freshSid, visit, type Peer } from './harness';

const BODY_BYTES = 1000;
const CAP = 1000;
const THROTTLE_BYTES_PER_S = 5000;
const THROTTLED_MS = (BODY_BYTES / THROTTLE_BYTES_PER_S) * 1000;

async function serve(host: Peer, sid: string, path: string): Promise<{ elapsedMs: number; bytes: number }> {
  const started = Date.now();
  const pending = visit(sid, path);
  const head = await host.next((frame) => frame.type === FrameType.ReqHead);

  host.sendJson(head.streamId, FrameType.ResHead, { status: 200, headers: { 'content-type': 'application/octet-stream' } });
  host.send(bytesFrame(head.streamId, FrameType.ResBody, new Uint8Array(BODY_BYTES)));
  host.send(emptyFrame(head.streamId, FrameType.ResEnd));
  const body = await (await pending).arrayBuffer();

  return { elapsedMs: Date.now() - started, bytes: body.byteLength };
}

describe('the monthly fallback cap of a host', () => {
  it('throttles the host once the month is past its cap and still delivers every byte', async () => {
    const sid = freshSid();
    const host = await connectHost(sid, { cap: CAP });

    const under = await serve(host, sid, '/one');
    const over = await serve(host, sid, '/two');

    expect(under.bytes).toBe(BODY_BYTES);
    expect(under.elapsedMs).toBeLessThan(THROTTLED_MS);
    expect(over.bytes).toBe(BODY_BYTES);
    expect(over.elapsedMs).toBeGreaterThanOrEqual(THROTTLED_MS - 20);
  });

  it('leaves a host without a cap claim on the default cap, which this traffic never reaches', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    await serve(host, sid, '/one');
    const second = await serve(host, sid, '/two');

    expect(second.elapsedMs).toBeLessThan(THROTTLED_MS);
  });
});
