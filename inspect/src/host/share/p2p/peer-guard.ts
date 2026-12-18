import { FrameType, bytesFrame, emptyFrame, jsonFrame, jsonOf, type Frame, type ReqHead, type VisitorInfo, type WsClose, type WsOpen } from '../../../../../packages/share-protocol/src/frame';
import { takeToken, type Bucket } from '../../../../../packages/share-protocol/src/bucket';
import { refusalOf } from '../../../../../packages/share-protocol/src/guards';
import { MAX_BODY_BYTES, MAX_MESSAGE_BYTES, MAX_OPEN_REQUESTS, MESSAGES_PER_SECOND, MESSAGE_BURST, REQUESTS_PER_SECOND, REQUEST_BURST } from '../../../../../packages/share-protocol/src/limits';
import { withVisitor } from '../../../../../packages/share-protocol/src/visitor';

export type Verdict = { toHost: Frame[]; toPeer: Frame[]; close?: string };

export type PeerGuard = { check: (frame: Frame) => Verdict; done: (streamId: number) => void };

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAVAILABLE = 503;
const HTTP_METHOD_NOT_ALLOWED = 405;
const WS_POLICY = 1008;
const LOCAL_PATH = /^\/(?![/\\])[^\u0000-\u001f\u007f\\]*$/;
const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);
const DROPPED_HEADERS = new Set(['x-forwarded-for', 'x-forwarded-host', 'x-real-ip', 'forwarded']);
const INTERNAL_PREFIX = 'x-feega-';
const EDGE_PREFIX = 'cf-';
const ORIGIN_BASE = 'http://peer.invalid';
const TEXT = { 'content-type': 'text/plain; charset=utf-8' };

enum Kind {
  Request = 'request',
  Socket = 'socket'
}

const nothing = (): Verdict => ({ toHost: [], toPeer: [] });
const toHost = (...frames: Frame[]): Verdict => ({ toHost: frames, toPeer: [] });
const closing = (close: string): Verdict => ({ ...nothing(), close });

function refusal(streamId: number, status: number, message: string): Frame[] {
  return [jsonFrame(streamId, FrameType.ResHead, { status, headers: TEXT }), bytesFrame(streamId, FrameType.ResBody, new TextEncoder().encode(message)), emptyFrame(streamId, FrameType.ResEnd)];
}

function cleanHeaders(headers: Record<string, string>): Record<string, string> {
  const kept = Object.entries(headers).filter(([name]) => {
    const lower = name.toLowerCase();
    return !lower.startsWith(INTERNAL_PREFIX) && !lower.startsWith(EDGE_PREFIX) && !DROPPED_HEADERS.has(lower);
  });

  return Object.fromEntries(kept);
}

