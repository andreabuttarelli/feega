import WebSocket from 'ws';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { BOARD_PATH, BOARD_PROTOCOL, BoardRole, fromBoardOf, type BoardPerson, type FromBoard } from '../../packages/share-protocol/src/board-room';
import { newSid } from '../../packages/share-protocol/src/sid';
import { Audience, signToken } from '../../packages/share-protocol/src/token';
import { LOOPBACK, SECRET, WAIT_MS, WEB_ORIGIN, bootRelay, nowS, sleep, type Relay } from './rig';

const SEAT_S = 300;
const SHORT_SEAT_S = 3;

let relay: Relay;

beforeAll(async () => {
  relay = await bootRelay();
});

afterAll(() => relay?.stop());

const ticket = (board: string, sub: string, role: BoardRole, seconds = SEAT_S, secret = SECRET) => signToken({ sid: board, role, sub, org: 'org-1', exp: nowS() + seconds, name: sub, aud: Audience.Board }, secret);

async function until(done: () => boolean) {
  const deadline = Date.now() + WAIT_MS;
  while (!done() && Date.now() < deadline) {
    await sleep(20);
  }
  expect(done()).toBe(true);
}

async function enter(token: string) {
  const socket = new WebSocket(`ws://${LOOPBACK}:${relay.port}${BOARD_PATH}`, [BOARD_PROTOCOL, token], { origin: WEB_ORIGIN });
  const heard: FromBoard[] = [];
  let isOpen = true;
  socket.on('message', (data) => heard.push(fromBoardOf(String(data))!));
  socket.on('close', () => (isOpen = false));
  await new Promise<void>((resolve, reject) => {
    socket.on('open', resolve);
    socket.on('error', reject);
  });
  const names = () => (heard.filter((one) => one.kind === 'people').at(-1) as { people: BoardPerson[] } | undefined)?.people.map((one) => one.name) ?? [];
  const said = () => heard.flatMap((one) => (one.kind === 'said' ? [one.message] : []));

  return { names, said, isOpen: () => isOpen, close: () => socket.close(), say: (message: unknown) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify({ kind: 'say', message })) };
}

it('lets two people edit one board, one look, one be removed and nobody else in', async () => {
  const board = newSid();
  const ada = await enter(await ticket(board, 'ada', BoardRole.Editor));
  const bo = await enter(await ticket(board, 'bo', BoardRole.Editor, SHORT_SEAT_S));
  const vic = await enter(await ticket(board, 'vic', BoardRole.Viewer));
  await until(() => ada.names().length === 3);

  ada.say('from ada');
  bo.say('from bo');
  vic.say('from vic');
  await until(() => vic.said().length === 2);
  expect(vic.said()).toEqual(['from ada', 'from bo']);
  expect(ada.said()).toEqual(['from bo']);
  expect(bo.said()).toEqual(['from ada']);

  await expect(enter(await ticket(board, 'eve', BoardRole.Editor, SEAT_S, 'another secret'))).rejects.toThrow('401');

  await until(() => !bo.isOpen());
  await until(() => ada.names().length === 2);
  bo.say('still here');
  ada.say('after bo');
  await until(() => vic.said().length === 3);
  expect(vic.said().at(-1)).toBe('after bo');
  expect(bo.said()).toEqual(['from ada']);
  expect(ada.names()).toEqual(['ada', 'vic']);
  ada.close();
  vic.close();
});
