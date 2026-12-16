import { createHash } from 'node:crypto';
import { extname } from 'node:path';

const EXTERNAL_DIR = '/_ext';
const QUERY_HASH_LENGTH = 6;
const INTEGRITY = /\sintegrity="[^"]*"/g;
const TEXT_TYPE = /html|css|javascript|ecmascript|json|svg|xml|text\/plain/;

const EXTENSION_OF_TYPE: [RegExp, string][] = [
  [/css/, 'css'],
  [/javascript/, 'js'],
  [/json/, 'json'],
  [/svg/, 'svg'],
  [/woff2/, 'woff2']
];
const UNKNOWN_EXTENSION = 'bin';

export const isTextType = (contentType: string): boolean => TEXT_TYPE.test(contentType);

const extensionOfType = (contentType: string): string => EXTENSION_OF_TYPE.find(([pattern]) => pattern.test(contentType))?.[1] ?? UNKNOWN_EXTENSION;

const queryHash = (search: string): string => (search ? `-${createHash('sha1').update(search).digest('hex').slice(0, QUERY_HASH_LENGTH)}` : '');

export function localPathOf(origin: string, abs: string, contentType: string): string {
  const url = new URL(abs);
  const path = decodeURIComponent(url.pathname);
  if (url.origin === origin) {
    return path;
  }

  const ext = extname(path);
  const query = queryHash(url.search);
  if (!ext) {
    return `${EXTERNAL_DIR}/${url.host}${path.replace(/\/$/, '')}${query}.${extensionOfType(contentType)}`;
  }

  return `${EXTERNAL_DIR}/${url.host}${path.slice(0, -ext.length)}${query}${ext}`;
}

const spellings = (abs: string): string[] => [...new Set([abs, abs.replace(/&/g, '&amp;'), abs.replace(/\//g, '\\/'), `//${abs.replace(/^https?:\/\//, '')}`])];

const BASELESS_URL_CALL = /new URL\((["'`])(\/[^"'`)]*)\1\)/g;

const withBase = (text: string): string => text.replace(BASELESS_URL_CALL, 'new URL($1$2$1,location.origin)');

const replaceAll = (text: string, from: string, to: string): string => text.split(from).join(to);

export function rewriteText(text: string, urls: string[], origin: string, localOf: (abs: string) => string): string {
  const longestFirst = [...urls].sort((a, b) => b.length - a.length);
  let out = text;
  for (const abs of longestFirst) {
    const local = localOf(abs);
    for (const spelling of spellings(abs)) {
      out = replaceAll(out, spelling, local);
    }
  }
  out = replaceAll(out, origin, '');
  out = replaceAll(out, origin.replace(/\//g, '\\/'), '');

  return withBase(out).replace(INTEGRITY, '');
}
