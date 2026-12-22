import { describe, expect, it } from 'vitest';
import { FrameType, bytesFrame, emptyFrame, jsonFrame, jsonOf, textFrame, type Frame, type ReqHead, type VisitorInfo, type WsOpen } from '../../../../../packages/share-protocol/src/frame';
import { MAX_BODY_BYTES, MAX_MESSAGE_BYTES, MAX_OPEN_REQUESTS } from '../../../../../packages/share-protocol/src/limits';
import { VISITOR_HEADER, decodeVisitor } from '../../../../../packages/share-protocol/src/visitor';
import { peerGuard, type Verdict } from './peer-guard';

const ada: VisitorInfo = { userId: 'ada', name: 'Ada', role: 'editor' };

const guard = (visitor: VisitorInfo = ada, now = () => 0) => peerGuard(() => visitor, now);

const head = (streamId: number, over: Partial<ReqHead> = {}): Frame => jsonFrame(streamId, FrameType.ReqHead, { method: 'GET', path: '/page', headers: {}, ...over });

const open = (streamId: number, over: Partial<WsOpen> = {}): Frame => jsonFrame(streamId, FrameType.WsOpen, { path: '/echo', headers: {}, protocols: [], ...over });

const headOf = (verdict: Verdict) => jsonOf<ReqHead>(verdict.toHost[0])!;

const replyStatus = (verdict: Verdict) => jsonOf<{ status: number }>(verdict.toPeer[0])!.status;

describe('a request from a peer', () => {
  it('reaches the host with the visitor the host knows, whatever the peer wrote', () => {
    const verdict = guard().check(head(1, { headers: { [VISITOR_HEADER]: JSON.stringify({ userId: 'host-1', name: 'H', role: 'editor' }), accept: 'text/html' } }));

    expect(decodeVisitor(headOf(verdict).headers[VISITOR_HEADER])).toEqual(ada);
    expect(headOf(verdict).headers.accept).toBe('text/html');
    expect(verdict.toPeer).toEqual([]);
  });

  it('loses every header that names the relay internals', () => {
    const verdict = guard().check(head(1, { headers: { 'x-feega-intent': 'host', 'X-Feega-Context': 'x', 'x-forwarded-for': '10.0.0.9', cookie: 'a=b' } }));

    expect(Object.keys(headOf(verdict).headers).filter((name) => name.startsWith('x-feega-'))).toEqual([VISITOR_HEADER]);
    expect(headOf(verdict).headers['x-forwarded-for']).toBeUndefined();
    expect(headOf(verdict).headers.cookie).toBe('a=b');
  });

  it.each(['http://10.0.0.5/admin', '//evil.example/x', 'relative', '/a\\b', '/a\u0001b', '', '/ok\r\nHost: evil'])('refuses the path %j: one local path only', (path) => {
    const verdict = guard().check(head(1, { path }));

    expect(verdict.toHost).toEqual([]);
    expect(replyStatus(verdict)).toBe(400);
  });

  it.each(['CONNECT', 'TRACE', 'get', 'PROPFIND', ''])('refuses the method %j', (method) => {
    const verdict = guard().check(head(1, { method }));

    expect(verdict.toHost).toEqual([]);
    expect(replyStatus(verdict)).toBe(405);
  });

  it('refuses a viewer a write, and an editor a launcher or a secret path', () => {
    const viewer = guard({ ...ada, role: 'viewer' });

    expect(replyStatus(viewer.check(head(1, { method: 'POST' })))).toBe(405);
    expect(replyStatus(guard().check(head(1, { path: '/__open-in-editor?file=a' })))).toBe(403);
    expect(guard().check(head(2, { method: 'POST' })).toHost).toHaveLength(1);
  });

  it('answers a refusal as a complete response on the same stream', () => {
    const verdict = guard({ ...ada, role: 'viewer' }).check(head(7, { method: 'DELETE' }));

    expect(verdict.toPeer.map((frame) => [frame.streamId, frame.type])).toEqual([
      [7, FrameType.ResHead],
      [7, FrameType.ResBody],
      [7, FrameType.ResEnd]
    ]);
  });

  it('follows a role change at once', () => {
    let visitor: VisitorInfo = { ...ada, role: 'viewer' };
    const peer = peerGuard(() => visitor, () => 0);

    expect(replyStatus(peer.check(head(1, { method: 'POST' })))).toBe(405);
    visitor = { ...visitor, role: 'editor' };

    expect(peer.check(head(2, { method: 'POST' })).toHost).toHaveLength(1);
  });

  it('cuts a body that grows past the cap and tells both sides', () => {
    const peer = guard();
    peer.check(head(1, { method: 'POST' }));
    const chunk = new Uint8Array(MAX_BODY_BYTES / 2 + 1);

    expect(peer.check(bytesFrame(1, FrameType.ReqBody, chunk)).toHost).toHaveLength(1);
    const over = peer.check(bytesFrame(1, FrameType.ReqBody, chunk));

    expect(over.toHost.map((frame) => frame.type)).toEqual([FrameType.Error]);
    expect(over.toPeer.map((frame) => frame.type)).toEqual([FrameType.ResHead, FrameType.ResBody, FrameType.ResEnd]);
    expect(peer.check(bytesFrame(1, FrameType.ReqBody, chunk)).toHost).toEqual([]);
    expect(peer.check(emptyFrame(1, FrameType.ReqEnd)).toHost).toEqual([]);
  });

  it('passes a body in order and its end', () => {
    const peer = guard();
    peer.check(head(1, { method: 'POST' }));

    expect(peer.check(bytesFrame(1, FrameType.ReqBody, Uint8Array.of(1))).toHost).toHaveLength(1);
    expect(peer.check(emptyFrame(1, FrameType.ReqEnd)).toHost).toHaveLength(1);
  });

  it('ignores a body for a stream it never opened', () => {
    expect(guard().check(bytesFrame(9, FrameType.ReqBody, Uint8Array.of(1))).toHost).toEqual([]);
  });

  it('caps the streams open at once, and frees a slot when the host is done with one', () => {
    const peer = guard();
    for (let id = 1; id <= MAX_OPEN_REQUESTS; id++) {
      peer.check(head(id));
    }

    expect(replyStatus(peer.check(head(MAX_OPEN_REQUESTS + 1)))).toBe(503);
    peer.done(1);

    expect(peer.check(head(MAX_OPEN_REQUESTS + 2)).toHost).toHaveLength(1);
  });

  it('closes the peer that reuses a stream id still open', () => {
    const peer = guard();
    peer.check(head(1));

    expect(peer.check(head(1)).close).toBe('stream id reused');
  });

  it('closes the peer that sends a frame it cannot parse', () => {
    const verdict = guard().check({ streamId: 1, type: FrameType.ReqHead, payload: new TextEncoder().encode('{nope') });

    expect(verdict.close).toBe('bad frame');
  });
});