export function peerGuard(visitor: () => VisitorInfo, now: () => number = Date.now): PeerGuard {
  const streams = new Map<number, Kind>();
  const bodies = new Map<number, number>();
  const refused = new Set<number>();
  let messages: Bucket | undefined;
  let requests: Bucket | undefined;

  const taken = (kind: 'message' | 'request'): boolean => {
    const result = kind === 'message' ? takeToken(messages, now(), MESSAGE_BURST, MESSAGES_PER_SECOND) : takeToken(requests, now(), REQUEST_BURST, REQUESTS_PER_SECOND);
    kind === 'message' ? (messages = result.bucket) : (requests = result.bucket);

    return result.allowed;
  };

  const urlOf = (path: string) => new URL(path, ORIGIN_BASE);

  function request(frame: Frame): Verdict {
    const head = jsonOf<ReqHead>(frame);
    if (!head || typeof head.method !== 'string' || typeof head.path !== 'string' || typeof head.headers !== 'object' || head.headers === null) {
      return closing('bad frame');
    }
    if (streams.has(frame.streamId)) {
      return closing('stream id reused');
    }
    if (!taken('request')) {
      return closing('too many requests');
    }
    const denied = deny(head.method, head.path);
    if (denied) {
      return { toHost: [], toPeer: refusal(frame.streamId, denied.status, denied.message) };
    }
    if (streams.size >= MAX_OPEN_REQUESTS) {
      return { toHost: [], toPeer: refusal(frame.streamId, HTTP_UNAVAILABLE, 'too many requests are open') };
    }
    streams.set(frame.streamId, Kind.Request);

    return toHost(jsonFrame(frame.streamId, FrameType.ReqHead, { ...head, headers: withVisitor(cleanHeaders(head.headers), visitor()) } satisfies ReqHead));
  }

  function deny(method: string, path: string): { status: number; message: string } | null {
    if (!LOCAL_PATH.test(path)) {
      return { status: HTTP_BAD_REQUEST, message: 'the path is not a local path' };
    }
    if (!METHODS.has(method)) {
      return { status: HTTP_METHOD_NOT_ALLOWED, message: 'method not allowed' };
    }

    return refusalOf(method, urlOf(path), visitor().role);
  }

  function body(frame: Frame): Verdict {
    if (streams.get(frame.streamId) !== Kind.Request || refused.has(frame.streamId)) {
      return nothing();
    }
    const total = (bodies.get(frame.streamId) ?? 0) + frame.payload.length;
    bodies.set(frame.streamId, total);
    if (total <= MAX_BODY_BYTES) {
      return toHost(frame);
    }
    refused.add(frame.streamId);

    return { toHost: [jsonFrame(frame.streamId, FrameType.Error, { message: 'the request body is too large' })], toPeer: refusal(frame.streamId, 413, 'the request body is too large') };
  }

  function end(frame: Frame): Verdict {
    return streams.get(frame.streamId) === Kind.Request && !refused.has(frame.streamId) ? toHost(frame) : nothing();
  }

  function socket(frame: Frame): Verdict {
    const open = jsonOf<WsOpen>(frame);
    if (!open || typeof open.path !== 'string' || typeof open.headers !== 'object' || open.headers === null || !Array.isArray(open.protocols)) {
      return closing('bad frame');
    }
    if (streams.has(frame.streamId)) {
      return closing('stream id reused');
    }
    const denied = deny('GET', open.path);
    if (denied || streams.size >= MAX_OPEN_REQUESTS) {
      return { toHost: [], toPeer: [jsonFrame(frame.streamId, FrameType.WsClose, { code: WS_POLICY, reason: denied?.message ?? 'too many streams are open' } satisfies WsClose)] };
    }
    streams.set(frame.streamId, Kind.Socket);

    return toHost(jsonFrame(frame.streamId, FrameType.WsOpen, { ...open, headers: withVisitor(cleanHeaders(open.headers), visitor()) } satisfies WsOpen));
  }

  function message(frame: Frame): Verdict {
    if (frame.payload.length > MAX_MESSAGE_BYTES) {
      return closing('message too big');
    }
    if (streams.get(frame.streamId) !== Kind.Socket) {
      return nothing();
    }

    return taken('message') ? toHost(frame) : closing('too many messages');
  }

  function release(frame: Frame): Verdict {
    const known = streams.has(frame.streamId);
    done(frame.streamId);

    return known ? toHost(frame) : nothing();
  }

  function done(streamId: number) {
    streams.delete(streamId);
    bodies.delete(streamId);
    refused.delete(streamId);
  }

  const handlers: Partial<Record<FrameType, (frame: Frame) => Verdict>> = {
    [FrameType.ReqHead]: request,
    [FrameType.ReqBody]: body,
    [FrameType.ReqEnd]: end,
    [FrameType.WsOpen]: socket,
    [FrameType.WsText]: message,
    [FrameType.WsBinary]: message,
    [FrameType.WsClose]: release,
    [FrameType.Error]: release
  };

  return { check: (frame) => handlers[frame.type]?.(frame) ?? nothing(), done };
}
