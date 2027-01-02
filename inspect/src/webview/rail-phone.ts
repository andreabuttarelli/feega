import { phonePageOf } from '../../../packages/share-protocol/src/phone-link';
import type { PhoneRow, PhoneState } from '../host/phone-port';

export type Pairing = { state: PhoneState; link?: string; phones: PhoneRow[] };

export const WEB_URL = 'https://oh.feega.app';

export const railLinkOf = (pairing: Pairing | null, web = WEB_URL): string => pairing?.link ?? phonePageOf(web);

export const railConnected = (pairing: Pairing | null, phonesBefore: number | null): boolean => phonesBefore !== null && (pairing?.phones.length ?? 0) > phonesBefore;
