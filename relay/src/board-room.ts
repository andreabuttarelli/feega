import { DurableObject } from 'cloudflare:workers';
import { BOARD_PROTOCOL, BoardRole, MAX_BOARD_MESSAGE_BYTES, toBoardOf, type BoardPerson, type FromBoard, type ToBoard } from '../../packages/share-protocol/src/board-room';
import { takeToken, type Bucket } from '../../packages/share-protocol/src/bucket';
import { Audience, verifyToken, type Claims } from '../../packages/share-protocol/src/token';
import { CloseCode, keysOf, type Env } from './env';
import { BOARD_MESSAGES_PER_SECOND, BOARD_MESSAGE_BURST, MAX_BOARD_SEATS, MAX_BOARD_SEATS_PER_USER } from './limits';

const MS = 1000;
const HTTP_UNAUTHORIZED = 401;
const HTTP_TOO_MANY = 429;
const WS_SWITCHING = 101;
const WS_POLICY = 1008;
const WS_TOO_BIG = 1009;
const WS_FAILED = 1011;
const WS_OPEN_STATE = 1;
const FALLBACK_NAME = 'Guest';

type Seat = BoardPerson & { user: string; room: string; joinedMs: number; expMs: number; bucket?: Bucket };

export async function boardClaims(token: string, env: Env): Promise<Claims | null> {
  const verified = await verifyToken(token, keysOf(env));
  const isGood = verified.ok && verified.claims.aud === Audience.Board && (verified.claims.role === BoardRole.Editor || verified.claims.role === BoardRole.Viewer);

  return isGood ? verified.claims : null;
}

const personIn = ({ name, avatar, role, exp }: Claims) => ({ name: name || FALLBACK_NAME, role: role as BoardRole, avatar, expMs: exp * MS });

const personOf = ({ id, name, role, avatar }: Seat): BoardPerson => ({ id, name, role, avatar });

function deliver(socket: WebSocket, one: string) {
  try {
    socket.send(one);
  } catch {
    socket.close(WS_FAILED, 'connection lost');
  }
}

export class BoardRoom extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    const [, token = ''] = (request.headers.get('sec-websocket-protocol') ?? '').split(',').map((part) => part.trim());
    const claims = await boardClaims(token, this.env);
    if (!claims) {
      return new Response('invalid ticket', { status: HTTP_UNAUTHORIZED });
    }
    const seats = this.seats();
    if (seats.length >= MAX_BOARD_SEATS || seats.filter(([, seat]) => seat.user === claims.sub).length >= MAX_BOARD_SEATS_PER_USER) {
      return new Response('the board is full', { status: HTTP_TOO_MANY });
    }

    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id: crypto.randomUUID(), user: claims.sub, room: claims.sid, joinedMs: Date.now(), ...personIn(claims) } satisfies Seat);
    this.tellPeople();
    await this.wakeAtEnd();

    return new Response(null, { status: WS_SWITCHING, webSocket: client, headers: { 'sec-websocket-protocol': BOARD_PROTOCOL } });
  }

  async webSocketMessage(socket: WebSocket, raw: ArrayBuffer | string) {
    const seat = this.seats().find(([one]) => one === socket)?.[1];
    if (!seat || this.isOverLimit(socket, seat, raw)) {
      return;
    }
    const asked = toBoardOf(raw);
    const handlers: { [K in ToBoard['kind']]: (ask: Extract<ToBoard, { kind: K }>) => void | Promise<void> } = {
      say: ({ message }) => this.pass(socket, seat, message),
      renew: ({ token }) => this.renew(socket, seat, token)
    };
    await (asked && (handlers[asked.kind] as (ask: ToBoard) => void | Promise<void>)(asked));
  }

  async alarm() {
    this.tellPeople();
    await this.wakeAtEnd();
  }

  webSocketClose(socket: WebSocket) {
    this.gone(socket);
  }

  webSocketError(socket: WebSocket) {
    this.gone(socket);
  }

  private async wakeAtEnd() {
    const ends = this.seats().map(([, seat]) => seat.expMs);
    await (ends.length && this.ctx.storage.setAlarm(Math.min(...ends)));
  }

  private gone(socket: WebSocket) {
    this.tellPeople(socket);
  }

  private seats(without?: WebSocket): [WebSocket, Seat][] {
    const open = this.ctx
      .getWebSockets()
      .filter((socket) => socket !== without && socket.readyState === WS_OPEN_STATE)
      .map((socket): [WebSocket, Seat] => [socket, socket.deserializeAttachment() as Seat]);
    const now = Date.now();
    const ended = open.filter(([, seat]) => seat.expMs <= now);
    ended.forEach(([socket]) => socket.close(CloseCode.Expired, 'ticket ended'));

    return open.filter(([, seat]) => seat.expMs > now).sort(([, a], [, b]) => a.joinedMs - b.joinedMs);
  }

  private isOverLimit(socket: WebSocket, seat: Seat, raw: ArrayBuffer | string): boolean {
    const size = typeof raw === 'string' ? new TextEncoder().encode(raw).length : raw.byteLength;
    if (size > MAX_BOARD_MESSAGE_BYTES) {
      socket.close(WS_TOO_BIG, 'message too big');

      return true;
    }
    const taken = takeToken(seat.bucket, Date.now(), BOARD_MESSAGE_BURST, BOARD_MESSAGES_PER_SECOND);
    socket.serializeAttachment({ ...seat, bucket: taken.bucket } satisfies Seat);
    taken.allowed || socket.close(WS_POLICY, 'too many messages');

    return !taken.allowed;
  }

  private pass(from: WebSocket, seat: Seat, message: unknown) {
    if (seat.role !== BoardRole.Editor) {
      return;
    }
    const said = JSON.stringify({ kind: 'said', by: seat.id, message } satisfies FromBoard);
    this.seats()
      .filter(([socket]) => socket !== from)
      .forEach(([socket]) => deliver(socket, said));
  }

  private async renew(socket: WebSocket, seat: Seat, token: string) {
    const claims = await boardClaims(token, this.env);
    if (!claims || claims.sid !== seat.room || claims.sub !== seat.user) {
      socket.close(WS_POLICY, 'invalid ticket');

      return;
    }
    const now = socket.deserializeAttachment() as Seat;
    const next = { ...now, ...personIn(claims) };
    socket.serializeAttachment(next satisfies Seat);
    JSON.stringify(personOf(next)) !== JSON.stringify(personOf(now)) && this.tellPeople();
  }

  private tellPeople(without?: WebSocket) {
    const seats = this.seats(without);
    seats.forEach(([socket, { id, user }]) => {
      const people = seats.map(([, seat]) => ({ ...personOf(seat), ...(seat.user === user && { isYou: true as const }) }));
      deliver(socket, JSON.stringify({ kind: 'people', self: id, people } satisfies FromBoard));
    });
  }
}
