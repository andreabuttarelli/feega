import { AlertKind, type Alert } from '../host/ai/agent-alert';

export type NotificationLike = { onclick: (() => void) | null; close: () => void };

export type Bridge = { show: (alert: Alert) => Promise<void>; clear: (chat: string) => void; onOpen: (handle: (chat: string) => void) => void };

export const FACE_WAIT_MS = 500;

export type Portrait = (chat: string) => Promise<string | null>;

export type PageAlertsDeps = {
  bridge?: Bridge;
  portrait: Portrait;
  permission: () => NotificationPermission;
  request: () => Promise<NotificationPermission>;
  create: (title: string, options: { body: string; tag: string; icon?: string }) => NotificationLike;
  looking: () => boolean;
  focus: () => void;
  open: (chat: string) => void;
};

export function pageAlerts({ bridge, portrait, permission, request, create, looking, focus, open }: PageAlertsDeps) {
  const pending = new Map<string, NotificationLike>();

  const drawing = new Map<string, object>();

  bridge?.onOpen(open);

  const within = async (chat: string): Promise<string | null> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), FACE_WAIT_MS)));

    try {
      return await Promise.race([portrait(chat), late]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const faced = async (alert: Alert): Promise<Alert | null> => {
    const asking = alert.kind === AlertKind.Permission;
    const ticket = {};
    if (asking) {
      drawing.set(alert.chat, ticket);
    }
    const face = await within(alert.chat);
    if (asking && drawing.get(alert.chat) !== ticket) {
      return null;
    }

    return face ? { ...alert, face } : alert;
  };

  const allowed = async () => (permission() === 'default' ? (await request()) === 'granted' : permission() === 'granted');

  const showHere = async (alert: Alert) => {
    if (looking() || !(await allowed())) {
      return;
    }
    const ready = await faced(alert);
    if (!ready) {
      return;
    }
    const note = create(ready.title, { body: ready.text, tag: `${ready.kind}-${ready.chat}`, ...(ready.face && { icon: ready.face }) });
    note.onclick = () => (focus(), open(alert.chat));
    if (alert.kind === AlertKind.Permission) {
      pending.set(alert.chat, note);
    }
  };

  const showThere = async (shell: Bridge, alert: Alert) => {
    const ready = await faced(alert);
    if (ready) {
      await shell.show(ready);
    }
  };

  return {
    show: (alert: Alert) => (bridge ? showThere(bridge, alert) : showHere(alert)),
    clear: (chat: string) => {
      drawing.delete(chat);
      if (bridge) {
        bridge.clear(chat);
        return;
      }
      pending.get(chat)?.close();
      pending.delete(chat);
    }
  };
}

export const browserAlerts = (open: (chat: string) => void, portrait: Portrait, bridge?: Bridge) =>
  pageAlerts({
    bridge,
    portrait,
    permission: () => (typeof Notification === 'undefined' ? 'denied' : Notification.permission),
    request: () => Notification.requestPermission(),
    create: (title, options) => new Notification(title, options),
    looking: () => document.visibilityState === 'visible' && document.hasFocus(),
    focus: () => window.focus(),
    open
  });

export const desktopBridge = (): Bridge | undefined => {
  const shell = (window as { feegaDesktop?: Partial<Bridge> }).feegaDesktop;

  return shell?.show ? (shell as Bridge) : undefined;
};
