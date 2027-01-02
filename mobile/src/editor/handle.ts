import { WebKind, parseWebMessage, trustedSender, type Haptic, type StatusBar } from '../../../packages/app-bridge/src/bridge';

export type Ports = {
  ready: () => void;
  back: () => void;
  haptic: (style: Haptic) => void;
  share: (url: string) => void;
  outside: (url: string) => void;
  statusBar: (style: StatusBar) => void;
  purchase: () => void;
  sessionEnded: (back: string) => void;
  leaveAsked: () => void;
  deskSay: (text: string) => void;
};

type Heard = { raw: string; from: string; allowed: readonly string[] };

export function handleWeb({ raw, from, allowed }: Heard, ports: Ports): void {
  if (!trustedSender(from, allowed)) {
    return;
  }

  const message = parseWebMessage(raw);
  if (!message) {
    return;
  }

  switch (message.type) {
    case WebKind.Ready:
      return ports.ready();
    case WebKind.Back:
      return ports.back();
    case WebKind.Haptic:
      return ports.haptic(message.style);
    case WebKind.Share:
      return ports.share(message.url);
    case WebKind.Outside:
      return ports.outside(message.url);
    case WebKind.StatusBar:
      return ports.statusBar(message.style);
    case WebKind.Purchase:
      return ports.purchase();
    case WebKind.SessionEnded:
      return ports.sessionEnded(message.back);
    case WebKind.LeaveAsked:
      return ports.leaveAsked();
    case WebKind.DeskSay:
      return ports.deskSay(message.text);
  }
}
