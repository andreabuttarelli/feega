import type { NoticePort } from './decision-notice';
import { PushPermission, type PushTokenPort } from './device-registry';
import type { NoticeTap } from './push-link';

export const phoneNotices: NoticePort = { badge: () => undefined, show: () => undefined, clear: () => undefined };

export const pushTokenPort: PushTokenPort = {
  platform: () => null,
  permission: async () => PushPermission.NotGranted,
  token: async () => null
};

export const canAskNotices = async (): Promise<boolean> => false;

export const askNotices = async (): Promise<void> => undefined;

export const onNoticeOpened = (): (() => void) => () => undefined;

export const onPushTap = (_open: (tap: NoticeTap) => void): (() => void) => () => undefined;

export const lastPushTap = async (): Promise<NoticeTap | null> => null;

export const clearLastPushTap = (): void => undefined;
