const PREFIX = 'chat:';

export const chatSeed = (chat: string): string => `${PREFIX}${chat}`;

export const chatOfSeed = (seed: string): string | null => (seed.startsWith(PREFIX) ? seed.slice(PREFIX.length) : null);
