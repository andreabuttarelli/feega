const AWAY_PREFIX = 'away:';
const SOURCE_SEPARATOR = '|';

export const AWAY_NOTICE = 'Open this project on your computer to write here.';

const localOf = (id: string): string => id.slice(id.indexOf(SOURCE_SEPARATOR) + 1);

export const isAway = (chat: string): boolean => localOf(chat).startsWith(AWAY_PREFIX);

export const rawIdOf = (id: string): string => (isAway(id) ? id.slice(id.lastIndexOf(':') + 1) : id);

export const readOnly = (chat: string, thread: { reachable?: boolean } | null | undefined): boolean => isAway(chat) && !thread?.reachable;

export const withoutCopies = <T extends { id: string }>(rows: T[]): T[] => {
  const live = new Set(rows.filter((row) => !isAway(row.id)).map((row) => localOf(row.id)));

  return rows.filter((row) => !isAway(row.id) || !live.has(row.id.slice(row.id.lastIndexOf(':') + 1)));
};
