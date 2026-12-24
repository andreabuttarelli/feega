import { createHash } from 'node:crypto';
import { keyPrintOf } from '../../../packages/share-protocol/src/phone-link';

export const hostKeyPrint = (hostKey: string): string => keyPrintOf(hostKey, (data) => new Uint8Array(createHash('sha256').update(data).digest()));
