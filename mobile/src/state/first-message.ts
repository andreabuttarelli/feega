const firsts = new Map<string, { text: string; mid: string }>();

export const newMid = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const rememberFirst = (chat: string, text: string, mid: string): void => {
  firsts.set(chat, { text, mid });
};

export const firstOf = (chat: string): { text: string; mid: string } | null => firsts.get(chat) ?? null;
