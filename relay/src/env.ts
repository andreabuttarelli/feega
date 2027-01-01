import type { SigningKey } from '../../packages/share-protocol/src/token';
import { DEFAULT_STUN } from '../../packages/share-protocol/src/p2p';
import type { BoardRoom } from './board-room';
import type { Session } from './session';

export type Env = {
  SESSION: DurableObjectNamespace<Session>;
  BOARD: DurableObjectNamespace<BoardRoom>;
  ASSETS?: Fetcher;
  RELAY_SIGNING_SECRET: string;
  RELAY_SIGNING_KID?: string;
  RELAY_SIGNING_SECRET_PREVIOUS?: string;
  RELAY_SIGNING_KID_PREVIOUS?: string;
  VISITOR_BASE: string;
  WEB_ORIGIN: string;
  ASK_TIMEOUT_SCALE?: string;
  AGENT_PRESENT_MS?: string;
  MESSAGE_BURST?: string;
  MESSAGES_PER_SECOND?: string;
  REQUEST_BURST?: string;
  REQUESTS_PER_SECOND?: string;
  MAX_RESPONSE_BYTES?: string;
  P2P_STUN?: string;
  P2P_ANSWER_MS?: string;
  OFFER_BURST?: string;
  OFFERS_PER_SECOND?: string;
  RELAY_FALLBACK_CAP_BYTES?: string;
  RELAY_THROTTLE_BYTES_PER_S?: string;
};

export const stunOf = (env: Env): string[] => (env.P2P_STUN ? env.P2P_STUN.split(',').map((url) => url.trim()).filter(Boolean) : [...DEFAULT_STUN]);

export const keysOf = (env: Env): SigningKey[] => [
  { kid: env.RELAY_SIGNING_KID ?? '', secret: env.RELAY_SIGNING_SECRET },
  ...(env.RELAY_SIGNING_SECRET_PREVIOUS ? [{ kid: env.RELAY_SIGNING_KID_PREVIOUS ?? '', secret: env.RELAY_SIGNING_SECRET_PREVIOUS }] : [])
];

export const signingKeyOf = (env: Env): string | SigningKey => (env.RELAY_SIGNING_KID ? { kid: env.RELAY_SIGNING_KID, secret: env.RELAY_SIGNING_SECRET } : env.RELAY_SIGNING_SECRET);

export const INTENT_HEADER = 'x-feega-intent';
export const EXP_HEADER = 'x-feega-exp';
export const SID_HEADER = 'x-feega-sid';
export const ASK_HEADER = 'x-feega-ask';
export const AGENT_HEADER = 'x-feega-agent';
export const HOST_SUB_HEADER = 'x-feega-host-sub';
export const VISITOR_EXP_HEADER = 'x-feega-visitor-exp';
export const PERM_HEADER = 'x-feega-perm';
export const CAP_HEADER = 'x-feega-cap';
export const PEOPLE_HEADER = 'x-feega-people';
export const ADMIN_HEADER = 'x-feega-admin';
export const WAIT_HEADER = 'x-feega-wait';
export const WAIT_REPLY_HEADER = 'x-feega-wait-reply';

export enum Intent {
  Host = 'host',
  Visitor = 'visitor',
  Ask = 'ask',
  Close = 'close',
  Admin = 'admin',
  PeerConfig = 'peer-config',
  PeerOffer = 'peer-offer',
  PeerReport = 'peer-report'
}

export { CloseCode } from '../../packages/share-protocol/src/close';
