import type { NoticePort } from './decision-notice';

export const phoneNotices: NoticePort = { badge: () => undefined, show: () => undefined, clear: () => undefined };

export const canAskNotices = async (): Promise<boolean> => false;

export const askNotices = async (): Promise<void> => undefined;

export const onNoticeOpened = (): (() => void) => () => undefined;
