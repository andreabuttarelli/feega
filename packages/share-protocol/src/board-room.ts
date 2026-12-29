import { avatarUrlOf } from './visitor';

export const BOARD_PATH = '/board';
export const BOARD_PROTOCOL = 'feega-board';
export const BOARD_SEAT_S = 5 * 60;
export const MAX_BOARD_MESSAGE_BYTES = 512 * 1024;

export enum BoardRole {
  Editor = 'editor',
  Viewer = 'viewer'
}

export type BoardPerson = { id: string; name: string; role: BoardRole; avatar?: string; isYou?: true };

export type ToBoard = { kind: 'say'; message: unknown } | { kind: 'renew'; token: string };

export type FromBoard = { kind: 'people'; self: string; people: BoardPerson[] } | { kind: 'said'; by: string; message: unknown };

function objectOf(raw: unknown): Record<string, unknown> | null {
  try {
    const value: unknown = typeof raw === 'string' ? JSON.parse(raw) : null;

    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function toBoardOf(raw: unknown): ToBoard | null {
  const value = objectOf(raw);
  if (value?.kind === 'say') {
    return { kind: 'say', message: value.message };
  }

  return value?.kind === 'renew' && typeof value.token === 'string' ? { kind: 'renew', token: value.token } : null;
}

function personOf(value: BoardPerson): BoardPerson {
  const avatar = avatarUrlOf(value.avatar);

  return { id: value.id, name: value.name, role: value.role, ...(avatar && { avatar }), ...(value.isYou === true && { isYou: true as const }) };
}

export function fromBoardOf(raw: unknown): FromBoard | null {
  const value = objectOf(raw);
  if (value?.kind === 'said' && typeof value.by === 'string') {
    return { kind: 'said', by: value.by, message: value.message };
  }

  return value?.kind === 'people' && typeof value.self === 'string' && Array.isArray(value.people) ? { kind: 'people', self: value.self, people: value.people.map(personOf) } : null;
}
