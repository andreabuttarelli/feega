import { randomBytes } from 'node:crypto';
import { PassThrough, type Writable } from 'node:stream';
import WebSocket from 'ws';
import { ATTACH_VERSION, AttachKind, DEFAULT_LIMITS, Resume, helloOf, negotiate, seqText, type LogLimits } from '../../../../packages/share-protocol/src/attach';
import { viewOf, type ViewState } from '../../../../packages/share-protocol/src/view';
import { FrameType, bytesFrame, decodeFrame, emptyFrame, encodeFrame, jsonFrame, jsonOf, textFrame, textOf, type AgentPresent, type Frame, type ErrorBody, type Point, type Present, type Presence, type ReqHead, type VisitorInfo, type VisitorRole, type WsClose, type WsOpen, CONTROL_STREAM } from '../../../../packages/share-protocol/src/frame';
import { Asker, NO_ANSWER, UNKNOWN_QUESTION, isAskKind, type AskArgs } from '../../../../packages/share-protocol/src/ask';
import { CLOUD_BASE } from '../cloud-api';
import { SHARE_LANE } from '../feega-server';
import { EDITOR_NOT_YET, VISITOR_HEADER, decodeVisitor, isGuest } from '../../../../packages/share-protocol/src/visitor';
import { ToHost, ToView } from '../../messages';
import { authorOf } from '../content/content-role';
import { editGate } from './gate';
import { chatLedger } from './chat-ledger';
import { chatAuthorReader } from '../chats/chat-files';
import { machinePerson } from '../machine-credential';
import { refused } from './verdict';
import { approverOf, Place, Standing, standingOf } from './standing';
import type { HostAnswers } from './host-answers';
import { localHeaders, localRequest } from './local';
import { viewForVisitor } from './view-filter';
import { sharePathAllowed } from './remote-path';
import { Outcome, type PeerEndBody, type PeerOfferBody, type PeerReportBody } from '../../../../packages/share-protocol/src/p2p';
import { peerHost, type HostPeer, type PeerHost } from './p2p/peer-host';
import type { PeerRuntime } from './p2p/runtime';
import { Transport } from './p2p/transport';
import { appMessageAllowed } from './app-socket';
import { phoneMayHear, phoneMaySay } from '../phone/phone-standing';
import type { Elsewhere } from '../phone/elsewhere';
import type { AwayPhone, Reach } from '../peer/away-lines';
import { GROUP_ANSWER, GROUP_CALL, GROUP_REFUSED, vettedCall, type GroupCalls } from '../peer/group-calls';
import { askOf, ShareKind, type InboxAskMessage, type InboxRows } from '../peer/inbox-share';
import { RAIL_MERGE, syncedOf, type SyncedRail } from '../../webview/rail-sync';

import { dirKey } from '../chats/all-chats';
import { PEER_HEADER, PEER_PATH } from '../peer/door';
import { DEVICE_PARAM, PROJECT_PARAM } from './project-ask';
import { PhoneRefusal, type PhoneGate } from './phone-gate';
import { Entry, openDoor, type Door } from './door';
import { CLOSE_POLICY, OWNER_MISSED_CHECKS, OWNER_RECHECK_MS, OwnerKind, OwnerRefusal, OwnerReply, deliveryLedger, grantLedger, type OwnerCheck } from './owner-device';
import { Target, targetOfRequest, targetOfSocket } from './routes';
import { openWire, sealedWire, type SealOptions, type Wire } from './sealed-wire';
import { CONTEXT_HEADER, enroll } from './visitor-registry';
import { attachBook, type Session } from './attach-book';
import { watchSocket } from './socket-watch';
import { Scope, scopeOfView } from './state-scope';

const BACKOFF_FIRST_MS = 500;
const BACKOFF_MAX_MS = 15_000;
const BACKOFF_FACTOR = 2;
const KEEP_ALIVE_MS = 15_000;
const BODY_CHUNK = 64 * 1024;
const NORMAL_CLOSE = 1000;
const GOING_AWAY = 1001;
const ABNORMAL_CLOSE = 1006;
const PROJECT_COOKIE = 'feega_project';
const PROJECT_KEY = /^[0-9a-f]{16}$/;
const PROJECT_TTL_MS = 15_000;
const PROJECT_UNKNOWN = 'that project is not open on this computer';
const EARLY_FRAMES_MAX = 200;

export enum Ended {
  Idle = 'idle',
  Replaced = 'replaced',
  Expired = 'expired',
  Closed = 'closed'
}

const FINAL_CODES: Record<number, Ended> = { 4000: Ended.Idle, 4001: Ended.Replaced, 4002: Ended.Expired };

export enum Leaving {
  EndSession = 'end-session',
  KeepSession = 'keep-session'
}

export type InboxPort = { now: () => InboxRows | null; changed: (listener: () => void) => () => void; take: (ask: InboxAskMessage) => void };

export type ShareClientOptions = {
  door?: Door;
  leaving?: Leaving;
  relayUrl: string;
  hostToken: string;
  ticket?: () => Promise<string | null>;
  ticketLifetimeMs?: number;
  ticketSlackMs?: number;
  editorUrl: string;
  appUrl?: string;
  appNow?: () => string | null;
  projectRoot?: string;
  visitorOrigin: string;
  webUrl?: string;
  hostName?: string;
  onPresence?: (visitors: Present[]) => void;
  onAgents?: (agents: AgentPresent[]) => void;
  onEnded?: (why: Ended) => void;
  answers?: HostAnswers;
  peers?: PeerRuntime;
  onTransport?: (transport: Transport) => void;
  sleep?: (ms: number) => Promise<void>;
  keepAliveMs?: number;
  seal?: SealOptions;
  owner?: OwnerCheck;
  phones?: PhoneGate;
  elsewhere?: Elsewhere;
  reach?: Reach;
  groupCalls?: GroupCalls;
  rail?: (synced: SyncedRail) => void;
  inbox?: InboxPort;
  ownerRecheckMs?: number;
  place?: Place;
  machineOwner?: string;
  attach?: { limits?: LogLimits; now?: () => number };
};

export type ShareClient = { ready: Promise<void>; appUrl: () => string | null; visitors: () => Present[]; kick: (userId: string) => void; setRole: (userId: string, role: VisitorRole) => void; close: () => void };