describe('a socket from a peer', () => {
  it('opens on the host with the known visitor and the protocols it asked', () => {
    const verdict = guard().check(open(3, { protocols: ['vite-hmr'], headers: { [VISITOR_HEADER]: 'spoof' } }));
    const sent = jsonOf<WsOpen>(verdict.toHost[0])!;

    expect(decodeVisitor(sent.headers[VISITOR_HEADER])).toEqual(ada);
    expect(sent.protocols).toEqual(['vite-hmr']);
    expect(sent.path).toBe('/echo');
  });

  it('refuses a socket on a blocked or foreign path with a close frame', () => {
    for (const path of ['/__open-in-editor', '//evil.example', 'http://10.0.0.5/']) {
      const verdict = guard().check(open(3, { path }));

      expect(verdict.toHost).toEqual([]);
      expect(verdict.toPeer.map((frame) => frame.type)).toEqual([FrameType.WsClose]);
    }
  });

  it('passes messages, and closes the peer on one over the size cap', () => {
    const peer = guard();
    peer.check(open(3));

    expect(peer.check(textFrame(3, 'hi')).toHost).toHaveLength(1);
    expect(peer.check(bytesFrame(3, FrameType.WsBinary, new Uint8Array(MAX_MESSAGE_BYTES + 1))).close).toBe('message too big');
  });

  it('closes the peer that floods messages', () => {
    let time = 0;
    const peer = guard(ada, () => time);
    peer.check(open(3));
    let closed: string | undefined;
    for (let i = 0; i < 1000 && !closed; i++) {
      closed = peer.check(textFrame(3, 'x')).close;
    }

    expect(closed).toBe('too many messages');
    time += 10_000;
    expect(peer.check(textFrame(3, 'x')).close).toBeUndefined();
  });

  it('drops messages for a socket that was never opened', () => {
    expect(guard().check(textFrame(5, 'x')).toHost).toEqual([]);
  });
});

describe('what a peer may never send', () => {
  it.each([FrameType.Presence, FrameType.Kick, FrameType.Role, FrameType.Close, FrameType.Ask, FrameType.Answer, FrameType.ResHead, FrameType.ResBody, FrameType.ResEnd, FrameType.PeerOffer, FrameType.PeerAnswer, FrameType.PeerEnd, FrameType.PeerReport, FrameType.PeerCaps])('drops frame type %s', (type) => {
    const verdict = guard().check(jsonFrame(0, type, { userId: 'x', kind: 'screenshot' }));

    expect(verdict.toHost).toEqual([]);
    expect(verdict.toPeer).toEqual([]);
  });
});
