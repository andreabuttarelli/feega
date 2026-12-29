const AWAY_PREFIX = 'away:';

export const AWAY_NOTICE = 'Open this project on your computer to write here.';

export const isAway = (chat: string): boolean => chat.startsWith(AWAY_PREFIX);
