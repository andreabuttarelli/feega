import { OpensIn, ToHost, type HostMessage } from '../messages';
import { SUPPORT_ITEMS, type SupportItem } from '../support';
import { app } from './app-mode';

export enum Surface {
  Local = 'local',
  Cloud = 'cloud',
  Visitor = 'visitor'
}

export const OPENS_IN: Record<Surface, OpensIn> = {
  [Surface.Local]: OpensIn.Host,
  [Surface.Cloud]: OpensIn.Webview,
  [Surface.Visitor]: OpensIn.Webview
};

export function surfaceOf({ inCloud, visitor }: { inCloud: boolean; visitor?: unknown }): Surface {
  if (inCloud) {
    return Surface.Cloud;
  }

  return visitor ? Surface.Visitor : Surface.Local;
}

export type ExternalPorts = { toHost: (message: HostMessage) => void; open: (url: string) => void; copy: (text: string) => void };

export function externalOf(surface: Surface, { toHost, open, copy }: ExternalPorts) {
  const here = OPENS_IN[surface] === OpensIn.Webview;

  return {
    link(url: string) {
      if (here) {
        open(url);
        return;
      }

      toHost({ kind: ToHost.External, url });
    },

    page(url: string | null | undefined, hostMessage: HostMessage) {
      if (here && url) {
        open(url);
        return;
      }

      toHost(hostMessage);
    },

    support(item: SupportItem) {
      if (!here) {
        toHost({ kind: ToHost.Support, item });
        return;
      }

      const entry = SUPPORT_ITEMS.find((candidate) => candidate.id === item);
      if (entry?.url) {
        open(entry.url);
      }
      if (entry?.text) {
        copy(entry.text);
      }
      toHost({ kind: ToHost.Support, item, opensIn: OpensIn.Webview });
    }
  };
}

export const openTab = (url: string) => (app ? app.outside(url) : void window.open(url, '_blank', 'noopener'));

export const copyToClipboard = (text: string) => void navigator.clipboard?.writeText(text);
