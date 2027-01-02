import type { ChatRow } from '../messages';
import { ChatState, type DeskChat } from './project-menu';

const PREFIX = 'far:';

export const farIdOf = (computer: string, chat: string): string => (chat.startsWith(PREFIX) ? chat : `${PREFIX}${computer}:${chat}`);

export const farRowId = (row: DeskChat): string | null => {
  if (row.computer) {
    return farIdOf(row.computer, row.chat);
  }

  return row.chat.startsWith(PREFIX) ? row.chat : null;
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

export const farSwitchOf = (chats: readonly DeskChat[], key: string | undefined, chat: string): DeskChat | null =>
  chats.find((row) => Boolean(row.computer) && (row.chat === chat || farRowId(row) === chat) && (!key || row.project === key || row.projectKey === key)) ?? null;

export const farChatOf = (chats: readonly DeskChat[], chat: string): DeskChat | null => chats.find((row) => Boolean(row.computer) && farRowId(row) === chat) ?? null;

export const computerNameOf = (row: DeskChat): string => row.computerName ?? row.projectName ?? row.computer ?? '';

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
