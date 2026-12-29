import { BOARD_PROTOCOL, BOARD_SEAT_S, BoardRole, fromBoardOf, type ToBoard } from '../../../packages/share-protocol/src/board-room';
import type { Join, Room, RoomEvents } from './live';
import { boardUrlOf } from './save-wire';
import type { BoardTicket } from './types';

const RENEW_MS = (BOARD_SEAT_S / 2) * 1000;
const RETRY_MS = 15_000;
const NO_CONTENT = 204;
const TOO_OFTEN = 429;
const FAILED = 500;

enum Refusal {
  Refused = 'refused',
  Unreachable = 'unreachable'
}

async function ticketFor(url: string): Promise<BoardTicket | Refusal> {
  const response = await fetch(url, { method: 'POST' }).catch(() => null);
  if (!response || response.status === TOO_OFTEN || response.status >= FAILED) {
    return Refusal.Unreachable;
  }

  return response.ok && response.status !== NO_CONTENT ? ((await response.json()) as BoardTicket) : Refusal.Refused;
}

const isTicket = (one: BoardTicket | Refusal): one is BoardTicket => typeof one === 'object';

function enter(url: string, first: BoardTicket, events: RoomEvents): Promise<Room | null> {
  const socket = new WebSocket(first.url, [BOARD_PROTOCOL, first.token]);
  let role = first.role;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let opened = false;

  const tell = (one: ToBoard) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify(one));

  async function renew() {
    const next = await ticketFor(url);
    if (next === Refusal.Refused) {
      socket.close();

      return;
    }
    if (isTicket(next)) {
      role = next.role;
      tell({ kind: 'renew', token: next.token });
    }
    if (socket.readyState === WebSocket.OPEN) {
      timer = setTimeout(renew, isTicket(next) ? RENEW_MS : RETRY_MS);
    }
  }

  return new Promise((resolve) => {
    socket.onmessage = ({ data }) => {
      const heard = fromBoardOf(data);
      heard?.kind === 'people' && events.people(heard.people, heard.self);
      heard?.kind === 'said' && events.message(heard.by, heard.message);
    };
    socket.onclose = () => {
      clearTimeout(timer);
      opened && events.lost();
      resolve(null);
    };
    socket.onopen = () => {
      opened = true;
      timer = setTimeout(renew, RENEW_MS);
      resolve({ canWrite: () => role === BoardRole.Editor, send: (message) => void tell({ kind: 'say', message }), leave: () => socket.close() });
    };
  });
}

export function boardRoom(project: string, board: string): Join {
  const url = boardUrlOf(project, board, '/room');

  return async (events) => {
    const ticket = await ticketFor(url);

    return isTicket(ticket) ? enter(url, ticket, events) : null;
  };
}
