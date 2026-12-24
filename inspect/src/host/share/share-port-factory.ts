import type { AgentPresent, Present } from '../../../../packages/share-protocol/src/frame';
import type { CommentsCloud } from '../comments';
import type { Ended } from './client';
import type { HostAnswers } from './host-answers';
import type { PeerRuntime } from './p2p/runtime';
import type { Transport } from './p2p/transport';
import type { Place } from './standing';
import { shareHost, type ShareApi, type ShareControl } from './share-host';

export type ShareHooks = { onPresence: (visitors: Present[]) => void; onAgents: (agents: AgentPresent[]) => void; onEnded: (why: Ended) => void; onTransport?: (transport: Transport) => void; answers?: HostAnswers };

export type SharePort = { editorUrl: () => Promise<string | null>; control: (hooks: ShareHooks) => ShareControl };

export type CloudShareDeps = {
  api: ShareApi & CommentsCloud['api'];
  relayUrl: string;
  webUrl?: string;
  send: typeof fetch;
  editorUrl: () => Promise<string | null>;
  peers?: () => Promise<PeerRuntime | null>;
  place?: Place;
};

export function cloudShare({ api, relayUrl, webUrl, send, editorUrl, peers, place }: CloudShareDeps): { share: SharePort; cloud: CommentsCloud } {
  let active: string | null = null;

  const control = (hooks: ShareHooks): ShareControl => {
    const inner = shareHost({
      api,
      relayUrl,
      webUrl,
      send,
      answers: hooks.answers,
      peers,
      place,
      onTransport: (_id, transport) => hooks.onTransport?.(transport),
      onPresence: (_id, visitors) => hooks.onPresence(visitors),
      onAgents: (_id, agents) => hooks.onAgents(agents),
      onEnded: (id, why) => {
        if (id !== active) {
          return;
        }
        active = null;
        hooks.onEnded(why);
      }
    });
    return {
      start: async (request) => {
        const info = await inner.start(request);
        active = info.id;
        return info;
      },
      stop: async (id) => {
        active = null;
        await inner.stop(id);
      },
      kick: inner.kick,
      setRole: inner.setRole,
      plan: inner.plan
    };
  };

  return { share: { editorUrl, control }, cloud: { api, sessionId: () => active } };
}