type Signal = { selection?: string; cursor?: Point; view?: ViewState };

type Stream = { abort: () => void; visitor?: VisitorInfo; body?: Writable; project?: string };

type Lane = { id: string; send: (frame: Frame) => void; waiting: () => number };

type Enrolled = { header: string; promote: () => void; leave: () => void };

type Leg = { local: WebSocket; forward: (payload: string | Buffer) => void; enrolled: Enrolled | null; lane: Lane | null; streamId: number; seat: Seat; held: Session | null; retired: boolean };

type Proving = { grant: string; deviceId: string; challenge: string };

type Seat = { target: Target; visitor: VisitorInfo; forward: (payload: string | Buffer) => void; wire: Wire; owner: boolean; promote: () => void; stopWatch: () => void; leg: Leg; deviceId?: string; proving?: Proving; away?: AwayPhone; project?: string; deviceOnly?: boolean; tellInbox?: () => void };

type OtherEditor = { url: URL; secret: string };

type ProjectChoice = { kind: 'current' } | { kind: 'unknown' } | { kind: 'project'; key: string; editor: OtherEditor };

const DETACHED_PER_USER = 8;
const TAKEN_OVER = 'replaced by a new connection';

const PHONE_PING = 'phone-ping';
const PHONE_PONG = 'phone-pong';
const PHONE_ACK = 'phone-ack';

const RELAY_LANE = 'relay';
const LANE_HOLDS_BYTES = 4 * 1024 * 1024;
const LANE_LOOK_MS = 20;

const keyOf = (lane: Lane, streamId: number) => `${lane.id}:${streamId}`;

const sourceText = (at: unknown) => {
  const source = at as { file?: string; line?: number; col?: number } | null;
  return source?.file ? `${source.file}:${source.line}:${source.col}` : undefined;
};

const pointOf = (at: unknown): Point | undefined => {
  const point = at as Point | null;
  return point && Number.isFinite(point.x) && Number.isFinite(point.y) ? { x: point.x, y: point.y } : undefined;
};

const SIGNALS: Record<string, (at: unknown, known: Signal) => Signal> = {
  [ToHost.Selected]: (at, known) => ({ ...known, selection: sourceText(at) }),
  [ToHost.Cursor]: (at, known) => ({ ...known, cursor: pointOf(at) }),
  [ToHost.View]: (view, known) => ({ ...known, view: viewOf(view) ?? undefined })
};

const kindOf = (text: string): unknown => {
  try {
    return (JSON.parse(text) as { kind?: unknown }).kind;
  } catch {
    return undefined;
  }
};

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

enum Refusal {
  TryLongToken,
  Final
}

const TICKET_REFUSED = Symbol('ticket refused');
const TICKET_LIFETIME_MS = 60_000;
const TICKET_SLACK_MS = 5000;
const TICKET_REFUSALS = new Set([401, 403]);

