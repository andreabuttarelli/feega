import { indentOf, unitOf } from './object-literal';
import { tagWriter, type Dialect } from './tags';

const HEAD_OPENER = /return\s*\(\s*(<>|<[A-Za-z][\w.]*(?:"[^"]*"|'[^']*'|\{[^}]*\}|[^>"'{])*>)/;
const HEAD_IMPORT = "import Head from 'next/head';";

export function withImport(text: string, line: string): string {
  const last = [...text.matchAll(/^import\b[^\n]*(?:\n(?!import\b)[^\n]*?from\s+['"][^'"]+['"];?)?$/gm)].pop();
  if (!last) {
    return `${line}\n\n${text}`;
  }
  const end = last.index! + last[0].length;

  return `${text.slice(0, end)}\n${line}${text.slice(end)}`;
}

const nextHead = (text: string): string | null => {
  const opener = HEAD_OPENER.exec(text);
  if (!opener) {
    return null;
  }
  const end = opener.index + opener[0].length;
  const indent = indentOf(text, opener.index + opener[0].indexOf(opener[1])) + unitOf(text);
  const body = `${text.slice(0, end)}\n${indent}<Head>\n${indent}</Head>${text.slice(end)}`;

  return /\bfrom\s+['"]next\/head['"]/.test(body) ? body : withImport(body, HEAD_IMPORT);
};

const svelteHead = (text: string): string => {
  const scripts = [...text.matchAll(/<\/script>/g)].pop();
  const at = scripts ? scripts.index! + scripts[0].length : 0;
  const lead = scripts ? '\n\n' : '';

  return `${text.slice(0, at)}${lead}<svelte:head>\n</svelte:head>\n${scripts ? '' : '\n'}${text.slice(at).replace(/^\n+/, scripts ? '\n' : '')}`;
};

export const HTML: Dialect = { open: /<head\b[^>]*>/i, close: '</head>', braces: false, selfClose: '>', create: () => null };

export const SVELTE: Dialect = { open: /<svelte:head>/, close: '</svelte:head>', braces: true, selfClose: ' />', create: svelteHead };

export const NEXT_HEAD: Dialect = { open: /<Head\b[^>]*>/, close: '</Head>', braces: true, selfClose: ' />', create: nextHead };

export const ASTRO_HEAD: Dialect = { open: /<head\b[^>]*>/i, close: '</head>', braces: true, selfClose: ' />', create: () => null };

export const htmlWriter = tagWriter(HTML);

export const svelteWriter = tagWriter(SVELTE);

export const nextPagesWriter = tagWriter(NEXT_HEAD);

export const astroHeadWriter = tagWriter(ASTRO_HEAD);
