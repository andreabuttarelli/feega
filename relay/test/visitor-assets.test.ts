import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { FrameType, bytesFrame, emptyFrame } from '../../packages/share-protocol/src/frame';
import { P2pPath } from '../../packages/share-protocol/src/p2p';
import { connectHost, freshSid, visit, type Peer } from './harness';

const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;
const encode = (text: string) => new TextEncoder().encode(text);
const LOADER_TAG = `<script src="${P2pPath.Loader}"></script>`;

async function serve(host: Peer, contentType: string, body: string, status = HTTP_OK) {
  const head = await host.next((frame) => frame.type === FrameType.ReqHead);
  host.sendJson(head.streamId, FrameType.ResHead, { status, headers: { 'content-type': contentType } });
  host.send(bytesFrame(head.streamId, FrameType.ResBody, encode(body)));
  host.send(emptyFrame(head.streamId, FrameType.ResEnd));
}

describe('the scripts a visitor runs for direct connections', () => {
  it('serves the loader to a signed-in visitor as javascript that is never cached', async () => {
    const response = await visit(freshSid(), P2pPath.Loader);

    expect(response.status).toBe(HTTP_OK);
    expect(response.headers.get('content-type')).toContain('javascript');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toContain('/__feega/p2p/');
  });

  it('serves the worker with the scope header that lets it control the whole site', async () => {
    const response = await visit(freshSid(), P2pPath.Worker);

    expect(response.status).toBe(HTTP_OK);
    expect(response.headers.get('service-worker-allowed')).toBe('/');
    expect(response.headers.get('content-type')).toContain('javascript');
  });

  it.each([P2pPath.Loader, P2pPath.Worker])('keeps %s from someone who is not signed in', async (path) => {
    const response = await exports.default.fetch(`http://${freshSid()}.localhost:8787${path}`, { redirect: 'manual' });

    expect(response.status).toBe(HTTP_UNAUTHORIZED);
  });

  it('adds the loader to a page the host serves', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const [response] = await Promise.all([visit(sid, '/'), serve(host, 'text/html; charset=utf-8', '<html><head><title>t</title></head><body>hi</body></html>')]);

    const html = await response.text();
    expect(html).toContain(LOADER_TAG);
    expect(html.indexOf(LOADER_TAG)).toBeLessThan(html.indexOf('<title>'));
    expect(html).toContain('<body>hi</body>');
  });

  it('leaves everything that is not a page untouched', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const [response] = await Promise.all([visit(sid, '/data.json'), serve(host, 'application/json', '{"head":"<head>"}')]);

    expect(await response.text()).toBe('{"head":"<head>"}');
  });
});
