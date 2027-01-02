import { NO_ANSWER } from '../../../../packages/share-protocol/src/ask';
import type { AgentPresent, Present } from '../../../../packages/share-protocol/src/frame';
import type { CommentsCloud } from '../comments';
import type { ShareInfo } from '../share-port';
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
  onPresence?: (visitors: Present[]) => void;
  machineOwner?: string;
};

export function cloudShare({ api, relayUrl, webUrl, send, editorUrl, peers, place, machineOwner, onPresence }: CloudShareDeps): { share: SharePort; cloud: CommentsCloud } {
  let active: string | null = null;
  let live: ShareInfo | null = null;
  let inner: ShareControl | null = null;
  let present: Present[] = [];
  let agents: AgentPresent[] = [];
  let transport: Transport | null = null;
  let appNow: (() => string | null) | null = null;
  let listeners: ShareHooks = { onPresence: () => undefined, onAgents: () => undefined, onEnded: () => undefined };

  const delegateAnswers: HostAnswers = (kind, args, by) => (listeners.answers ? listeners.answers(kind, args, by) : Promise.resolve(NO_ANSWER));

  const ensured = (): ShareControl => {
    if (inner) {
      return inner;
    }
    inner = shareHost({
      api,
      relayUrl,
      webUrl,
      send,
      answers: delegateAnswers,
      peers,
      place,
      machineOwner,
      onTransport: (_id, used) => ((transport = used), listeners.onTransport?.(used)),
      onPresence: (_id, visitors) => ((present = visitors), onPresence?.(visitors), listeners.onPresence(visitors)),
      onAgents: (_id, list) => ((agents = list), listeners.onAgents(list)),
      onEnded: (id, why) => {
        if (id !== active) {
          return;
        }
        active = null;
        live = null;
        present = [];
        agents = [];
        transport = null;
        onPresence?.([]);
        listeners.onEnded(why);
      }
    });

    return inner;
  };

  const control = (hooks: ShareHooks): ShareControl => {
    listeners = hooks;
    const host = ensured();
    queueMicrotask(() => {
      if (listeners !== hooks) {
        return;
      }
      if (present.length > 0) {
        hooks.onPresence(present);
      }
      if (agents.length > 0) {
        hooks.onAgents(agents);
      }
      if (transport !== null) {
        hooks.onTransport?.(transport);
      }
    });

    return {
      start: async (request) => {
        appNow = request.appNow ?? null;
        if (live) {
          return live;
        }
        const info = await host.start({ ...request, appNow: () => appNow?.() ?? null });
        active = info.id;
        live = info;

        return info;
      },
      stop: async (id) => {
        active = null;
        live = null;
        present = [];
        agents = [];
        transport = null;
        onPresence?.([]);
        await host.stop(id);
      },
      kick: host.kick,
      setRole: host.setRole,
      plan: host.plan
    };
  };

  return { share: { editorUrl, control }, cloud: { api, sessionId: () => active } };
}
