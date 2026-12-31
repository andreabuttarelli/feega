import { lookup } from 'node:dns';
import { lookup as lookupNow } from 'node:dns/promises';
import { request as plain, type IncomingMessage } from 'node:http';
import { request as secure } from 'node:https';
import { BlockList, isIP, isIPv4, isIPv6, type LookupFunction } from 'node:net';

type Init = { signal?: AbortSignal };
type Send = (url: string, init?: Init) => Promise<Response>;
type Ports = { resolve: (host: string) => Promise<string[]>; send: Send };

const MAX_REDIRECTS = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const REDIRECTS = [301, 302, 303, 307, 308];
const PRIVATE = 'This address is private';

const PRIVATE_V4: [string, number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3]
];
const TUNNELS_V6: [string, number][] = [
  ['2001::', 32],
  ['2001:db8::', 32],
  ['2002::', 16]
];

const privateV4 = new BlockList();
PRIVATE_V4.forEach(([net, bits]) => privateV4.addSubnet(net, bits, 'ipv4'));

const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

const tunnelsV6 = new BlockList();
TUNNELS_V6.forEach(([net, bits]) => tunnelsV6.addSubnet(net, bits, 'ipv6'));

export function isPublicAddress(ip: string): boolean {
  if (isIPv4(ip)) {
    return !privateV4.check(ip, 'ipv4');
  }

  return isIPv6(ip) && globalV6.check(ip, 'ipv6') && !tunnelsV6.check(ip, 'ipv6');
}

const checkedLookup: LookupFunction = (host, options, done) =>
  lookup(host, { ...options, all: true }, (error, found) => {
    if (error || !found.length || !found.every(({ address }) => isPublicAddress(address))) {
      return done(error ?? new Error(PRIVATE), '', 0);
    }

    return options.all ? done(null, found) : done(null, found[0].address, found[0].family);
  });

async function bodyOf(message: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of message) {
    size += chunk.length;
    if (size > MAX_BYTES) {
      message.destroy();
      throw new Error('This page is too large');
    }
    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}

const responseOf = async (message: IncomingMessage): Promise<Response> => {
  const body = await bodyOf(message);
  const headers = Object.entries(message.headers).flatMap(([name, value]) => (typeof value === 'string' ? [[name, value] as [string, string]] : []));

  return new Response(body.length ? new Uint8Array(body) : null, { status: message.statusCode, headers });
};

const sendChecked: Send = (url, init) =>
  new Promise((done, fail) => {
    const request = url.startsWith('https:') ? secure : plain;
    request(url, { lookup: checkedLookup, signal: init?.signal, headers: { accept: '*/*', 'user-agent': 'Feega' } }, (message) => void responseOf(message).then(done, fail))
      .on('error', fail)
      .end();
  });

const addressesOf = async (host: string): Promise<string[]> => (await lookupNow(host, { all: true })).map(({ address }) => address);

const hostOf = (url: URL): string => url.hostname.replace(/^\[|\]$/g, '');

export const publicFetch =
  ({ resolve, send }: Ports): Send =>
  async (first, init) => {
    let url = new URL(first);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('Only web addresses can be read');
      }
      const host = hostOf(url);
      const addresses = isIP(host) ? [host] : await resolve(host);
      if (!addresses.length || !addresses.every(isPublicAddress)) {
        throw new Error(PRIVATE);
      }
      const reply = await send(url.href, init);
      const next = REDIRECTS.includes(reply.status) ? reply.headers.get('location') : null;
      if (!next) {
        return reply;
      }
      url = new URL(next, url);
    }
    throw new Error('Too many redirects');
  };

export const fetchPublic = publicFetch({ resolve: addressesOf, send: sendChecked });
