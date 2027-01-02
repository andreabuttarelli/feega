import type { AwayBridge } from './away-chat.svelte';
import type { CarriedDraft } from './carried-draft';
import type { HomeBridge } from './home/home-bridge';
import { SOCKET_PATH, ToHost, type HostMessage, type ViewMessage } from '../messages';
import type { DeskBridge, DeskTabs } from './project-menu';
import { plain } from './plain';
import { HostKind } from './views';
import { activityAnnouncer } from './activity';
import { Sent, reconnectingLink, type LinkState, type Receipts } from './socket-link';
import { EDIT_ANSWERED, isTracked, type Receipt } from '../edit-receipts';
import { embedderOf, embeddedLink, type Link } from './embedder';
import { requester } from './host-request';
import { Copy, PANE_PARAM, paneVoice } from './page-pane';
import type { ReportSummary } from '../host/report-nudge';
import { hostIdOf, hostKeyOf } from './host-key';
import { OPENING_RETRY_MS, opening } from './opening.svelte';
import { sealedSocket } from './sealed-socket';
import { remoteDesk } from './remote-desk';

declare const acquireVsCodeApi: undefined | (() => { postMessage: (message: HostMessage) => void });

function postMessageLink(post: (message: HostMessage) => void): Link {
  return {
    send: post,
    listen: (handle) =>
      window.addEventListener('message', (event) => {
        if (event.data && typeof event.data.kind === 'string' && !event.data.type) {
          handle(event.data as ViewMessage);
        }
      })
  };
}

export type SocketLink = Link & { hurry: () => void; end: () => void; waiting: () => HostMessage[] };

const stateHandlers: Partial<Record<LinkState, () => void>>[] = [];

const RECEIPTS: Receipts<HostMessage, ViewMessage> = {
  idOf: (message) => (isTracked(message) ? crypto.randomUUID() : null),
  tagged: (message, editId, sent) => ({ ...message, editId, ...(sent === Sent.Again ? { resent: true } : {}) }),
  answered: (message) => {
    const receipt = message as unknown as Receipt;

    return receipt.kind === EDIT_ANSWERED ? receipt.editId : null;
  }
};

function socketLink(): SocketLink {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';

  const link = reconnectingLink<HostMessage, ViewMessage>({
    receipts: hostKeyOf(location.hash, sessionStorage) ? undefined : RECEIPTS,
    connect: () => {
      const open = () => new WebSocket(`${scheme}://${location.host}${SOCKET_PATH}`);
      const hostKey = hostKeyOf(location.hash, sessionStorage);

      return hostKey ? sealedSocket(open, { hostKey, hostId: hostIdOf(location.host) }) : open();
    },
    after: (run, ms) => void setTimeout(run, ms),
    retryMs: () => (opening.active && !opening.ready ? OPENING_RETRY_MS : null),
    onState: (state) => {
      document.body.setAttribute('data-host', state);
      stateHandlers.forEach((handlers) => handlers[state]?.());
    }
  });
  window.addEventListener('online', link.hurry);

  return link;
}

export const inVscode = typeof acquireVsCodeApi === 'function';

export type ShellViews = DeskTabs;

export type PageSnapAsk = { url: string; width: number; height: number; scale: number; maxHeight: number; messages: Record<string, unknown>[] };
export type PageSnapReply = { png: string; height: number; capped: boolean };
export type PageShot = { url: string; width: number; height: number; scale: number };

export type PlaceBridge = { toHome: (draft: CarriedDraft) => Promise<boolean>; toProject: (key: string, draft: CarriedDraft) => Promise<boolean>; toFolder: (draft: CarriedDraft) => Promise<boolean>; take: () => Promise<CarriedDraft | null>; on: (handle: (draft: CarriedDraft) => void) => () => void; url: (url: string) => void } & AwayBridge;

export type DesktopPreferences = { editorPort: number; reopenOnLaunch: boolean; automaticUpdates: boolean; cloud: boolean };

export type PreferencesBridge = { read: () => Promise<DesktopPreferences>; write: (change: Partial<DesktopPreferences>) => Promise<DesktopPreferences>; relayout: (layout: string) => Promise<unknown> };

export type DesktopShell = { stretchesPages?: boolean; capturePage?: (ask: PageShot) => Promise<string | null>; snapPage?: (ask: PageSnapAsk) => Promise<PageSnapReply | null>; savePng?: (ask: { name: string; png: string }) => Promise<string | null>; saveFile?: (ask: { name: string; data: string; mimeType?: string }) => Promise<{ ok: true; file: string } | { ok: false; cancelled?: boolean; reason?: string }>; reveal?: (file: string) => void; pathOf?: (file: File) => string | undefined; opensFolder?: (file: File) => boolean; report?: (summary: ReportSummary) => void; preferences?: PreferencesBridge; onSettings?: (handle: () => void) => void; views?: (state: ShellViews) => void; immersive?: (on: boolean) => void; playing?: (on: boolean) => void; onShow?: (handle: (id: string) => void) => void; onClose?: (handle: (id: string) => void) => void; desk?: DeskBridge; home?: HomeBridge; place?: PlaceBridge; onLogoMenu?: (handle: () => void) => void; onPhoneMenu?: (handle: () => void) => void; onNotice?: (handle: (text: string) => void) => void; usage?: (percent: number | null) => void };

export const desktopShell = (window as unknown as { feegaDesktop?: DesktopShell }).feegaDesktop;

type NativePages = { nameOf: (name?: string) => string };

const nativePages = (window as unknown as { feegaNativePages?: NativePages }).feegaNativePages;

export const pagesOwnProcess = nativePages !== undefined;

export const frameName = (name?: string) => nativePages?.nameOf(name) ?? name;

export const paneId = new URLSearchParams(location.search).get(PANE_PARAM);

export const inCloud = !inVscode && paneId === null && embedderOf(window) !== null;

export const hostKind = inVscode ? HostKind.VsCode : desktopShell?.views ? HostKind.Desktop : HostKind.Browser;

export const onLinkState = (handlers: Partial<Record<LinkState, () => void>>) => void stateHandlers.push(handlers);

function linkOf(): Link {
  if (!inVscode) {
    const embedder = paneId === null ? embedderOf(window) : null;
    if (embedder) {
      return embeddedLink(socketLink(), window, embedder);
    }
    const socket = socketLink();
    return remoteDesk ? { ...socket, ...remoteDesk.link(socket) } : socket;
  }
  const api = acquireVsCodeApi!();
  return postMessageLink((message) => api.postMessage(plain(message)));
}

export const link = linkOf();

export const hurryLink = () => (link as Partial<SocketLink>).hurry?.();

export const voice = paneVoice(paneId === null ? Copy.Main : Copy.Pane, link.send);

const announce = activityAnnouncer({ post: (signal) => window.parent !== window && window.parent.postMessage({ feega: signal }, '*'), now: Date.now });

const writers: ((at: string) => void)[] = [];

export const onWrite = (heard: (at: string) => void) => void writers.push(heard);

export const toHost = (message: HostMessage) => {
  if (message.kind === ToHost.Edit) {
    writers.forEach((heard) => heard(message.ask.at));
  }
  announce(message);
  voice.send(message);
};

export const fromHost = (handle: (message: ViewMessage) => void) => link.listen((message) => voice.hears(message) && handle(message));

const asker = requester({ send: toHost });

link.listen(asker.heard);

export const request = asker.request;
