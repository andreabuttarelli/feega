export type ReachAt = { key: string; url: string | null; secret: string };

enum Word {
  Secret = 'feega-peer-secret ',
  Reached = 'feega-reached ',
  Reach = 'feega-reach ',
  Peers = 'feega-peers '
}

const KEY = /^[0-9a-f]{16}$/;

const after = (word: Word, line: string): string | null => (line.startsWith(word) ? line.slice(word.length).trim() : null);

export const secretLine = (secret: string): string => `${Word.Secret}${secret}\n`;

export const secretIn = (line: string): string | null => after(Word.Secret, line) || null;

export const reachedLine = (at: ReachAt): string => `${Word.Reached}${JSON.stringify(at)}\n`;

export const reachedIn = (line: string): ReachAt | null => {
  const text = after(Word.Reached, line);
  if (text === null) {
    return null;
  }
  try {
    const at = JSON.parse(text) as Partial<ReachAt>;

    return typeof at.key === 'string' && typeof at.secret === 'string' && (at.url === null || typeof at.url === 'string') ? { key: at.key, url: at.url, secret: at.secret } : null;
  } catch {
    return null;
  }
};

export const reachLine = (key: string): string => `${Word.Reach}${key}`;

export const reachIn = (line: string): string | null => {
  const key = after(Word.Reach, line);

  return key !== null && KEY.test(key) ? key : null;
};

export const peersLine = (count: number): string => `${Word.Peers}${count}`;

export const peersIn = (line: string): number | null => {
  const count = after(Word.Peers, line);

  return count !== null && /^\d+$/.test(count) ? Number(count) : null;
};
