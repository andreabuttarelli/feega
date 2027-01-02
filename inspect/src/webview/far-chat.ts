import type { ChatRow } from '../messages';
import { ChatState, type DeskChat } from './project-menu';

const PREFIX = 'far:';
const AWAY = 'away:';
const SEPARATOR = ':';

export const isFarId = (id: string | null | undefined): id is string => typeof id === 'string' && id.startsWith(PREFIX);

type FarPlace = { id: string; remote?: string };
type FarSource = { computer?: FarPlace; chat: string };

export const farIdOf = (computer: string | FarPlace | FarSource, chat = ''): string => {
  if (typeof computer === 'string') {
    return chat.startsWith(PREFIX) ? chat : `${PREFIX}${computer}:${chat}`;
  }
  if ('computer' in computer) {
    const own = computer.computer;
    if (!own) {
      return computer.chat;
    }
    const target = own.remote ?? computer.chat;

    return target.startsWith(PREFIX) ? target : `${PREFIX}${own.id}:${target}`;
  }
  const target = computer.remote ?? chat;

  return target.startsWith(PREFIX) ? target : `${PREFIX}${computer.id}:${target}`;
};

export const farRowId = (row: DeskChat): string | null => {
  if (row.computer) {
    return farIdOf(row.computer.id, row.computer.remote || row.chat);
  }

  return row.chat.startsWith(PREFIX) ? row.chat : null;
};

export const rawFarOf = (id: string): string => {
  if (!isFarId(id)) {
    return id;
  }
  const rest = id.slice(PREFIX.length);
  const at = rest.indexOf(SEPARATOR);
  if (at < 0) {
    return id;
  }
  const there = rest.slice(at + 1);
  if (!there.startsWith(AWAY)) {
    return there;
  }

  return there.split(SEPARATOR).at(-1) ?? there;
};

export const matchesCurrent = (row: DeskChat, current: string | null | undefined, project?: string | null): boolean => {
  if (!current) {
    return false;
  }
  if (row.computer) {
    if (isFarId(current)) {
      return farRowId(row) === current || rawFarOf(current) === row.chat;
    }
    return row.chat === current;
  }
  if (isFarId(current)) {
    return false;
  }

  return row.chat === current && (!project || row.project === project);
};

export const farRowFrom = (row: DeskChat): ChatRow | null => {
  const id = farRowId(row);
  if (id === null) {
    return null;
  }

  return {
    id,
    agent: row.agent as ChatRow['agent'],
    slug: row.slug,
    title: row.title,
    updatedAt: row.updatedAt,
    createdAt: row.updatedAt,
    running: row.state === ChatState.Working,
    waiting: row.state === ChatState.Waiting,
    queued: 0,
    ...(row.last !== undefined && { last: row.last }),
    ...(row.face ? { face: row.face } : {}),
    ...(row.name !== undefined && { name: row.name }),
    ...(row.author !== undefined && { author: row.author }),
    ...(row.archived === true && { archived: true }),
    place: computerNameOf(row)
  };
};

export const farRowsOf = (chats: readonly DeskChat[]): ChatRow[] =>
  chats.flatMap((row) => {
    const found = farRowFrom(row);

    return found ? [found] : [];
  });

const rowIdOf = (row: DeskChat, chat: string): boolean => row.chat === chat || farRowId(row) === chat;

export const farSwitchOf = (chats: readonly DeskChat[], key: string | undefined, chat: string): DeskChat | null =>
  chats.find((row) => Boolean(row.computer) && rowIdOf(row, chat) && (!key || row.project === key || row.projectKey === key || row.computer?.id === key)) ?? null;

export const farChatOf = (chats: readonly DeskChat[], chat: string): DeskChat | null => chats.find((row) => Boolean(row.computer) && rowIdOf(row, chat)) ?? null;

export const computerNameOf = (row: DeskChat): string => row.computer?.name ?? row.projectName ?? '';

const places = new Map<string, string>();

export const farPlacesOf = (chats: readonly DeskChat[]): void => {
  places.clear();
  chats.forEach((row) => {
    const id = farRowId(row);
    if (id !== null && row.computer) {
      places.set(id, computerNameOf(row));
    }
  });
};

export const farPlaceOf = (chat: string): string | undefined => places.get(chat);
