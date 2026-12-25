import type { HostMessage, ViewMessage } from '../../../../../../inspect/src/messages';
import { HostKind } from '../../../../../../inspect/src/webview/views';
import { requester } from '../../../../../../inspect/src/webview/host-request';

export type ShellViews = { tabs: { id: string; title: string; closable: boolean }[]; active: string };

export type DesktopShell = { pathOf: (file: File) => string | undefined; report: (summary: unknown) => void; openSettings: () => void; views: (state: ShellViews) => void; immersive: (on: boolean) => void; onShow: (handle: (id: string) => void) => void; onClose: (handle: (id: string) => void) => void };

export const inVscode = false;
export const desktopShell: DesktopShell | undefined = undefined;
export const pagesOwnProcess = false;
export const frameName = (name?: string) => name;
export const inCloud = false;
export const hostKind = HostKind.Browser;
export const onSessionEnded = (_handle: () => void) => undefined;
export const onWrite = (_heard: (at: string) => void) => undefined;
export const toHost = (_message: HostMessage) => undefined;
export const fromHost = (_handle: (message: ViewMessage) => void) => undefined;

const asker = requester({ send: toHost });

export const request = asker.request;
