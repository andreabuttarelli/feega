import type { VisitorInfo } from './frame';

export enum P2pPath {
  Config = '/__feega/p2p/config',
  Offer = '/__feega/p2p/offer',
  Report = '/__feega/p2p/report',
  Loader = '/__feega/p2p/loader.js',
  Worker = '/__feega/p2p/sw.js'
}

export enum Side {
  Visitor = 'visitor',
  Host = 'host'
}

export enum Outcome {
  P2p = 'p2p',
  Fallback = 'fallback'
}

export const P2P_PATHS: readonly string[] = Object.values(P2pPath);
export const DEFAULT_STUN: readonly string[] = ['stun:stun.cloudflare.com:3478'];
export const CHANNEL_LABEL = 'feega';
export const MAX_SDP_BYTES = 16 * 1024;
export const CHUNK_BYTES = 16 * 1024;
export const ATTEMPT_MS = 4000;
export const HELLO_MS = 5000;
export const ANSWER_MS = 10_000;
export const OFFER_TTL_MS = 30_000;

export type PeerConfig = { enabled: boolean; stun: readonly string[] };
export type PeerOfferBody = { peerId: string; visitor: VisitorInfo; sdp: string; fp: string; bindKey: string; expMs: number; stun: readonly string[] };
export type PeerAnswerBody = { peerId: string; sdp?: string; fp?: string; reason?: string };
export type PeerEndBody = { peerId?: string; reason: string };
export type PeerReportBody = { outcome: Outcome };
export type PeerHelloBody = { peerId: string; proof: string };
export type OfferReply = { peerId: string; bindKey: string; sdp: string; expMs: number };

export type SdpVerdict = { ok: true; fp: string } | { ok: false; reason: string };

const FINGERPRINT = /^a=fingerprint:(\S+) (\S+)$/;
const HASH = 'sha-256';
const SECTION = /^m=/;
const DATA_SECTION = /^m=application /;
const encoder = new TextEncoder();

const linesOf = (sdp: string) => sdp.split(/\r?\n/);

export function fingerprintOf(sdp: string): string | null {
  const found = linesOf(sdp).map((line) => FINGERPRINT.exec(line)).filter((match): match is RegExpExecArray => match !== null);
  const values = new Set(found.map((match) => (match[1].toLowerCase() === HASH ? match[2].toLowerCase() : '')));
  const [only] = values;

  return values.size === 1 && only !== '' ? only : null;
}

export function sdpCheck(sdp: unknown): SdpVerdict {
  if (typeof sdp !== 'string') {
    return { ok: false, reason: 'description missing' };
  }
  if (encoder.encode(sdp).length > MAX_SDP_BYTES) {
    return { ok: false, reason: 'description too large' };
  }
  const sections = linesOf(sdp).filter((line) => SECTION.test(line));
  if (sections.length !== 1 || !DATA_SECTION.test(sections[0])) {
    return { ok: false, reason: 'one data channel section only' };
  }
  const fp = fingerprintOf(sdp);

  return fp ? { ok: true, fp } : { ok: false, reason: 'fingerprint missing' };
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

export async function bindProof(bindKey: string, side: Side, peerId: string, visitorFp: string, hostFp: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(bindKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(['feega-p2p-v1', side, peerId, visitorFp, hostFp].join('|')));

  return b64url(new Uint8Array(mac));
}

export function proofMatches(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let at = 0; at < Math.max(a.length, b.length); at++) {
    diff |= (a.charCodeAt(at) || 0) ^ (b.charCodeAt(at) || 0);
  }

  return diff === 0;
}

const KEY_BYTES = 32;

export const randomKey = (bytes = KEY_BYTES) => b64url(crypto.getRandomValues(new Uint8Array(bytes)));
export const MAX_PEERS = 10;
export const MAX_QUEUED_BYTES = 32 * 1024 * 1024;
export const HIGH_WATER_BYTES = 1024 * 1024;
