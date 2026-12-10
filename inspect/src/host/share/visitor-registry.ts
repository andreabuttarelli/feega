import { randomBytes } from 'node:crypto';
import type { VisitorInfo } from '../../../../packages/share-protocol/src/frame';
import { decodeVisitor, encodeVisitor } from '../../../../packages/share-protocol/src/visitor';

export const CONTEXT_HEADER = 'x-feega-context';

const CONTEXT_BYTES = 16;
const SEPARATOR = ':';

export enum Standing {
  Host = 'host',
  Visitor = 'visitor',
  Unknown = 'unknown'
}

export type Known = { standing: Standing.Host } | { standing: Standing.Visitor; visitor: VisitorInfo } | { standing: Standing.Unknown };

const live = new Map<string, VisitorInfo>();

export function enroll(visitor: VisitorInfo): { header: string; leave: () => void } {
  const header = `${randomBytes(CONTEXT_BYTES).toString('hex')}${SEPARATOR}${encodeVisitor(visitor)}`;
  live.set(header, visitor);

  return { header, leave: () => void live.delete(header) };
}

const carriedVisitor = (header: string): VisitorInfo | null => decodeVisitor(header.slice(header.indexOf(SEPARATOR) + 1));

export function standingOf(header: string | string[] | undefined): Known {
  if (header === undefined) {
    return { standing: Standing.Host };
  }

  const visitor = typeof header === 'string' ? (live.get(header) ?? carriedVisitor(header)) : undefined;

  return visitor ? { standing: Standing.Visitor, visitor } : { standing: Standing.Unknown };
}
