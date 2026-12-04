import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { plain } from './plain';

export type Link = { send: (message: HostMessage) => void; listen: (handle: (message: ViewMessage) => void) => void };

const TOLD_TO_EMBEDDER = new Set<string>([ToHost.Selected]);
const ONLY_FOR_EMBEDDER = new Set<string>([ToHost.ClientPreview, ToHost.ClientPreviewRevoke, ToHost.CloudAction, ToHost.SignOut]);
const NEVER_FROM_HOST = new Set<string>([ToView.Account]);
const TAKEN_FROM_EMBEDDER = new Set<string>([ToView.Peers, ToView.ClientPreview, ToView.CloudState, ToView.Account]);

export function embedderOf(own: Window): Window | null {
  if (own.parent === own) {
    return null;
  }

  try {
    return own.parent.location.origin === own.location.origin ? own.parent : null;
  } catch {
    return null;
  }
}

export const embeddedLink = (link: Link, own: Window, embedder: Window): Link => ({
  send: (message) => {
    if (ONLY_FOR_EMBEDDER.has(message.kind)) {
      embedder.postMessage(plain(message), own.location.origin);
      return;
    }

    link.send(message);
    if (TOLD_TO_EMBEDDER.has(message.kind)) {
      embedder.postMessage(plain(message), own.location.origin);
    }
  },
  listen: (handle) => {
    link.listen((message) => (NEVER_FROM_HOST.has(message.kind) ? undefined : handle(message)));
    own.addEventListener('message', (event) => {
      if (event.source === embedder && TAKEN_FROM_EMBEDDER.has(event.data?.kind)) {
        handle(event.data as ViewMessage);
      }
    });
  }
});
