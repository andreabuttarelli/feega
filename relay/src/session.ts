import { DurableObject } from 'cloudflare:workers';
import { CONTROL_STREAM, FrameType, MAX_STREAM_ID, bytesFrame, decodeFrame, emptyFrame, encodeFrame, jsonFrame, jsonOf, textFrame, textOf, type AgentPresent, type ErrorBody, type Frame, type Kick, type Present, type Roled, type ReqHead, type ResHead, type WsClose } from '../../packages/share-protocol/src/frame';
import { AGENT_PRESENT_MS, AGENT_RULES, Asker, UNKNOWN_QUESTION, answeredOf, isAskKind, questionOf, type Answered } from '../../packages/share-protocol/src/ask';
import { EDITOR_SOCKET_PATH, VISITOR_HEADER, decodeVisitor, isGuest, withVisitor } from '../../packages/share-protocol/src/visitor';
import type { VisitorInfo, VisitorRole } from '../../packages/share-protocol/src/frame';
import { AGENT_HEADER, ASK_HEADER, CloseCode, EXP_HEADER, HOST_SUB_HEADER, INTENT_HEADER, Intent, SID_HEADER, type Env } from './env';
import { reserveToken, takeToken, type Bucket } from './bucket';
import { guestAdmittable } from './guest-rate';
import { refusalOf } from './guards';
import { Deadline, MAX_BODY_BYTES, MAX_GUESTS, MAX_MESSAGE_BYTES, MAX_OPEN_ASKS, MAX_OPEN_REQUESTS, MAX_QUEUED_PER_VISITOR, MAX_QUEUED_REQUESTS, MAX_RESPONSE_BYTES, MAX_VISITORS, MEMBER_REQUESTS_PER_SECOND, MEMBER_REQUEST_BURST, MESSAGES_PER_SECOND, MESSAGE_BURST, QUEUE_TIMEOUT_MS, REQUESTS_PER_SECOND, REQUEST_BURST, deadlineOf } from './limits';
import { forwardHeaders, isPageVisit, isUpgrade, offlineUrl, snapshotUrl } from './routing';
import { WaitQueue } from './queue';
import { Wanted, failure, pendingResponse, type Pending } from './streams';

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_GONE = 410;
const HTTP_OK = 200;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_TOO_MANY = 429;
const RESPONSE_TOO_LARGE = 'the response is too large to share';
const WS_POLICY = 1008;
const WS_TOO_BIG = 1009;
const HTTP_FOUND = 302;
const VISITOR_ROLES: readonly string[] = ['editor', 'viewer'] satisfies VisitorRole[];
const GUEST_ROLE: VisitorRole = 'viewer';
const HTTP_UNAVAILABLE = 503;
const HTTP_CLIENT_CLOSED = 499;
const HTTP_GATEWAY_TIMEOUT = 504;
const WS_OPEN_STATE = 1;
const WS_SWITCHING = 101;
const STREAM_BLOCK = 1_000_000;
const BODY_CHUNK = 64 * 1024;
const HEAD_TIMEOUT_MS = 30_000;
const VALID_CLOSE = (code: number) => code === 1000 || (code >= 1001 && code <= 1003) || (code >= 1007 && code <= 1014) || (code >= 3000 && code <= 4999);

enum Tag {
  Host = 'host',
  Visitor = 'visitor'
}

enum Key {
  Exp = 'expMs',
  Empty = 'emptySince',
  Kicked = 'kicked',
  Roles = 'roles',
  Closed = 'closed',
  NoGuests = 'noGuests',
  Block = 'streamBlock',
  HostSub = 'hostSub'
}

type Attachment = { host: true; replaced?: true } | { host: false; streamId: number; visitor: VisitorInfo; editor: boolean };

const streamTag = (id: number) => `s:${id}`;
const userTag = (id: string) => `u:${id}`;
const safeCode = (code: number) => (VALID_CLOSE(code) ? code : CloseCode.Normal);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const isOpen = (socket: WebSocket) => socket.readyState === WS_OPEN_STATE;

