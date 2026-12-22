import { shareClient, type ShareClient, type ShareClientOptions } from '../../../inspect/src/host/share/client';
import type { OwnerCheck } from '../../../inspect/src/host/share/owner-device';
import type { SealOptions } from '../../../inspect/src/host/share/sealed-wire';
import type { Connection, Opening } from './link';

export type RelayConnector = {
  relay: string;
  web: string;
  editorUrl: string;
  appUrl?: string;
  root: string;
  seal?: SealOptions;
  owner?: OwnerCheck;
  client?: (options: ShareClientOptions) => ShareClient;
};

export function relayConnector({ relay, web, editorUrl, appUrl, root, seal, owner, client = shareClient }: RelayConnector): (opening: Opening) => Connection {
  return ({ token, origin, ticket, onEnded }) => {
    const opened = client({ relayUrl: relay, hostToken: token, ticket, editorUrl, appUrl, projectRoot: root, visitorOrigin: origin, webUrl: web, seal, owner, onEnded: () => onEnded() });
    opened.ready.catch(() => onEnded());

    return { close: opened.close };
  };
}
