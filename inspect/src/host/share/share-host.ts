import { basename } from 'node:path';
import type { AgentPresent, Present, VisitorRole as Role } from '../../../../packages/share-protocol/src/frame';
import { isGuest } from '../../../../packages/share-protocol/src/visitor';
import { VisitorRole, type CloudApi } from '../cloud-api';
import type { ShareHost, ShareInfo, ShareRequest, ShareVisibility } from '../share-port';
import { shareClient, type Ended, type ShareClient } from './client';
import { snapshotOf } from './snapshot';
import type { PeerRuntime } from './p2p/runtime';
import type { Transport } from './p2p/transport';
import type { HostAnswers } from './host-answers';
import type { Place } from './standing';

export type ShareApi = Pick<CloudApi, 'startSession' | 'closeSession' | 'setMember' | 'removeMember' | 'cloudPlan' | 'heartbeat' | 'profileName' | 'hostTicket'>;

export type ShareHostDeps = {
  api: ShareApi;
  relayUrl: string;
  webUrl?: string;
  send: typeof fetch;
  heartbeatMs?: number;
  onPresence?: (id: string, visitors: Present[]) => void;
  onAgents?: (id: string, agents: AgentPresent[]) => void;
  onEnded?: (id: string, why: Ended) => void;
  answers?: HostAnswers;
  peers?: () => Promise<PeerRuntime | null>;
  place?: Place;
  machineOwner?: string;
  onTransport?: (id: string, transport: Transport) => void;
};

export type SharePlan = { shareLink: boolean; shareOrg: boolean };

export type ShareControl = ShareHost & {
  kick: (id: string, userId: string) => void;
  setRole: (id: string, userId: string, role: Role) => Promise<void>;
  plan: () => Promise<SharePlan>;
};

export const RELAY_URL = 'wss://relay.feega.link/host';

const HEARTBEAT_MS = 60_000;
const DEFAULT_VISIBILITY: ShareVisibility = 'link';
const HTTP_PUT = 'PUT';
const ZIP_TYPE = 'application/zip';
const TEAM_MEMBER_ROLE = VisitorRole.Editor;
const API_ROLES: Record<Role, VisitorRole> = { viewer: VisitorRole.Viewer, editor: VisitorRole.Editor, client: VisitorRole.Client };

export function shareHost({ api, relayUrl, webUrl, send, heartbeatMs = HEARTBEAT_MS, place, machineOwner, onPresence, onAgents, onEnded, answers, peers, onTransport }: ShareHostDeps): ShareControl {
  const held = new Map<string, ShareClient>();
  const beats = new Map<string, ReturnType<typeof setInterval>>();

  function stopBeating(id: string): void {
    clearInterval(beats.get(id));
    beats.delete(id);
  }

  function startBeating(id: string): void {
    const beat = () => void api.heartbeat(id).catch(() => undefined);
    beat();
    beats.set(id, setInterval(beat, heartbeatMs));
  }

  async function start({ dir, projectName, editorUrl, appUrl, appNow, visibility = DEFAULT_VISIBILITY, teamProjectId, repo }: ShareRequest): Promise<ShareInfo> {
    const session = await api.startSession(projectName ?? basename(dir), TEAM_MEMBER_ROLE, visibility, teamProjectId, repo);
    const hostName = await api.profileName().catch(() => undefined);
    const runtime = (await peers?.().catch(() => null)) ?? undefined;
    const client = shareClient({
      relayUrl,
      hostToken: session.hostToken,
      ticket: async () => (await api.hostTicket(session.id)).ticket,
      editorUrl,
      appUrl,
      appNow,
      projectRoot: dir,
      visitorOrigin: new URL(session.url).origin,
      answers,
      peers: runtime,
      place,
      machineOwner,
      onTransport: (transport) => onTransport?.(session.id, transport),
      webUrl,
      hostName,
      onPresence: (visitors) => onPresence?.(session.id, visitors),
      onAgents: (agents) => onAgents?.(session.id, agents),
      onEnded: (why) => (held.delete(session.id), stopBeating(session.id), onEnded?.(session.id, why))
    });
    try {
      await client.ready;
    } catch (failure) {
      await api.closeSession(session.id).catch(() => undefined);
      throw failure;
    }
    held.set(session.id, client);
    startBeating(session.id);
    return { id: session.id, url: session.url, expiresAt: session.expiresAt };
  }

  async function stop(id: string): Promise<void> {
    const client = held.get(id);
    if (!client) {
      throw new Error(`not sharing session ${id}`);
    }
    const snapshot = await snapshotOf(client.appUrl(), send);
    client.close();
    held.delete(id);
    stopBeating(id);
    const { snapshotUploadUrl } = await api.closeSession(id);
    if (snapshot && snapshotUploadUrl) {
      await send(snapshotUploadUrl, { method: HTTP_PUT, headers: { 'content-type': ZIP_TYPE }, body: snapshot as BodyInit }).catch(() => undefined);
    }
  }

  async function setRole(id: string, userId: string, role: Role): Promise<void> {
    await api.setMember(id, userId, API_ROLES[role]);
    held.get(id)?.setRole(userId, role);
  }

  const plan = async (): Promise<SharePlan> => {
    const { shareLink, shareOrg } = await api.cloudPlan();

    return { shareLink, shareOrg };
  };

  function kick(id: string, userId: string): void {
    held.get(id)?.kick(userId);
    isGuest(userId) || void api.removeMember(id, userId).catch(() => undefined);
  }

  return { start, stop, kick, setRole, plan };
}