export class Session extends DurableObject<Env> {
  private pending = new Map<number, Pending>();
  private waiting = new WaitQueue(MAX_QUEUED_REQUESTS, MAX_QUEUED_PER_VISITOR);
  private asking = new Map<number, (answer: Answered | null) => void>();
  private agents = new Map<string, { name: string; until: number }>();
  private buckets = new Map<string, Bucket>();
  private requestBuckets = new Map<string, Bucket>();
  private sent = new Map<number, number>();
  private guestsSeen = new Map<string, number>();
  private next = 1;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const block = (await ctx.storage.get<number>(Key.Block)) ?? 0;
      await ctx.storage.put(Key.Block, block + 1);
      this.next = ((block * STREAM_BLOCK) % MAX_STREAM_ID) + 1;
    });
  }

  async fetch(request: Request): Promise<Response> {
    const intents: Record<Intent, () => Promise<Response>> = {
      [Intent.Host]: () => this.acceptHost(request),
      [Intent.Ask]: () => this.askHost(request),
      [Intent.Visitor]: () => this.admitVisitor(request),
      [Intent.Close]: () => this.closeNow()
    };
    return intents[(request.headers.get(INTENT_HEADER) as Intent) ?? Intent.Visitor]?.() ?? this.admitVisitor(request);
  }

  private async closeNow(): Promise<Response> {
    await this.close();
    return new Response(null, { status: HTTP_OK });
  }

  private async askHost(request: Request): Promise<Response> {
    const kind = request.headers.get(ASK_HEADER);
    if (!isAskKind(kind)) {
      return failure(HTTP_BAD_REQUEST, UNKNOWN_QUESTION);
    }
    const question = questionOf(kind, await request.json().catch(() => null));
    if (!question.ok) {
      return failure(HTTP_BAD_REQUEST, 'the question is incomplete or names a path outside the project');
    }
    if (!this.hostSocket()) {
      return failure(HTTP_UNAVAILABLE, 'the host is offline');
    }
    if (this.asking.size >= MAX_OPEN_ASKS) {
      return failure(HTTP_TOO_MANY, 'too many questions are waiting for the host');
    }
    this.markAgent(request.headers.get(AGENT_HEADER));
    const streamId = this.next++;
    const answered = new Promise<Answered | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), this.scaled(AGENT_RULES[kind].timeoutMs));
      this.asking.set(streamId, (answer) => (clearTimeout(timer), resolve(answer)));
    });
    const by = await this.askerOf(request.headers.get(AGENT_HEADER));
    this.sendToHost(jsonFrame(streamId, FrameType.Ask, { kind, args: question.args, by }));
    const answer = await answered;
    const waiting = this.asking.delete(streamId);
    if (answer) {
      return Response.json(answer);
    }
    return waiting ? failure(HTTP_GATEWAY_TIMEOUT, 'the host did not answer') : failure(HTTP_UNAVAILABLE, 'the host left');
  }

  private scaled(ms: number): number {
    return ms * Number(this.env.ASK_TIMEOUT_SCALE ?? 1);
  }

  private async askerOf(header: string | null): Promise<Asker> {
    const agent = header ? (JSON.parse(header) as AgentPresent) : null;
    const hostSub = await this.ctx.storage.get<string>(Key.HostSub);

    return agent && hostSub && agent.userId === hostSub ? Asker.Host : Asker.Other;
  }

  private markAgent(header: string | null) {
    const agent = header ? (JSON.parse(header) as AgentPresent) : null;
    if (!agent) {
      return;
    }
    const lasts = Number(this.env.AGENT_PRESENT_MS ?? AGENT_PRESENT_MS);
    this.agents.set(agent.userId, { name: agent.name, until: Date.now() + lasts });
    this.announce();
    setTimeout(() => this.announce(), lasts + 1);
  }

  private agentsPresent(): AgentPresent[] {
    const now = Date.now();
    const live = [...this.agents].filter(([, agent]) => agent.until > now);
    this.agents = new Map(live);

    return live.map(([userId, { name }]) => ({ userId, name }));
  }

  private answered(frame: Frame) {
    this.asking.get(frame.streamId)?.(answeredOf(jsonOf(frame)));
    this.asking.delete(frame.streamId);
  }

  private dropAsks() {
    [...this.asking.values()].forEach((resolve) => resolve(null));
    this.asking.clear();
  }

  private hostSocket(except?: WebSocket): WebSocket | null {
    return this.ctx.getWebSockets(Tag.Host).find((socket) => socket !== except && isOpen(socket)) ?? null;
  }

  private visitorSockets(leaving: WebSocket[] = []): WebSocket[] {
    return this.ctx.getWebSockets(Tag.Visitor).filter((socket) => !leaving.includes(socket) && isOpen(socket));
  }

  private present(leaving: WebSocket[] = []): Present[] {
    const byUser = new Map<string, Present>();
    for (const socket of this.visitorSockets(leaving)) {
      const attachment = socket.deserializeAttachment() as Attachment;
      if (!attachment.host) {
        byUser.set(attachment.visitor.userId, { ...attachment.visitor });
      }
    }
    return [...byUser.values()];
  }

  private sendToHost(frame: Frame) {
    this.hostSocket()?.send(encodeFrame(frame));
  }

  private announce(leaving: WebSocket[] = []) {
    this.sendToHost(jsonFrame(CONTROL_STREAM, FrameType.Presence, { visitors: this.present(leaving), agents: this.agentsPresent() }));
  }

  private async schedule() {
    const expMs = await this.ctx.storage.get<number>(Key.Exp);
    if (expMs === undefined) {
      return;
    }
    const emptySince = (await this.ctx.storage.get<number>(Key.Empty)) ?? null;
    await this.ctx.storage.setAlarm(deadlineOf({ expMs, emptySince }).at);
  }

  private async markPresence(someone: boolean) {
    someone ? await this.ctx.storage.delete(Key.Empty) : await this.ctx.storage.put(Key.Empty, Date.now());
    await this.schedule();
  }

  private async isClosed(): Promise<boolean> {
    return (await this.ctx.storage.get<boolean>(Key.Closed)) === true;
  }

  private async acceptHost(request: Request): Promise<Response> {
    if (await this.isClosed()) {
      return failure(HTTP_GONE, 'this session is closed');
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const previous = this.hostSocket();
    this.ctx.acceptWebSocket(server, [Tag.Host]);
    server.serializeAttachment({ host: true } satisfies Attachment);
    await this.ctx.storage.put(Key.Exp, Number(request.headers.get(EXP_HEADER)));
    await this.ctx.storage.put(Key.HostSub, request.headers.get(HOST_SUB_HEADER) ?? '');
    previous?.serializeAttachment({ host: true, replaced: true } satisfies Attachment);
    previous?.close(CloseCode.Replaced, 'replaced by a newer host connection');
    await this.markPresence(this.visitorSockets().length > 0);
    this.announce();
    return new Response(null, { status: WS_SWITCHING, webSocket: client });
  }

  private async isKicked(userId: string): Promise<boolean> {
    return ((await this.ctx.storage.get<string[]>(Key.Kicked)) ?? []).includes(userId);
  }

  private async roleOf(visitor: VisitorInfo): Promise<VisitorInfo> {
    if (isGuest(visitor.userId)) {
      return { ...visitor, role: GUEST_ROLE };
    }
    const roles = (await this.ctx.storage.get<Record<string, VisitorRole>>(Key.Roles)) ?? {};
    return { ...visitor, role: roles[visitor.userId] ?? visitor.role };
  }

  private async admitVisitor(request: Request): Promise<Response> {
    const decoded = decodeVisitor(request.headers.get(VISITOR_HEADER));
    if (!decoded) {
      return failure(HTTP_BAD_REQUEST, 'visitor missing');
    }
    if (await this.isClosed()) {
      return isUpgrade(request) ? failure(HTTP_GONE, 'the session ended') : Response.redirect(snapshotUrl(this.env.WEB_ORIGIN, request.headers.get(SID_HEADER) ?? ''), HTTP_FOUND);
    }
    const visitor = await this.roleOf(decoded);
    if (await this.isKicked(visitor.userId)) {
      return failure(HTTP_FORBIDDEN, 'removed from this session');
    }
    if (!isUpgrade(request)) {
      const wait = this.requestWait(visitor.userId);
      if (wait === null) {
        return failure(HTTP_TOO_MANY, 'too many requests, slow down');
      }
      wait > 0 && (await pause(wait));
    }
    const refusal = refusalOf(request.method, new URL(request.url), visitor.role);
    if (refusal) {
      return failure(refusal.status, refusal.message);
    }
    if (isGuest(visitor.userId) && (await this.ctx.storage.get<boolean>(Key.NoGuests)) === true) {
      return failure(HTTP_FORBIDDEN, 'the host closed this session to guests');
    }
    if (isGuest(visitor.userId) && !guestAdmittable(this.guestsSeen, visitor.userId, Date.now())) {
      return failure(HTTP_TOO_MANY, 'too many guests are joining, try again in a minute');
    }
    const host = this.hostSocket();
    if (!host) {
      return isPageVisit(request.headers) ? Response.redirect(offlineUrl(this.env.WEB_ORIGIN, request.headers.get(SID_HEADER) ?? ''), HTTP_FOUND) : failure(HTTP_UNAVAILABLE, 'the host is offline');
    }
    const here = this.present();
    const full = here.length >= MAX_VISITORS || (isGuest(visitor.userId) && here.filter((p) => isGuest(p.userId)).length >= MAX_GUESTS);
    if (full && !here.some((p) => p.userId === visitor.userId)) {
      return failure(HTTP_UNAVAILABLE, 'this session is full');
    }
    const headers = withVisitor(forwardHeaders(request.headers), visitor);
    return isUpgrade(request) ? this.openSocket(request, visitor, headers) : this.proxy(request, headers, visitor.userId);
  }

  private async openSocket(request: Request, visitor: VisitorInfo, headers: Record<string, string>): Promise<Response> {
    const streamId = this.next++;
    const url = new URL(request.url);
    const protocols = (request.headers.get('sec-websocket-protocol') ?? '').split(',').map((p) => p.trim()).filter(Boolean);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [Tag.Visitor, streamTag(streamId), userTag(visitor.userId)]);
    server.serializeAttachment({ host: false, streamId, visitor, editor: url.pathname === EDITOR_SOCKET_PATH } satisfies Attachment);
    this.sendToHost(jsonFrame(streamId, FrameType.WsOpen, { path: url.pathname + url.search, headers, protocols }));
    await this.markPresence(true);
    this.announce();
    const reply = protocols.length > 0 ? { 'sec-websocket-protocol': protocols[0] } : undefined;
    return new Response(null, { status: WS_SWITCHING, webSocket: client, headers: reply });
  }

  private proxy(request: Request, headers: Record<string, string>, userId: string): Promise<Response> {
    if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) {
      return Promise.resolve(failure(HTTP_PAYLOAD_TOO_LARGE, 'the request body is too large'));
    }
    if (request.signal.aborted) {
      return Promise.resolve(failure(HTTP_CLIENT_CLOSED, 'cancelled'));
    }
    if (this.waiting.refuses(userId)) {
      return Promise.resolve(failure(HTTP_UNAVAILABLE, 'too many requests are waiting for the host'));
    }
    const streamId = this.next++;
    const url = new URL(request.url);
    const { response, pending } = pendingResponse(request.method === 'GET' && (request.headers.get('accept') ?? '').includes('text/html') ? Wanted.Page : Wanted.Other);
    let timer = setTimeout(() => (this.waiting.remove(streamId), pending.timeout()), QUEUE_TIMEOUT_MS);
    const dispatch = () => {
      clearTimeout(timer);
      this.pending.set(streamId, pending);
      timer = setTimeout(() => (pending.timeout(), this.forgetStream(streamId), this.sendToHost(jsonFrame(streamId, FrameType.Error, { message: 'timeout' }))), HEAD_TIMEOUT_MS);
      this.sendToHost(jsonFrame(streamId, FrameType.ReqHead, { method: request.method, path: url.pathname + url.search, headers } satisfies ReqHead));
      void this.pumpBody(request, streamId, pending);
    };
    request.signal.addEventListener('abort', () => {
      clearTimeout(timer);
      if (this.waiting.remove(streamId)) {
        pending.fail('cancelled');
        return;
      }
      this.forgetStream(streamId);
      this.sendToHost(jsonFrame(streamId, FrameType.Error, { message: 'cancelled' }));
    });
    this.waiting.add({ streamId, userId, pending, dispatch });
    this.dispatchWaiting();
    return response.finally(() => clearTimeout(timer));
  }

  private dispatchWaiting() {
    while (this.pending.size < MAX_OPEN_REQUESTS) {
      const next = this.waiting.take();
      if (!next) {
        return;
      }
      next.dispatch();
    }
  }

  private failAll(message: string) {
    this.pending.forEach((pending) => pending.fail(message));
    this.pending.clear();
    this.sent.clear();
    this.waiting.drain().forEach((each) => each.pending.fail(message));
  }

  private async pumpBody(request: Request, streamId: number, pending: Pending) {
    const reader = request.body?.getReader();
    let total = 0;
    while (reader) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      total += value.length;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);
        this.refuseBody(streamId, pending);
        return;
      }
      for (let at = 0; at < value.length; at += BODY_CHUNK) {
        this.sendToHost(bytesFrame(streamId, FrameType.ReqBody, value.subarray(at, at + BODY_CHUNK)));
      }
    }
    this.sendToHost(emptyFrame(streamId, FrameType.ReqEnd));
  }

  private refuseBody(streamId: number, pending: Pending) {
    this.forgetStream(streamId);
    this.sendToHost(jsonFrame(streamId, FrameType.Error, { message: 'the request body is too large' }));
    pending.head({ status: HTTP_PAYLOAD_TOO_LARGE, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    pending.body(new TextEncoder().encode('the request body is too large'));
    pending.end();
  }

  private overLimit(socket: WebSocket, userId: string, message: ArrayBuffer | string): boolean {
    const size = typeof message === 'string' ? new TextEncoder().encode(message).length : message.byteLength;
    if (size > MAX_MESSAGE_BYTES) {
      isOpen(socket) && socket.close(WS_TOO_BIG, 'message too big');
      return true;
    }
    const taken = takeToken(this.buckets.get(userId), Date.now(), Number(this.env.MESSAGE_BURST ?? MESSAGE_BURST), Number(this.env.MESSAGES_PER_SECOND ?? MESSAGES_PER_SECOND));
    this.buckets.set(userId, taken.bucket);
    taken.allowed || (isOpen(socket) && socket.close(WS_POLICY, 'too many messages'));
    return !taken.allowed;
  }

  async webSocketMessage(socket: WebSocket, message: ArrayBuffer | string) {
    const attachment = socket.deserializeAttachment() as Attachment;
    if (attachment.host) {
      attachment.replaced || typeof message === 'string' || this.fromHost(message);
      return;
    }
    const { streamId, editor, visitor } = attachment;
    if (!isOpen(socket) || this.overLimit(socket, visitor.userId, message)) {
      return;
    }
    if (editor && typeof message !== 'string') {
      return;
    }
    this.sendToHost(typeof message === 'string' ? textFrame(streamId, message) : bytesFrame(streamId, FrameType.WsBinary, new Uint8Array(message)));
  }

  private fromHost(message: ArrayBuffer) {
    const frame = decodeFrame(message);
    if (!frame) {
      return;
    }
    const pending = this.pending.get(frame.streamId);
    const socket = this.ctx.getWebSockets(streamTag(frame.streamId))[0];
    const handlers: Partial<Record<FrameType, () => void>> = {
      [FrameType.ResHead]: () => pending?.head(jsonOf<ResHead>(frame) ?? { status: 502, headers: {} }),
      [FrameType.ResBody]: () => this.bodyFromHost(frame),
      [FrameType.ResEnd]: () => (pending?.end(), this.forgetStream(frame.streamId)),
      [FrameType.Error]: () => this.streamFailed(frame),
      [FrameType.WsText]: () => socket?.send(textOf(frame.payload) ?? ''),
      [FrameType.WsBinary]: () => socket?.send(frame.payload),
      [FrameType.WsClose]: () => socket && this.closeFromHost(socket, jsonOf<WsClose>(frame)),
      [FrameType.Answer]: () => this.answered(frame),
      [FrameType.Kick]: () => this.kick(jsonOf<Kick>(frame)),
      [FrameType.Role]: () => this.setRole(jsonOf<Roled>(frame)),
      [FrameType.Close]: () => this.close()
    };
    handlers[frame.type]?.();
  }

  private requestWait(userId: string): number | null {
    const guest = isGuest(userId);
    const burst = Number(this.env.REQUEST_BURST ?? (guest ? REQUEST_BURST : MEMBER_REQUEST_BURST));
    const perSecond = Number(this.env.REQUESTS_PER_SECOND ?? (guest ? REQUESTS_PER_SECOND : MEMBER_REQUESTS_PER_SECOND));
    if (guest) {
      const taken = takeToken(this.requestBuckets.get(userId), Date.now(), burst, perSecond);
      this.requestBuckets.set(userId, taken.bucket);

      return taken.allowed ? 0 : null;
    }
    const reserved = reserveToken(this.requestBuckets.get(userId), Date.now(), burst, perSecond, burst);
    this.requestBuckets.set(userId, reserved.bucket);

    return reserved.waitMs;
  }

  private bodyFromHost(frame: Frame) {
    const pending = this.pending.get(frame.streamId);
    const total = (this.sent.get(frame.streamId) ?? 0) + frame.payload.length;
    if (total <= Number(this.env.MAX_RESPONSE_BYTES ?? MAX_RESPONSE_BYTES)) {
      this.sent.set(frame.streamId, total);
      pending?.body(frame.payload);
      return;
    }

    pending?.fail(RESPONSE_TOO_LARGE);
    this.forgetStream(frame.streamId);
    this.sendToHost(jsonFrame(frame.streamId, FrameType.Error, { message: RESPONSE_TOO_LARGE }));
  }

  private forgetStream(streamId: number) {
    const held = this.pending.delete(streamId);
    this.sent.delete(streamId);
    held && this.dispatchWaiting();
  }

  private streamFailed(frame: Frame) {
    const pending = this.pending.get(frame.streamId);
    pending?.fail(jsonOf<ErrorBody>(frame)?.message ?? 'host error');
    this.forgetStream(frame.streamId);
  }

  private closeFromHost(socket: WebSocket, close: WsClose | null) {
    socket.close(safeCode(close?.code ?? CloseCode.Normal), close?.reason ?? '');
  }

  private async kick(kick: Kick | null) {
    if (!kick?.userId) {
      return;
    }
    const kicked = (await this.ctx.storage.get<string[]>(Key.Kicked)) ?? [];
    await this.ctx.storage.put(Key.Kicked, [...kicked, kick.userId]);
    isGuest(kick.userId) && (await this.ctx.storage.put(Key.NoGuests, true));
    const sockets = this.ctx.getWebSockets(userTag(kick.userId));
    sockets.forEach((socket) => socket.close(CloseCode.Kicked, 'removed by the host'));
  }

  private async setRole(change: Roled | null) {
    if (!change?.userId || isGuest(change.userId) || !VISITOR_ROLES.includes(change.role)) {
      return;
    }
    const roles = (await this.ctx.storage.get<Record<string, VisitorRole>>(Key.Roles)) ?? {};
    await this.ctx.storage.put(Key.Roles, { ...roles, [change.userId]: change.role });
    for (const socket of this.ctx.getWebSockets(userTag(change.userId))) {
      const attachment = socket.deserializeAttachment() as Attachment;
      attachment.host || socket.serializeAttachment({ ...attachment, visitor: { ...attachment.visitor, role: change.role } } satisfies Attachment);
    }
    this.announce();
  }

  private async close() {
    await this.ctx.storage.put(Key.Closed, true);
    await this.ctx.storage.deleteAlarm();
    this.dropAsks();
    this.failAll('the session is closed');
    this.visitorSockets().forEach((socket) => socket.close(CloseCode.Closed, 'the session is closed'));
  }

  async webSocketClose(socket: WebSocket, code: number, reason: string) {
    const attachment = socket.deserializeAttachment() as Attachment | null;
    if (!attachment) {
      return;
    }
    if (attachment.host) {
      this.hostClosed(socket);
      return;
    }
    await this.visitorClosed(socket, attachment.streamId, code, reason);
  }

  async webSocketError(socket: WebSocket) {
    await this.webSocketClose(socket, CloseCode.GoingAway, 'error');
  }

  private async visitorClosed(socket: WebSocket, streamId: number, code: number, reason: string) {
    this.sendToHost(jsonFrame(streamId, FrameType.WsClose, { code, reason } satisfies WsClose));
    this.announce([socket]);
    await this.markPresence(this.visitorSockets([socket]).length > 0);
  }

  private hostClosed(socket: WebSocket) {
    if (this.hostSocket(socket)) {
      return;
    }
    this.dropAsks();
    this.failAll('the host left');
    this.visitorSockets().forEach((visitor) => visitor.close(CloseCode.HostGone, 'the host left'));
  }

  async alarm() {
    const expMs = await this.ctx.storage.get<number>(Key.Exp);
    const emptySince = (await this.ctx.storage.get<number>(Key.Empty)) ?? null;
    if (expMs === undefined) {
      return;
    }
    const deadline = deadlineOf({ expMs, emptySince });
    if (Date.now() < deadline.at) {
      await this.ctx.storage.setAlarm(deadline.at);
      return;
    }
    deadline.why === Deadline.Expired && (await this.ctx.storage.put(Key.Closed, true));
    const hostCode = deadline.why === Deadline.Idle ? CloseCode.Idle : CloseCode.Expired;
    this.ctx.getWebSockets(Tag.Host).forEach((socket) => socket.close(hostCode, deadline.why));
    this.visitorSockets().forEach((socket) => socket.close(deadline.why === Deadline.Expired ? CloseCode.Closed : CloseCode.GoingAway, deadline.why));
    this.dropAsks();
    this.failAll(deadline.why);
  }
}
