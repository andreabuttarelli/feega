import { Leaving, shareClient, type ShareClient, type ShareClientOptions } from '../../../inspect/src/host/share/client';
import type { Elsewhere } from '../../../inspect/src/host/phone/elsewhere';
import type { OwnerCheck } from '../../../inspect/src/host/share/owner-device';
import type { PhoneGate } from '../../../inspect/src/host/share/phone-gate';
import type { SealOptions } from '../../../inspect/src/host/share/sealed-wire';
import type { Present } from '../../../packages/share-protocol/src/frame';
import type { Connection, Opening } from './link';

export type RelayConnector = {
  relay: string;
  web: string;
  editorUrl: string;
  appUrl?: string;
  root: string;
  seal?: SealOptions;
  owner?: OwnerCheck;
  phones?: PhoneGate;
  elsewhere?: Elsewhere;
  attach?: ShareClientOptions['attach'];
  presence?: (visitors: Present[]) => void;
  client?: (options: ShareClientOptions) => ShareClient;
};

export function relayConnector({ relay, web, editorUrl, appUrl, root, seal, owner, phones, elsewhere, attach, presence, client = shareClient }: RelayConnector): (opening: Opening) => Connection {
  return ({ token, origin, ticket, onEnded }) => {
    const opened = client({ relayUrl: relay, hostToken: token, ticket, editorUrl, appUrl, projectRoot: root, visitorOrigin: origin, webUrl: web, seal, owner, phones, elsewhere, attach, onPresence: presence, leaving: Leaving.KeepSession, onEnded: () => onEnded() });
    opened.ready.catch(() => onEnded());

    return { close: opened.close };
  };
}
