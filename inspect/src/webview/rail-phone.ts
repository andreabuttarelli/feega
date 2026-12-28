import { IPHONE_APP_LINK } from '../../../packages/share-protocol/src/phone-link';
import type { PhoneRow, PhoneState } from '../host/phone-port';

export type Pairing = { state: PhoneState; link?: string; phones: PhoneRow[] };

export const railLinkOf = (pairing: Pairing | null): string => pairing?.link ?? IPHONE_APP_LINK;

export const railConnected = (pairing: Pairing | null, phonesBefore: number | null): boolean => phonesBefore !== null && (pairing?.phones.length ?? 0) > phonesBefore;
