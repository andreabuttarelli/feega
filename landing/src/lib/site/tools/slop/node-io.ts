import { lookup as dnsLookup, promises as dns } from 'node:dns';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import type { Fetcher, RawResponse } from './fetch';
import { CheckError, createGuardedLookup, Refusal, type GuardOptions, type Resolver } from './guard';

export const MAX_BYTES = 2 * 1024 * 1024;

const USER_AGENT = 'FeegaSlopChecker/1.0 (+https://www.feega.app/tools/ai-slop-checker)';
const ACCEPT = 'text/html,application/xhtml+xml,text/css;q=0.9,*/*;q=0.5';

export const nodeResolve: Resolver = async (host) => (await dns.lookup(host, { all: true })).map((entry) => entry.address);

const lookupAll = (host: string, done: (error: Error | null, found: { address: string; family: number }[]) => void) => {
  dnsLookup(host, { all: true }, (error, found) => done(error, found ?? []));
};

const decoderFor = (encoding: string | undefined) => {
  if (encoding === 'gzip') {
    return createGunzip();
  }

  if (encoding === 'deflate') {
    return createInflate();
  }

  return encoding === 'br' ? createBrotliDecompress() : null;
};

const charsetOf = (type: string | undefined): string => /charset=["']?([\w-]+)/i.exec(type ?? '')?.[1] ?? 'utf-8';

const decodeBody = (chunks: Buffer[], type: string | undefined): string => {
  const bytes = Buffer.concat(chunks);

  try {
    return new TextDecoder(charsetOf(type)).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
};

const headersOf = (res: IncomingMessage): Record<string, string> =>
  Object.fromEntries(Object.entries(res.headers).flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : Array.isArray(value) ? [[key, value[0]]] : [])));

const REDIRECT_OR_ERROR = 300;

type NodeFetcherOptions = GuardOptions & { readonly maxBytes?: number };

export function createNodeFetcher(options: NodeFetcherOptions = {}): Fetcher {
  const maxBytes = options.maxBytes ?? MAX_BYTES;
  const lookup = options.allowPrivate ? undefined : createGuardedLookup(lookupAll);

  return (url, signal) =>
    new Promise<RawResponse>((resolve, reject) => {
      const send = url.protocol === 'https:' ? httpsRequest : httpRequest;

      const fail = (error: unknown) => {
        if (error instanceof CheckError) {
          reject(error);
        } else if (signal.aborted) {
          reject(new CheckError(Refusal.Timeout, 'The site took too long to answer.'));
        } else {
          reject(new CheckError(Refusal.Unreachable, 'Could not reach that site.'));
        }
      };

      const req = send(url, { method: 'GET', signal, lookup: lookup as never, headers: { 'user-agent': USER_AGENT, accept: ACCEPT, 'accept-encoding': 'gzip, deflate, br' } }, (res) => {
        const headers = headersOf(res);
        const status = res.statusCode ?? 0;

        if (status >= REDIRECT_OR_ERROR) {
          res.destroy();
          resolve({ status, headers, body: '' });
          return;
        }

        const decoder = decoderFor(headers['content-encoding']);
        const source = decoder ? res.pipe(decoder) : res;
        const chunks: Buffer[] = [];
        let size = 0;

        decoder?.on('error', fail);
        res.on('error', fail);
        source.on('data', (chunk: Buffer) => {
          size += chunk.length;

          if (size > maxBytes) {
            req.destroy();
            reject(new CheckError(Refusal.TooLarge, 'That page is too large to check.'));
            return;
          }

          chunks.push(chunk);
        });
        source.on('end', () => resolve({ status, headers, body: decodeBody(chunks, headers['content-type']) }));
      });

      req.on('error', fail);
      req.end();
    });
}
