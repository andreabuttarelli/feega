import { Leaving, shareClient, type ShareClient, type ShareClientOptions } from '../../../inspect/src/host/share/client';
import type { Elsewhere } from '../../../inspect/src/host/phone/elsewhere';
import type { GroupCalls } from '../../../inspect/src/host/peer/group-calls';
import type { Reach } from '../../../inspect/src/host/peer/away-lines';
import type { Door } from '../../../inspect/src/host/share/door';
import type { OwnerCheck } from '../../../inspect/src/host/share/owner-device';
import type { PhoneGate } from '../../../inspect/src/host/share/phone-gate';
import type { SealOptions } from '../../../inspect/src/host/share/sealed-wire';
import type { Present } from '../../../packages/share-protocol/src/frame';
import type { Connection, Opening } from './link';
import { refusalStatus } from './refusal';

export type RelayConnector = {
  relay: string;
  web: string;
  editorUrl: string;
  appUrl?: string;
  appNow?: () => string | null;
  root: string;
  seal?: SealOptions;
  owner?: OwnerCheck;
  door?: Door;
  phones?: PhoneGate;
  elsewhere?: Elsewhere;
  reach?: Reach;
  groupCalls?: GroupCalls;
  rail?: ShareClientOptions['rail'];
  inbox?: ShareClientOptions['inbox'];
  attach?: ShareClientOptions['attach'];
  presence?: (visitors: Present[]) => void;
  client?: (options: ShareClientOptions) => ShareClient;
};

export function relayConnector({ relay, web, editorUrl, appUrl, appNow, root, seal, owner, door, phones, elsewhere, reach, groupCalls, rail, inbox, attach, presence, client = shareClient }: RelayConnector): (opening: Opening) => Connection {
  return ({ token, origin, ticket, onEnded }) => {
    const ended = (status?: number) => {
      presence?.([]);
      onEnded(status);
    };
    const opened = client({ relayUrl: relay, hostToken: token, ticket, editorUrl, appUrl, appNow, projectRoot: root, visitorOrigin: origin, webUrl: web, seal, owner, door, phones, elsewhere, reach, groupCalls, rail, inbox, attach, onPresence: presence, leaving: Leaving.KeepSession, onEnded: () => ended() });
    opened.ready.catch(async () => ended(await refusalStatus(relay, token)));

    return {
      close: () => {
        presence?.([]);
        opened.close();
      }
    };
  };
}
