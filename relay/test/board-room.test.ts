import { evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';
import { BOARD_PATH, BOARD_PROTOCOL, BoardRole, MAX_BOARD_MESSAGE_BYTES, fromBoardOf, type BoardPerson, type FromBoard } from '../../packages/share-protocol/src/board-room';
import { Audience, type Claims } from '../../packages/share-protocol/src/token';
import { BOARD_MESSAGE_BURST, MAX_BOARD_SEATS, MAX_BOARD_SEATS_PER_USER } from '../src/limits';
import { freshSid, nowS, tokenFor } from './harness';

const WEB = 'http://web.test';
const WAIT_MS = 4000;
const QUIET_MS = 300;

const ticketOf = (board: string, sub: string, over: Partial<Claims> = {}) => tokenFor(board, { role: BoardRole.Editor, sub, name: sub, aud: Audience.Board, ...over });

const knock = async (token: string, origin = WEB) => exports.default.fetch(`http://127.0.0.1:8787${BOARD_PATH}`, { headers: { Upgrade: 'websocket', origin, 'sec-websocket-protocol': `${BOARD_PROTOCOL}, ${token}` } });

async function until(done: () => boolean) {
  const deadline = Date.now() + WAIT_MS;
  while (!done() && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function enter(board: string, sub: string, over: Partial<Claims> = {}) {
  const response = await knock(await ticketOf(board, sub, over));
  const socket = response.webSocket!;
  const heard: FromBoard[] = [];
  const closes: number[] = [];
  socket.accept();
  socket.addEventListener('message', (event) => void heard.push(fromBoardOf(event.data)!));
  socket.addEventListener('close', (event) => void closes.push(event.code));
  const people = (): BoardPerson[] => heard.flatMap((one) => (one.kind === 'people' ? [one.people] : [])).at(-1) ?? [];
  const said = () => heard.flatMap((one) => (one.kind === 'said' ? [one] : []));

  return { socket, closes, people, said, say: (message: unknown) => socket.send(JSON.stringify({ kind: 'say', message })), renew: (token: string) => socket.send(JSON.stringify({ kind: 'renew', token })) };
}

const roomStub = (board: string) => env.BOARD.get(env.BOARD.idFromName(board));

const names = (people: BoardPerson[]) => people.map((one) => one.name);

describe('people on one board', () => {
  it('hears what editors do, signed by the relay, and nothing from a viewer', async () => {
    const board = freshSid();
    const [ada, bo] = [await enter(board, 'ada'), await enter(board, 'bo')];
    const vic = await enter(board, 'vic', { role: BoardRole.Viewer });
    await until(() => ada.people().length === 3);
    vic.say({ remove: 'everything' });
    ada.socket.send(JSON.stringify({ kind: 'say', by: 'bo', message: { x: 1 } }));
    await until(() => bo.said().length > 0 && vic.said().length > 0);

    const [first] = ada.people();
    expect(names(ada.people())).toEqual(['ada', 'bo', 'vic']);
    expect(ada.people().map((one) => one.isYou)).toEqual([true, undefined, undefined]);
    expect(bo.said()).toEqual([{ kind: 'said', by: first.id, message: { x: 1 } }]);
    expect(vic.said()).toHaveLength(1);
    expect(ada.said()).toEqual([]);
  });

  it('keeps boards apart', async () => {
    const [ada, bo] = [await enter(freshSid(), 'ada'), await enter(freshSid(), 'bo')];
    ada.say('hello');
    await new Promise((resolve) => setTimeout(resolve, QUIET_MS));

    expect(bo.said()).toEqual([]);
    expect(names(bo.people())).toEqual(['bo']);
  });

  it.each([
    ['a ticket for something else', () => tokenFor(freshSid(), { role: 'editor', aud: Audience.Visitor }), WEB],
    ['a ticket with no purpose', () => tokenFor(freshSid(), { role: 'editor', aud: undefined }), WEB],
    ['an ended ticket', () => ticketOf(freshSid(), 'eve', { exp: nowS() - 1 }), WEB],
    ['a made up ticket', async () => 'a.b.c', WEB],
    ['another website', () => ticketOf(freshSid(), 'eve'), 'https://evil.test']
  ])('refuses %s', async (_, token, origin) => {
    expect((await knock(await token(), origin)).webSocket).toBeNull();
  });

  it('lets go of a person whose ticket is not renewed, even when nobody does anything', async () => {
    const board = freshSid();
    const ada = await enter(board, 'ada');
    const bo = await enter(board, 'bo', { exp: nowS() + 2 });
    await until(() => ada.people().length === 2);
    await until(() => ada.people().length === 1);

    expect(names(ada.people())).toEqual(['ada']);
    expect(bo.closes).toHaveLength(1);
  });

  it('keeps a renewed person and follows a role that changed', async () => {
    const board = freshSid();
    const ada = await enter(board, 'ada');
    const bo = await enter(board, 'bo', { exp: nowS() + 2 });
    bo.renew(await ticketOf(board, 'bo', { role: BoardRole.Viewer }));
    await until(() => ada.people()[1]?.role === BoardRole.Viewer);
    await new Promise((resolve) => setTimeout(resolve, 2500));
    bo.say('late');
    ada.say('ping');
    await until(() => bo.said().length > 0);

    expect(ada.said()).toEqual([]);
    expect(names(ada.people())).toEqual(['ada', 'bo']);
  });

  it('closes on a renewal for another person or board', async () => {
    const board = freshSid();
    const [ada, bo] = [await enter(board, 'ada'), await enter(board, 'bo')];
    ada.renew(await ticketOf(freshSid(), 'ada'));
    bo.renew(await ticketOf(board, 'ada'));
    await until(() => ada.closes.length + bo.closes.length === 2);

    expect([ada.closes.length, bo.closes.length]).toEqual([1, 1]);
  });

  it('closes on too many messages or one that is too big', async () => {
    const board = freshSid();
    const [ada, bo] = [await enter(board, 'ada'), await enter(board, 'bo')];
    Array.from({ length: BOARD_MESSAGE_BURST * 2 }, (_, at) => ada.say(at));
    bo.say('x'.repeat(MAX_BOARD_MESSAGE_BYTES));
    await until(() => ada.closes.length + bo.closes.length === 2);

    expect([ada.closes.length, bo.closes.length]).toEqual([1, 1]);
  });

  it('reaches the others and keeps the alarm when one connection is broken', async () => {
    const board = freshSid();
    const [ada, , cleo] = [await enter(board, 'ada'), await enter(board, 'bo'), await enter(board, 'cleo')];
    await until(() => cleo.people().length === 3);
    const send = WebSocket.prototype.send;
    const broken = vi.spyOn(WebSocket.prototype, 'send').mockImplementation(function (this: WebSocket, data) {
      if ((this.deserializeAttachment() as { user?: string } | null)?.user === 'bo') {
        throw new Error('broken');
      }
      send.call(this, data);
    });
    await runInDurableObject(roomStub(board), (_, state) => state.storage.deleteAlarm());
    ada.say('hello');
    await until(() => cleo.said().length > 0);
    const dan = await enter(board, 'dan', { exp: nowS() + 60 });
    await until(() => dan.people().length === 3);
    const alarm = await runInDurableObject(roomStub(board), (_, state) => state.storage.getAlarm());
    broken.mockRestore();

    expect(cleo.said()).toHaveLength(1);
    expect(names(dan.people())).toEqual(['ada', 'cleo', 'dan']);
    expect(alarm).not.toBeNull();
  });

  it('still counts what was sent before the room slept', async () => {
    const board = freshSid();
    const [ada, bo] = [await enter(board, 'ada'), await enter(board, 'bo')];
    const most = BOARD_MESSAGE_BURST - 5;
    Array.from({ length: most }, (_, at) => ada.say(at));
    await until(() => bo.said().length === most);
    await evictDurableObject(roomStub(board));
    Array.from({ length: most }, (_, at) => ada.say(at));
    await until(() => ada.closes.length === 1);

    expect(ada.closes).toHaveLength(1);
  });

  it('has a place for a limited number of people', async () => {
    const [board, other] = [freshSid(), freshSid()];
    await Promise.all(Array.from({ length: MAX_BOARD_SEATS }, (_, at) => enter(board, `p${at}`)));
    await Promise.all(Array.from({ length: MAX_BOARD_SEATS_PER_USER }, () => enter(other, 'ada')));

    expect((await knock(await ticketOf(board, 'late'))).status).toBe(429);
    expect((await knock(await ticketOf(other, 'ada'))).status).toBe(429);
    expect((await knock(await ticketOf(other, 'bo'))).status).toBe(101);
  });
});
