import { randomBytes } from 'node:crypto';
import type { VisitorInfo } from '../../../../packages/share-protocol/src/frame';
import { decodeVisitor, encodeVisitor } from '../../../../packages/share-protocol/src/visitor';

export const CONTEXT_HEADER = 'x-feega-context';

const CONTEXT_BYTES = 16;
const SEPARATOR = ':';

export enum Standing {
  Host = 'host',
  Visitor = 'visitor',
  Owner = 'owner',
  Unknown = 'unknown'
}

export type Known = { standing: Standing.Host } | { standing: Standing.Visitor; visitor: VisitorInfo } | { standing: Standing.Owner; visitor: VisitorInfo } | { standing: Standing.Unknown };

const live = new Map<string, VisitorInfo>();
const owners = new Set<string>();

export function enroll(visitor: VisitorInfo): { header: string; promote: () => void; leave: () => void } {
  const header = `${randomBytes(CONTEXT_BYTES).toString('hex')}${SEPARATOR}${encodeVisitor(visitor)}`;
  live.set(header, visitor);

  return { header, promote: () => void (live.has(header) && owners.add(header)), leave: () => (live.delete(header), void owners.delete(header)) };
}

const carriedVisitor = (header: string): VisitorInfo | null => decodeVisitor(header.slice(header.indexOf(SEPARATOR) + 1));

export function standingOf(header: string | string[] | undefined): Known {
  if (header === undefined) {
    return { standing: Standing.Host };
  }
  if (typeof header !== 'string') {
    return { standing: Standing.Unknown };
  }

  const known = live.get(header);
  if (known && owners.has(header)) {
    return { standing: Standing.Owner, visitor: known };
  }

  const visitor = known ?? carriedVisitor(header);

  return visitor ? { standing: Standing.Visitor, visitor } : { standing: Standing.Unknown };
}
