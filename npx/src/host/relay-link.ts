import { shareClient, type ShareClient, type ShareClientOptions } from '../../../inspect/src/host/share/client';
import type { SealOptions } from '../../../inspect/src/host/share/sealed-wire';
import type { Connection, Opening } from './link';

export type RelayConnector = {
  relay: string;
  web: string;
  editorUrl: string;
  appUrl?: string;
  root: string;
  seal?: SealOptions;
  client?: (options: ShareClientOptions) => ShareClient;
};

export function relayConnector({ relay, web, editorUrl, appUrl, root, seal, client = shareClient }: RelayConnector): (opening: Opening) => Connection {
  return ({ token, origin, ticket, onEnded }) => {
    const opened = client({ relayUrl: relay, hostToken: token, ticket, editorUrl, appUrl, projectRoot: root, visitorOrigin: origin, webUrl: web, seal, onEnded: () => onEnded() });
    opened.ready.catch(() => onEnded());

    return { close: opened.close };
  };
}