export function shareClient(options: ShareClientOptions): ShareClient {
  const { relayUrl, hostToken, ticket, ticketLifetimeMs = TICKET_LIFETIME_MS, ticketSlackMs = TICKET_SLACK_MS, editorUrl, visitorOrigin, projectRoot, webUrl = CLOUD_BASE, hostName, onPresence, onAgents, onEnded, answers, peers: runtime, onTransport, sleep = pause, seal, owner, phones, elsewhere, reach, groupCalls: groupCallPort, rail: railPort, inbox: inboxPort, ownerRecheckMs = OWNER_RECHECK_MS, place = Place.Computer, machineOwner, attach: attachOptions, leaving = Leaving.EndSession, door = openDoor, keepAliveMs = KEEP_ALIVE_MS } = options;
  const limits = attachOptions?.limits ?? DEFAULT_LIMITS;
  const book = attachBook({ limits, now: attachOptions?.now ?? Date.now, id: () => randomBytes(16).toString('hex'), perUser: DETACHED_PER_USER });
  const legs = new Map<string, Leg>();
  const editor = new URL(editorUrl);
  let app: URL | null = options.appUrl ? new URL(options.appUrl) : null;
  const gate = editGate();
  const authors = chatAuthorReader(() => projectRoot);
  const chats = chatLedger({ authorOf: (chat) => authors(chat) ?? elsewhere?.authorOf?.(chat), fallbackOwner: machineOwner ?? (place === Place.CloudMachine ? machinePerson(process.env) : undefined) });
  const streams = new Map<string, Stream>();
  const sockets = new Map<string, Seat>();
  const grants = grantLedger();
  const deliveries = deliveryLedger();
  let relay: WebSocket | null = null;
  let present: Present[] = [];
  const peerLanes = new Map<string, Lane>();
  const signals = new Map<string, Signal>();
  let stopped = false;
  let wasOpen = false;

  const send = (frame: Frame) => relay?.readyState === WebSocket.OPEN && relay.send(encodeFrame(frame));
  const relayLane: Lane = { id: RELAY_LANE, send, waiting: () => relay?.bufferedAmount ?? 0 };
  const sendJson = (lane: Lane, streamId: number, type: FrameType, value: unknown) => lane.send(jsonFrame(streamId, type, value));
  const sendError = (lane: Lane, streamId: number, message: string) => sendJson(lane, streamId, FrameType.Error, { message } satisfies ErrorBody);
  const appBase = (): URL | null => {
    const known = app ?? (options.appNow?.() ? new URL(options.appNow() as string) : null);
    app = known;

    return known;
  };
  const baseOf = (target: Target) => (target === Target.Editor ? editor : appBase());

  const NOT_SHARED = 'that file is not part of the shared app';

  const headerValue = (headers: Record<string, string>, name: string): string | null => {
    const found = Object.entries(headers).find(([key]) => key.toLowerCase() === name);

    return found ? found[1] : null;
  };

  const queryValue = (path: string, name: string): string | null => {
    try {
      return new URL(path, 'http://x').searchParams.get(name);
    } catch {
      return null;
    }
  };

  const projectKeyOf = (path: string, headers: Record<string, string>): string | null => {
    const asked = queryValue(path, PROJECT_PARAM);
    if (asked !== null) {
      return asked;
    }
    const cookie = headerValue(headers, 'cookie');
    if (!cookie) {
      return null;
    }
    for (const pair of cookie.split(';')) {
      const at = pair.indexOf('=');
      if (at < 0 || pair.slice(0, at).trim() !== PROJECT_COOKIE) {
        continue;
      }
      try {
        return decodeURIComponent(pair.slice(at + 1).trim());
      } catch {
        return null;
      }
    }

    return null;
  };

  const ownerCache = new Map<string, { at: number; ok: boolean }>();
  const projectEditors = new Map<string, OtherEditor & { at: number }>();
  const waiting = new Map<string, Frame[]>();
  const ownKey = projectRoot ? dirKey(projectRoot) : null;
  const projectApps = new Map<string, URL>();

  const visitorOwner = async (visitor: VisitorInfo): Promise<boolean> => {
    if (!owner || isGuest(visitor.userId)) {
      return false;
    }
    const now = Date.now();
    const known = ownerCache.get(visitor.userId);
    if (known && now - known.at < OWNER_RECHECK_MS) {
      return known.ok;
    }
    const answer = await owner({ userId: visitor.userId }).catch(() => ({ reply: OwnerReply.Refused as const }));
    const ok = answer.reply === OwnerReply.Owner && answer.userId === visitor.userId;
    ownerCache.set(visitor.userId, { at: now, ok });

    return ok;
  };

  const editorOfProject = async (key: string): Promise<OtherEditor | null> => {
    const now = Date.now();
    const known = projectEditors.get(key);
    if (known && now - known.at < PROJECT_TTL_MS) {
      return known;
    }
    if (!reach || reach.present?.() === false) {
      return null;
    }
    const at = await reach.reach(key).catch(() => null);
    if (!at?.url) {
      return null;
    }
    try {
      const editor = { at: now, url: new URL(at.url), secret: at.secret };
      projectEditors.set(key, editor);

      return editor;
    } catch {
      return null;
    }
  };

  const chooseProject = async (visitor: VisitorInfo | null, raw: string | null): Promise<ProjectChoice> => {
    if (raw === null || !visitor) {
      return { kind: 'current' };
    }
    if (!(await visitorOwner(visitor))) {
      return { kind: 'current' };
    }
    if (!PROJECT_KEY.test(raw)) {
      return { kind: 'unknown' };
    }
    if (raw === ownKey) {
      return { kind: 'current' };
    }
    const editor = await editorOfProject(raw);

    return editor ? { kind: 'project', key: raw, editor } : { kind: 'unknown' };
  };

  const baseForProject = (choice: ProjectChoice, target: Target): URL | null => {
    if (choice.kind !== 'project') {
      return baseOf(target);
    }

    return target === Target.Editor ? choice.editor.url : (projectApps.get(choice.key) ?? null);
  };

  const withProjectCookie = (headers: Record<string, string>, choice: ProjectChoice): Record<string, string> => {
    if (choice.kind !== 'project') {
      return headers;
    }
    const cookie = `${PROJECT_COOKIE}=${choice.key}; Path=/; HttpOnly; SameSite=Lax`;
    const existing = headerValue(headers, 'set-cookie');

    return { ...headers, 'set-cookie': existing ? `${existing}\n${cookie}` : cookie };
  };

  async function openRequest(lane: Lane, streamId: number, head: ReqHead) {
    const visitor = decodeVisitor(head.headers[VISITOR_HEADER]);
    if (door(visitor?.userId ?? '') !== Entry.Open) {
      sendError(lane, streamId, EDITOR_NOT_YET);
      return;
    }
    const streamKey = keyOf(lane, streamId);
    const body = new PassThrough();
    let abort: () => void = () => undefined;
    streams.set(streamKey, { abort: () => abort(), visitor: visitor ?? undefined, body });
    const choice = await chooseProject(visitor, projectKeyOf(head.path, head.headers));
    if (!streams.has(streamKey)) {
      return;
    }
    if (choice.kind === 'unknown') {
      streams.delete(streamKey);
      sendError(lane, streamId, PROJECT_UNKNOWN);
      return;
    }
    const target = targetOfRequest(head);
    const base = baseForProject(choice, target);
    if (target === Target.App && !sharePathAllowed(head.path, choice.kind === 'project' ? undefined : projectRoot)) {
      streams.delete(streamKey);
      sendError(lane, streamId, NOT_SHARED);
      return;
    }
    if (!base) {
      streams.delete(streamKey);
      sendError(lane, streamId, 'the app address is not known yet');
      return;
    }
    const headers = localHeaders(head.headers, base, visitorOrigin, target);
    const request = localRequest(
      base,
      head,
      headers,
      {
        head: (status, replyHeaders) => sendJson(lane, streamId, FrameType.ResHead, { status, headers: withProjectCookie(replyHeaders, choice) }),
        body: (bytes) => {
          for (let at = 0; at < bytes.length; at += BODY_CHUNK) {
            lane.send(bytesFrame(streamId, FrameType.ResBody, bytes.subarray(at, at + BODY_CHUNK)));
          }
        },
        room: async () => {
          while (lane.waiting() > LANE_HOLDS_BYTES && streams.has(streamKey)) {
            await pause(LANE_LOOK_MS);
          }
        },
        end: () => streams.delete(streamKey) && lane.send(emptyFrame(streamId, FrameType.ResEnd)),
        fail: (message) => streams.delete(streamKey) && sendError(lane, streamId, message)
      },
      body
    );
    abort = request.abort;
  }

  async function asked(lane: Lane, streamId: number, question: { kind?: unknown; args?: AskArgs; by?: unknown } | null) {
    if (!isAskKind(question?.kind)) {
      sendJson(lane, streamId, FrameType.Answer, { ...NO_ANSWER, error: UNKNOWN_QUESTION });
      return;
    }
    const answer = (await answers?.(question.kind, question.args, question.by === Asker.Host ? Asker.Host : Asker.Other).catch(() => NO_ANSWER)) ?? NO_ANSWER;
    sendJson(lane, streamId, FrameType.Answer, answer);
  }

  const heardByOwner = (text: string): { text: string | null; appUrl?: string } => ({ text: phoneMayHear(kindOf(text)) ? text : null });

  const deliver = ({ lane, streamId, seat }: Leg, line: string) => lane && seat.wire.toVisitor(line, (sealed) => lane.send(textFrame(streamId, sealed)));

  function told(leg: Leg, text: string) {
    const { held } = leg;
    if (!held) {
      deliver(leg, text);
      return;
    }

    const kind = String(kindOf(text));
    if (scopeOfView(kind) === Scope.Live) {
      held.live.set(kind, text);
      deliver(leg, text);
      return;
    }

    deliver(leg, seqText(held.log.append(text), text));
  }

  function viewFromLocal(leg: Leg, data: WebSocket.RawData, isBinary: boolean) {
    const { target, visitor } = leg.seat;
    if (!leg.seat.owner && door(visitor.userId) !== Entry.Open) {
      return;
    }
    if (isBinary) {
      leg.lane?.send(bytesFrame(leg.streamId, FrameType.WsBinary, new Uint8Array(data as Buffer)));
      return;
    }
    const standing = standingOf(visitor, place);
    const seen = leg.seat.owner ? heardByOwner(String(data)) : viewForVisitor(String(data), visitorOrigin, visitor, webUrl, hostName, standing);
    const filtered: { text: string | null; appUrl?: string } = target === Target.Editor ? seen : { text: String(data) };
    if (filtered.appUrl) {
      const next = new URL(filtered.appUrl);
      if (leg.seat.project) {
        projectApps.set(leg.seat.project, next);
      } else {
        app = next;
      }
    }
    let text = elsewhere && provenPhone(leg.seat) && target === Target.Editor ? elsewhere.hears(filtered.text) : filtered.text;
    text !== null && standing === Standing.Owner && target === Target.Editor && (text = chats.hears(visitor.userId, text));
    text !== null && told(leg, text);
  }

  const peerPeople = (): Present[] => {
    const relayed = new Set(present.map((visitor) => visitor.userId));
    return (peers?.visitors() ?? []).filter((visitor) => !relayed.has(visitor.userId));
  };

  const listed = (): Present[] => [...present, ...peerPeople()].map((visitor) => ({ ...visitor, ...signals.get(visitor.userId) }));

  const signalled = () => onPresence?.(listed());

  const followRoles = (announced: Present[]) =>
    announced.forEach(({ userId, role }) => [...sockets.values()].filter((socket) => socket.visitor.userId === userId).forEach((socket) => (socket.visitor.role = role)));

  const presenceOf = (presence: Presence | null) => {
    present = presence?.visitors ?? [];
    followRoles(present);
    forgetGone();
    signalled();
    onAgents?.(presence?.agents ?? []);
  };

  function signal(visitor: VisitorInfo, message: { kind: string; at?: unknown }) {
    const known = signals.get(visitor.userId) ?? {};
    const next = SIGNALS[message.kind](message.at, known);
    signals.set(visitor.userId, next);
    signalled();
  }

  const toVisitor = (lane: Lane, streamId: number, seat: Seat, message: object) => seat.wire.toVisitor(JSON.stringify(message), (reply) => lane.send(textFrame(streamId, reply)));

  const provenPhone = (seat: Seat) => seat.owner && seat.deviceId !== undefined && Boolean(phones?.knows(seat.deviceId));

  const asAway = (seat: Seat): AwayPhone =>
    (seat.away ??= {
      id: seat.deviceId!,
      paired: () => !stopped && !seat.leg.retired && provenPhone(seat),
      hear: (text) => told(seat.leg, text),
      tell: (message) => told(seat.leg, JSON.stringify(message)),
      relist: () => seat.forward(JSON.stringify({ kind: ToHost.AiList }))
    });

  const forget = (seat: Seat) => seat.away && elsewhere?.gone(seat.away);

  const ownerRefusal = (seat: Seat, grant: unknown): OwnerRefusal | null => {
    if (!owner) {
      return OwnerRefusal.NotConfigured;
    }
    if (!seat.wire.sealed()) {
      return OwnerRefusal.NotSealed;
    }

    if (isGuest(seat.visitor.userId)) {
      return OwnerRefusal.Guest;
    }

    return typeof grant === 'string' && grant !== '' ? null : OwnerRefusal.NotTheOwner;
  };

  type SeatRefusal = OwnerRefusal | PhoneRefusal;

  const refuseOwner = (lane: Lane, streamId: number, seat: Seat, reason: SeatRefusal) => toVisitor(lane, streamId, seat, { kind: OwnerKind.Refused, reason });

  async function confirmOwner(seat: Seat, grant: unknown): Promise<SeatRefusal | null> {
    const before = ownerRefusal(seat, grant);
    if (before || !owner) {
      return before ?? OwnerRefusal.NotConfigured;
    }

    const answer = await owner({ grant: grant as string }).catch(() => ({ reply: OwnerReply.Unreachable as const }));
    if (answer.reply !== OwnerReply.Owner || answer.userId !== seat.visitor.userId) {
      return OwnerRefusal.NotTheOwner;
    }

    return answer.grantId && grants.firstUse(answer.grantId) ? null : OwnerRefusal.Replayed;
  }

  function admitOwner(lane: Lane, streamId: number, seat: Seat) {
    seat.owner = true;
    seat.leg.held && (seat.leg.held.ownerSeen = true);
    seat.promote();
    watchOwner(lane, streamId, seat);
    toVisitor(lane, streamId, seat, { kind: OwnerKind.Ready });
  }

  const stillThere = (lane: Lane, streamId: number, seat: Seat) => sockets.get(keyOf(lane, streamId)) === seat;

  async function claimOwner(lane: Lane, streamId: number, seat: Seat, grant: unknown) {
    const refused = await confirmOwner(seat, grant);
    if (refused) {
      return refuseOwner(lane, streamId, seat, refused);
    }

    stillThere(lane, streamId, seat) && admitOwner(lane, streamId, seat);
  }

  function helloOfPhone(lane: Lane, streamId: number, seat: Seat, message: { grant?: unknown; device?: unknown }) {
    if (!phones) {
      return void claimOwner(lane, streamId, seat, message.grant);
    }

    const challenge = typeof message.device === 'string' ? phones.challengeFor(message.device) : null;
    if (typeof message.device !== 'string' || typeof message.grant !== 'string') {
      return refuseOwner(lane, streamId, seat, PhoneRefusal.DeviceRequired);
    }
    if (!challenge) {
      return refuseOwner(lane, streamId, seat, PhoneRefusal.UnknownDevice);
    }

    seat.proving = { grant: message.grant, deviceId: message.device, challenge };
    toVisitor(lane, streamId, seat, { kind: OwnerKind.Challenge, challenge });
  }

  async function proofOfPhone(lane: Lane, streamId: number, seat: Seat, message: { signature?: unknown }) {
    const proving = seat.proving;
    seat.proving = undefined;
    if (!phones || !proving) {
      return;
    }

    const proved = typeof message.signature === 'string' && (await phones.verify(proving.deviceId, proving.challenge, message.signature));
    if (!proved) {
      return refuseOwner(lane, streamId, seat, PhoneRefusal.BadProof);
    }

    const refused = await confirmOwner(seat, proving.grant);
    if (refused) {
      return refuseOwner(lane, streamId, seat, refused);
    }
    if (!stillThere(lane, streamId, seat) || !phones.knows(proving.deviceId)) {
      return;
    }

    seat.deviceId = proving.deviceId;
    admitOwner(lane, streamId, seat);
  }

  async function enrollPhone(lane: Lane, streamId: number, seat: Seat, message: { grant?: unknown; token?: unknown; name?: unknown; publicKey?: unknown }) {
    if (!phones) {
      return refuseOwner(lane, streamId, seat, OwnerRefusal.NotConfigured);
    }

    const refused = await confirmOwner(seat, message.grant);
    if (refused) {
      return refuseOwner(lane, streamId, seat, refused);
    }

    const enrolled = message.token === undefined ? phones.join({ name: message.name, publicKey: message.publicKey }) : phones.enroll({ token: String(message.token), name: message.name, publicKey: message.publicKey });
    if ('refusal' in enrolled) {
      return refuseOwner(lane, streamId, seat, enrolled.refusal);
    }
    if (!stillThere(lane, streamId, seat)) {
      return 'kept' in enrolled && enrolled.kept ? undefined : phones.undo(enrolled.device.id);
    }

    seat.deviceId = enrolled.device.id;
    toVisitor(lane, streamId, seat, { kind: OwnerKind.Enrolled, deviceId: enrolled.device.id });
    admitOwner(lane, streamId, seat);
  }

  function endDevice(deviceId: string) {
    sockets.forEach((seat, key) => {
      if (seat.deviceId !== deviceId || !seat.leg.lane) {
        return;
      }

      forget(seat);
      sendJson(seat.leg.lane, seat.leg.streamId, FrameType.WsClose, { code: CLOSE_POLICY, reason: 'phone removed' } satisfies WsClose);
      release(key);
    });
  }

  function watchOwner(lane: Lane, streamId: number, seat: Seat) {
    let missed = 0;
    const timer = setInterval(async () => {
      const answer = await owner!({ userId: seat.visitor.userId }).catch(() => ({ reply: OwnerReply.Unreachable as const }));
      missed = answer.reply === OwnerReply.Unreachable ? missed + 1 : 0;
      const standing = answer.reply === OwnerReply.Owner && answer.userId === seat.visitor.userId && (!phones || (seat.deviceId !== undefined && phones.knows(seat.deviceId)));
      const lost = answer.reply === OwnerReply.Unreachable ? missed >= OWNER_MISSED_CHECKS : !standing;
      if (seat.owner && lost) {
        sendJson(lane, streamId, FrameType.WsClose, { code: CLOSE_POLICY, reason: 'owner standing ended' } satisfies WsClose);
        release(keyOf(lane, streamId));
      }
    }, ownerRecheckMs);
    seat.stopWatch = () => clearInterval(timer);
  }

  function fromOwner(lane: Lane, streamId: number, seat: Seat, message: { kind?: string; cid?: unknown; [key: string]: unknown }) {
    const { cid, ...editorMessage } = message;
    if (message.kind === PHONE_PING) {
      return toVisitor(lane, streamId, seat, { kind: PHONE_PONG });
    }
    if (message.kind === RAIL_MERGE) {
      const synced = syncedOf(message.synced);
      if (synced) {
        railPort?.(synced);
      }
      return;
    }
    if (message.kind === GROUP_CALL) {
      void answerGroupCall(lane, streamId, seat, message);
      return;
    }
    if (provenPhone(seat) && elsewhere?.says(message, asAway(seat))) {
      return;
    }
    if (!phoneMaySay(message.kind)) {
      return;
    }

    const fresh = typeof cid !== 'string' || deliveries.firstDelivery(seat.visitor.userId, cid);
    fresh && seat.forward(JSON.stringify(editorMessage));
    typeof cid === 'string' && toVisitor(lane, streamId, seat, { kind: PHONE_ACK, cid });
  }

  function inboxHeard(lane: Lane, streamId: number, seat: Seat, message: { kind?: string }) {
    if (!inboxPort || !provenPhone(seat)) {
      return;
    }
    if (message.kind === ShareKind.Watch) {
      seat.tellInbox = () => {
        const rows = inboxPort.now();
        rows && provenPhone(seat) && toVisitor(lane, streamId, seat, rows);
      };
      seat.tellInbox();
      return;
    }
    const ask = askOf(message);
    ask && inboxPort.now() && inboxPort.take(ask);
  }

  const refuseGroupCall = (lane: Lane, streamId: number, seat: Seat, cid: unknown) =>
    toVisitor(lane, streamId, seat, { kind: GROUP_REFUSED, of: GROUP_CALL, ...(typeof cid === 'string' && { cid }) });

  async function answerGroupCall(lane: Lane, streamId: number, seat: Seat, message: { kind?: unknown; cid?: unknown; call?: unknown; body?: unknown; [field: string]: unknown }) {
    const call = vettedCall(message);
    if (!call || !groupCallPort) {
      refuseGroupCall(lane, streamId, seat, message.cid);
      return;
    }
    const body = await groupCallPort.answer(call.call, call.body, call.cid).catch(() => null);
    if (!stillThere(lane, streamId, seat)) {
      return;
    }
    toVisitor(lane, streamId, seat, { kind: GROUP_ANSWER, cid: call.cid, body });
  }

  function guarded(lane: Lane, seat: Seat, streamId: number, text: string) {
    const { visitor, wire, forward } = seat;
    let message: { kind?: string; at?: unknown };
    try {
      message = JSON.parse(text) ?? {};
    } catch {
      return;
    }
    if (message.kind === AttachKind.Hello && door(visitor.userId) === Entry.Open) {
      attached(lane, streamId, seat, message);
      return;
    }
    if (message.kind === OwnerKind.Hello) {
      seat.owner || helloOfPhone(lane, streamId, seat, message as { grant?: unknown; device?: unknown });
      return;
    }
    if (message.kind === OwnerKind.Proof) {
      seat.owner || void proofOfPhone(lane, streamId, seat, message as { signature?: unknown });
      return;
    }
    if (message.kind === OwnerKind.Enroll) {
      seat.owner || void enrollPhone(lane, streamId, seat, message as { grant?: unknown; token?: unknown; name?: unknown; publicKey?: unknown });
      return;
    }
    if (message.kind === GROUP_CALL && !seat.owner) {
      refuseGroupCall(lane, streamId, seat, (message as { cid?: unknown }).cid);
      return;
    }
    if (message.kind === ShareKind.Watch || message.kind === ShareKind.Ask) {
      inboxHeard(lane, streamId, seat, message);
      return;
    }
    if (message.kind === RAIL_MERGE && !seat.owner) {
      return;
    }
    if (seat.owner) {
      return fromOwner(lane, streamId, seat, message);
    }
    if (seat.deviceOnly) {
      return;
    }
    if (door(visitor.userId) !== Entry.Open) {
      return;
    }
    const standing = standingOf(visitor, place);
    let verdict = gate.check(visitor, message, standing);
    if (verdict.ok && standing === Standing.Owner && !chats.mayWrite(visitor.userId, message)) {
      verdict = refused('only the author can change this chat');
    }
    if (verdict.ok && message.kind && Object.hasOwn(SIGNALS, message.kind)) {
      signal(visitor, message as { kind: string; at?: unknown });
      return;
    }
    if (verdict.ok) {
      const by = authorOf(visitor, approverOf(standing));
      forward(JSON.stringify({ ...message, by }));
      return;
    }
    verdict.quiet || wire.toVisitor(JSON.stringify({ kind: ToView.Edited, ok: false, reason: verdict.reason }), (reply) => lane.send(textFrame(streamId, reply)));
  }

  function openSocket(lane: Lane, streamId: number, open: WsOpen) {
    const target = targetOfSocket(open.path);
    const visitor = decodeVisitor(open.headers[VISITOR_HEADER]);
    if (!visitor) {
      sendJson(lane, streamId, FrameType.WsClose, { code: GOING_AWAY, reason: 'unavailable' } satisfies WsClose);
      return;
    }
    const entry = door(visitor.userId);
    if (entry === Entry.Closed || (entry === Entry.Proof && target !== Target.Editor)) {
      sendJson(lane, streamId, FrameType.WsClose, { code: GOING_AWAY, reason: EDITOR_NOT_YET } satisfies WsClose);
      return;
    }
    const asked = projectKeyOf(open.path, open.headers);
    if (asked === null) {
      seatSocket(lane, streamId, open, visitor, { kind: 'current' });
      return;
    }
    const key = keyOf(lane, streamId);
    const early: Frame[] = [];
    waiting.set(key, early);
    void chooseProject(visitor, asked).then((choice) => {
      if (waiting.get(key) !== early) {
        return;
      }
      waiting.delete(key);
      seatSocket(lane, streamId, open, visitor, choice);
      early.forEach((frame) => onFrame(lane, frame));
    });
  }

  function seatSocket(lane: Lane, streamId: number, open: WsOpen, visitor: VisitorInfo, choice: ProjectChoice) {
    const target = targetOfSocket(open.path);
    if (choice.kind === 'unknown') {
      sendJson(lane, streamId, FrameType.WsClose, { code: GOING_AWAY, reason: PROJECT_UNKNOWN } satisfies WsClose);
      return;
    }
    const base = baseForProject(choice, target);
    if (!base) {
      sendJson(lane, streamId, FrameType.WsClose, { code: GOING_AWAY, reason: 'unavailable' } satisfies WsClose);
      return;
    }
    const peerSecret = choice.kind === 'project' && target === Target.Editor && queryValue(open.path, DEVICE_PARAM) !== null ? choice.editor.secret : null;
    if (peerSecret === '') {
      sendJson(lane, streamId, FrameType.WsClose, { code: GOING_AWAY, reason: PROJECT_UNKNOWN } satisfies WsClose);
      return;
    }
    const enrolled = target === Target.Editor ? enroll(visitor) : null;
    if (target === Target.App && !sharePathAllowed(open.path, choice.kind === 'project' ? undefined : projectRoot)) {
      sendJson(lane, streamId, FrameType.WsClose, { code: GOING_AWAY, reason: NOT_SHARED } satisfies WsClose);
      return;
    }
    const marked = target === Target.App ? { [SHARE_LANE]: '1' } : {};
    const local =
      peerSecret === null
        ? new WebSocket(`ws://${base.host}${open.path}`, open.protocols, { headers: { origin: base.origin, ...marked, ...(enrolled && { [CONTEXT_HEADER]: enrolled.header }) } })
        : new WebSocket(`ws://${base.host}${PEER_PATH}`, { headers: { [PEER_HEADER]: peerSecret } });
    const queued: (string | Buffer)[] = [];
    const forward = (payload: string | Buffer) => (local.readyState === WebSocket.OPEN ? local.send(payload) : queued.push(payload));
    local.on('open', () => queued.splice(0).forEach((payload) => local.send(payload)));
    const wire = target === Target.Editor && seal ? sealedWire(seal) : openWire;
    const key = keyOf(lane, streamId);
    const leg: Leg = { local, forward, enrolled, lane, streamId, seat: null as unknown as Seat, held: null, retired: false };
    leg.seat = { target, visitor, forward, wire, owner: false, promote: () => enrolled?.promote(), stopWatch: () => undefined, leg, project: choice.kind === 'project' ? choice.key : undefined, deviceOnly: peerSecret !== null };
    local.on('message', (data, isBinary) => viewFromLocal(leg, data, isBinary));
    local.on('close', (code) => lost(leg, code));
    local.on('error', () => local.terminate());
    streams.set(key, { abort: () => leave(leg), visitor });
    sockets.set(key, leg.seat);
  }

  function lost(leg: Leg, code: number) {
    if (leg.retired) {
      return;
    }

    const { seat, lane, streamId } = leg;
    seat.stopWatch();
    forget(seat);
    leg.enrolled?.leave();
    if (leg.held) {
      leg.held.expire && clearTimeout(leg.held.expire);
      book.forget(leg.held);
      legs.delete(leg.held.session);
    }

    if (lane) {
      const key = keyOf(lane, streamId);
      const live = streams.delete(key);
      sockets.delete(key);
      live && sendJson(lane, streamId, FrameType.WsClose, { code: code === 1005 ? NORMAL_CLOSE : code, reason: '' } satisfies WsClose);
    }
    releaseIfGone(seat.visitor);
  }

  function leave(leg: Leg) {
    if (!leg.held || leg.held.ownerSeen) {
      leg.local.terminate();
      return;
    }

    const { held, seat } = leg;
    seat.stopWatch();
    leg.lane = null;
    held.expire = setTimeout(() => leg.local.terminate(), limits.windowMs);
    releaseIfGone(seat.visitor);
  }

  function discard(leg: Leg) {
    leg.retired = true;
    forget(leg.seat);
    leg.held?.expire && clearTimeout(leg.held.expire);
    leg.enrolled?.leave();
    leg.local.terminate();
  }

  function evict(leg: Leg, reason: string) {
    if (leg.lane) {
      const key = keyOf(leg.lane, leg.streamId);
      streams.delete(key);
      sockets.delete(key);
      sendJson(leg.lane, leg.streamId, FrameType.WsClose, { code: GOING_AWAY, reason } satisfies WsClose);
    }

    discard(leg);
    releaseIfGone(leg.seat.visitor);
  }

  function take(plan: { session: Session }, seat: Seat, lane: Lane, streamId: number): Leg | null {
    const old = legs.get(plan.session.session);
    if (!old) {
      return null;
    }

    old.held?.expire && clearTimeout(old.held.expire);
    if (old.lane) {
      const staleKey = keyOf(old.lane, old.streamId);
      streams.delete(staleKey);
      sockets.delete(staleKey);
      sendJson(old.lane, old.streamId, FrameType.WsClose, { code: GOING_AWAY, reason: TAKEN_OVER } satisfies WsClose);
    }

    discard(seat.leg);
    Object.assign(old, { lane, streamId, seat });
    Object.assign(seat, { leg: old, forward: old.forward, promote: () => old.enrolled?.promote() });
    streams.set(keyOf(lane, streamId), { abort: () => leave(old), visitor: seat.visitor });

    return old;
  }

  function attached(lane: Lane, streamId: number, seat: Seat, message: object) {
    const hello = helloOf(message);
    if (!hello || seat.leg.held) {
      return;
    }

    const agreed = negotiate(hello.version, ATTACH_VERSION);
    if (!agreed.ok) {
      toVisitor(lane, streamId, seat, { kind: AttachKind.Refused, reason: agreed.refusal, version: ATTACH_VERSION });
      return;
    }

    const plan = book.attach(seat.visitor.userId, hello);
    seat.owner && (plan.session.ownerSeen = true);
    plan.dropped.forEach((session) => {
      const gone = legs.get(session.session);
      legs.delete(session.session);
      gone && evict(gone, TAKEN_OVER);
    });

    const taken = plan.mode === Resume.Events ? take(plan, seat, lane, streamId) : null;
    const leg = taken ?? seat.leg;
    leg.held = plan.session;
    legs.set(plan.session.session, leg);
    toVisitor(lane, streamId, seat, { kind: AttachKind.Ready, version: agreed.version, session: plan.session.session, mode: taken ? Resume.Events : plan.mode === Resume.Events ? Resume.Snapshot : plan.mode, seq: plan.session.log.head() });
    taken && plan.events.forEach(({ seq, text }) => deliver(taken, seqText(seq, text)));
    taken && plan.session.live.forEach((text) => deliver(taken, text));
  }

  function releaseIfGone(visitor: VisitorInfo) {
    const stays = [...streams.values()].some((stream) => stream.visitor?.userId === visitor.userId);
    stays || gate.release(visitor.userId);
  }

  function fromVisitor(lane: Lane, frame: Frame) {
    const socket = sockets.get(keyOf(lane, frame.streamId));
    if (!socket) {
      return;
    }
    if (frame.type === FrameType.WsBinary) {
      return;
    }
    const text = textOf(frame.payload) ?? '';
    if (socket.target === Target.Editor) {
      const reply = (line: string) => lane.send(textFrame(frame.streamId, line));
      void socket.wire.fromVisitor(text, reply, (plain) => guarded(lane, socket, frame.streamId, plain));
      return;
    }
    if (appMessageAllowed(text)) {
      socket.forward(text);
    }
  }

  function onFrame(lane: Lane, frame: Frame) {
    const key = keyOf(lane, frame.streamId);
    const early = waiting.get(key);
    if (early && (frame.type === FrameType.WsText || frame.type === FrameType.WsBinary)) {
      early.length < EARLY_FRAMES_MAX && early.push(frame);
      return;
    }
    if (early && (frame.type === FrameType.WsClose || frame.type === FrameType.Error)) {
      waiting.delete(key);
      return;
    }
    const stream = streams.get(key);
    const handlers: Partial<Record<FrameType, () => void>> = {
      [FrameType.ReqHead]: () => void openRequest(lane, frame.streamId, jsonOf<ReqHead>(frame)!),
      [FrameType.ReqBody]: () => stream?.body?.write(frame.payload),
      [FrameType.ReqEnd]: () => stream?.body?.end(),
      [FrameType.WsOpen]: () => openSocket(lane, frame.streamId, jsonOf<WsOpen>(frame)!),
      [FrameType.WsText]: () => fromVisitor(lane, frame),
      [FrameType.WsBinary]: () => fromVisitor(lane, frame),
      [FrameType.WsClose]: () => release(keyOf(lane, frame.streamId)),
      [FrameType.Error]: () => release(keyOf(lane, frame.streamId)),
      [FrameType.Ask]: () => void asked(lane, frame.streamId, jsonOf<{ kind?: unknown; args?: AskArgs; by?: unknown }>(frame)),
      [FrameType.Presence]: () => presenceOf(jsonOf<Presence>(frame)),
      [FrameType.PeerOffer]: () => lane === relayLane && void offered(jsonOf<PeerOfferBody>(frame)),
      [FrameType.PeerEnd]: () => lane === relayLane && peers?.end(jsonOf<PeerEndBody>(frame)?.peerId, jsonOf<PeerEndBody>(frame)?.reason ?? 'closed'),
      [FrameType.PeerReport]: () => lane === relayLane && reported(jsonOf<PeerReportBody>(frame))
    };
    handlers[frame.type]?.();
  }

  function forgetGone() {
    const here = new Set([...present, ...peerPeople()].map((visitor) => visitor.userId));
    [...signals.keys()].filter((userId) => !here.has(userId)).forEach((userId) => signals.delete(userId));
  }

  const peerTold = (end: PeerEndBody) => sendJson(relayLane, 0, FrameType.PeerEnd, end);

  function peerJoined(peer: HostPeer) {
    peerLanes.set(peer.id, { id: `peer:${peer.id}`, send: peer.send, waiting: peer.waiting });
    onTransport?.(Transport.P2p);
    signalled();
  }

  function peerLeft(peer: HostPeer) {
    const lane = peerLanes.get(peer.id);
    peerLanes.delete(peer.id);
    [...waiting.keys()].filter((key) => key.startsWith(`${lane?.id}:`)).forEach((key) => waiting.delete(key));
    [...streams.keys()].filter((key) => key.startsWith(`${lane?.id}:`)).forEach(release);
    releaseIfGone(peer.visitor);
    forgetGone();
    signalled();
  }

  const peers: PeerHost | null = runtime ? peerHost({ runtime, onJoin: peerJoined, onLeave: peerLeft, onFrame: (peer, frame) => onFrame(peerLanes.get(peer.id)!, frame), tell: peerTold }) : null;

  async function offered(body: PeerOfferBody | null) {
    if (!body) {
      return;
    }
    const answer = peers ? await peers.offer(body) : { peerId: body.peerId, reason: 'unsupported' };
    sendJson(relayLane, 0, FrameType.PeerAnswer, answer);
  }

  function reported(report: PeerReportBody | null) {
    report?.outcome === Outcome.Fallback && onTransport?.(Transport.Fallback);
  }

  function release(key: string) {
    const stream = streams.get(key);
    sockets.get(key)?.stopWatch();
    streams.delete(key);
    sockets.delete(key);
    stream?.abort();
  }

  const dropStreams = () => [...streams.keys()].forEach(release);
  const stopWatchingPhones = phones?.onRemoved(endDevice);
  const stopWatchingInbox = inboxPort?.changed(() => sockets.forEach((seat) => seat.tellInbox?.()));

  let settled = (_value: void | PromiseLike<void>): void => undefined;
  let failed = (_reason: Error): void => undefined;
  const ready = new Promise<void>((resolve, reject) => ((settled = resolve), (failed = reject)));
  ready.catch(() => undefined);

  async function run() {
    let delay = BACKOFF_FIRST_MS;
    while (!stopped) {
      const wasOnTickets = !longTokenOnly;
      const code = await connectOnce();
      peers?.closeAll('relay lost');
      dropStreams();
      const ended = code === null ? undefined : FINAL_CODES[code];
      if (ended || stopped) {
        stopped = true;
        present = [];
        signals.clear();
        signalled();
        onEnded?.(ended ?? Ended.Closed);
        return;
      }
      if (wasOnTickets && longTokenOnly) {
        continue;
      }
      await sleep(delay);
      delay = Math.min(delay * BACKOFF_FACTOR, BACKOFF_MAX_MS);
    }
  }

  let longTokenOnly = false;

  async function connectOnce(): Promise<number | null> {
    const issued = longTokenOnly ? null : ((await ticket?.().catch(() => null)) ?? null);
    const started = Date.now();
    const first = await connectWith(issued ?? hostToken, issued === null ? Refusal.Final : Refusal.TryLongToken);
    const code = first === TICKET_REFUSED ? await connectWith(hostToken, Refusal.Final) : first;
    if (issued !== null && first !== TICKET_REFUSED && Math.abs(Date.now() - started - ticketLifetimeMs) <= ticketSlackMs) {
      longTokenOnly = true;
    }

    return code === TICKET_REFUSED ? null : code;
  }

  function connectWith(token: string, onRefused: Refusal): Promise<number | null | typeof TICKET_REFUSED> {
    return new Promise((resolve) => {
      const socket = new WebSocket(relayUrl, { headers: { authorization: `Bearer ${token}` } });
      relay = socket;
      socket.on('open', () => ((wasOpen = true), peers && send(emptyFrame(CONTROL_STREAM, FrameType.PeerCaps)), settled()));
      socket.on('message', (data: Buffer, isBinary) => {
        const frame = isBinary ? decodeFrame(new Uint8Array(data)) : null;
        frame && onFrame(relayLane, frame);
      });
      socket.on('unexpected-response', (_request, response) => {
        if (onRefused === Refusal.TryLongToken && TICKET_REFUSALS.has(response.statusCode ?? 0)) {
          resolve(TICKET_REFUSED);
          return;
        }
        failed(new Error(`the relay refused the connection (${response.statusCode})`));
        stopped = true;
        resolve(null);
      });
      const broke = (error: Error) => {
        wasOpen || failed(error);
        wasOpen || (stopped = true);
      };
      socket.on('error', broke);
      socket.on('close', (code) => resolve(code));
      watchSocket(socket, keepAliveMs, () => {
        broke(new Error('the relay did not answer'));
        resolve(ABNORMAL_CLOSE);
      });
    });
  }

  void run();

  return {
    ready,
    appUrl: () => appBase()?.toString() ?? null,
    visitors: listed,
    kick: (userId) => (peers?.kick(userId), void send(jsonFrame(CONTROL_STREAM, FrameType.Kick, { userId }))),
    setRole: (userId, role) => {
      [...sockets.values()].filter((socket) => socket.visitor.userId === userId).forEach((socket) => (socket.visitor.role = role));
      peers?.setRole(userId, role);
      send(jsonFrame(CONTROL_STREAM, FrameType.Role, { userId, role }));
    },
    close: () => {
      stopped = true;
      stopWatchingPhones?.();
      stopWatchingInbox?.();
      peers?.closeAll('session closed');
      leaving === Leaving.EndSession && send(emptyFrame(CONTROL_STREAM, FrameType.Close));
      relay?.close(NORMAL_CLOSE);
      dropStreams();
      [...legs.values()].forEach(discard);
      legs.clear();
    }
  };
}
